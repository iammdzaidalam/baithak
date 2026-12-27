// Renders the story to MP3 with Bulbul. Needs ffmpeg and Node 22.18+.
//   node scripts/make-audio.mjs --dry-run                 cost only
//   node --env-file=.env.local scripts/make-audio.mjs     render what changed
//   ... --only hinglish/ep1    ... --force
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STORY_DIR = path.join(ROOT, "content", "story");

const RUPEES_PER_1000_CHARS = 2; // bulbul:v4-flash, from the pricing page
const MAX_LINE_CHARS = 2500; // Bulbul REST limit per call
const GAP_SECONDS = 0.32; // silence between lines
const TAIL_SECONDS = 0.8; // silence after the last line
const SAMPLE_RATE = 22050; // Bulbul's default output rate
const PARALLEL_LINES = 4;
const LINE_TIMEOUT_MS = 60_000;
// Part of every hash, so changing a setting re-renders.
const RENDER_VERSION = `bulbul:v4-flash|mp3|gap${GAP_SECONDS}|tail${TAIL_SECONDS}|${SAMPLE_RATE}|cues`;

// Hide Node's warning about loading .ts files.
process.removeAllListeners("warning");
process.on("warning", (warning) => {
  if (warning.code !== "MODULE_TYPELESS_PACKAGE_JSON") console.warn(`${warning.name}: ${warning.message}`);
});

function stop(message) {
  console.error(message);
  process.exit(1);
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    stop(`Could not read ${path.relative(ROOT, file)}: ${error.message}`);
  }
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const force = args.includes("--force");
const onlyAt = args.indexOf("--only");
const only = onlyAt === -1 ? null : (args[onlyAt + 1] ?? "").split(",").map((id) => id.trim()).filter(Boolean);
if (only && only.length === 0) stop("--only needs a list of episode ids, for example --only hinglish/ep1");

const story = readJson(path.join(STORY_DIR, "story.json"));
const voices = story.voices ?? {};
const LANGS = ["hinglish", "english"];
const outDir = path.join(ROOT, "public", "audio", story.id);
const hashFile = path.join(outDir, "hashes.json");
const manifestFile = path.join(outDir, "manifest.json");

const episodeFiles = readdirSync(STORY_DIR)
  .filter((name) => /^ep.*\.json$/.test(name))
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

const problems = [];
const episodes = episodeFiles.flatMap((name) => LANGS.map((lang) => {
  const episode = readJson(path.join(STORY_DIR, name));
  const lines = Array.isArray(episode.lines) ? [...episode.lines] : [];
  // The question is spoken too.
  if (episode.fork?.question) lines.push(episode.fork.question);
  if (typeof episode.id !== "string" || !/^[a-z0-9]+$/.test(episode.id)) problems.push(`${name}: bad or missing "id"`);
  if (lines.length === 0) problems.push(`${name}: no lines`);
  const parts = lines.map((line, i) => {
    const said = lang === "english" ? line.english : line.speech;
    const text = typeof said === "string" ? said.trim() : "";
    if (!text) problems.push(`${name} line ${i + 1}: empty text`);
    if (text.length > MAX_LINE_CHARS) problems.push(`${name} line ${i + 1}: ${text.length} characters, the limit is ${MAX_LINE_CHARS}`);
    return { text, lang, speaker: voices[lang].speaker, pace: voices[lang].pace };
  });
  const hash = createHash("sha256").update(JSON.stringify([RENDER_VERSION, parts])).digest("hex");
  const chars = parts.reduce((sum, part) => sum + part.text.length, 0);
  return { id: `${lang}/${episode.id}`, name, parts, hash, chars };
}));

if (only) {
  for (const id of only) if (!episodes.some((e) => e.id === id)) problems.push(`--only ${id}: no such episode`);
}
if (problems.length) stop(`Fix these first:\n  ${problems.join("\n  ")}`);

const hashes = existsSync(hashFile) ? readJson(hashFile) : {};
// Start of each line in seconds; the player follows it.
const cues = existsSync(manifestFile) ? (readJson(manifestFile).cues ?? {}) : {};
const mp3Path = (id) => path.join(outDir, `${id}.mp3`);
const selected = episodes.filter((e) => !only || only.includes(e.id));
const upToDate = (e) => !force && hashes[e.id] === e.hash && existsSync(mp3Path(e.id));
const todo = selected.filter((e) => !upToDate(e));

const rupees = (chars) => `Rs ${((chars / 1000) * RUPEES_PER_1000_CHARS).toFixed(2)}`;
const row = (cells) => cells.map((cell, i) => (i === 0 ? String(cell).padEnd(16) : String(cell).padStart(10))).join("");

console.log(`Story "${story.id}": ${Object.keys(voices).length} voices, ${episodes.length} episode files`);
if (episodes.length === 0) {
  console.log("No episode files yet (content/story/ep*.json). Nothing to render.");
} else {
  console.log(row(["id", "lines", "chars", "cost", "status"]));
  for (const e of episodes) {
    const status = !selected.includes(e) ? "skipped" : upToDate(e) ? "unchanged" : "render";
    console.log(row([e.id, e.parts.length, e.chars, rupees(e.chars), status]));
  }
  const all = episodes.reduce((sum, e) => sum + e.chars, 0);
  const due = todo.reduce((sum, e) => sum + e.chars, 0);
  console.log(`Whole story: ${all} characters, about ${rupees(all)}. To render now: ${todo.length} episodes, ${due} characters, about ${rupees(due)}.`);
  console.log(`(Estimate at Rs ${RUPEES_PER_1000_CHARS} per 1,000 characters.)`);
}

if (dryRun) {
  console.log("Dry run: no API call made, nothing written.");
  process.exit(0);
}
if (!process.env.SARVAM_API_KEY?.trim()) {
  stop("SARVAM_API_KEY is not set. Put it in .env.local, then run:\n  node --env-file=.env.local scripts/make-audio.mjs");
}
if (todo.length === 0) {
  writeManifest();
  console.log("Nothing to render.");
  process.exit(0);
}

if (spawnSync("ffmpeg", ["-version"]).status !== 0) stop("ffmpeg was not found on the PATH. Install it (brew install ffmpeg) and run again.");

let tts;
try {
  ({ tts } = await import("../src/lib/server/sarvam.ts"));
} catch (error) {
  stop(`Could not load src/lib/server/sarvam.ts (${error.code ?? error.message}). This script needs Node 22.18 or newer; this is ${process.version}.`);
}

function writeManifest() {
  mkdirSync(outDir, { recursive: true });
  // A stale MP3 is left out and falls back to text.
  const rendered = episodes.filter((e) => hashes[e.id] === e.hash && existsSync(mp3Path(e.id))).map((e) => e.id);
  const kept = Object.fromEntries(rendered.filter((id) => cues[id]).map((id) => [id, cues[id]]));
  const length = Object.fromEntries(rendered.map((id) => [id, Math.round(seconds(mp3Path(id)))]));
  writeFileSync(manifestFile, `${JSON.stringify({ rendered, cues: kept, length })}\n`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Retries what can clear up; stops on a bad key or empty credits. */
async function speakLine(part) {
  for (let attempt = 1; ; attempt++) {
    const res = await tts(part.text, part.lang, part.speaker, part.pace, LINE_TIMEOUT_MS);
    if (res.ok) return res.data;
    if (res.kind === "auth" || res.kind === "quota") writeManifest(); // keep what this run already rendered
    if (res.kind === "auth") stop("Sarvam rejected the key (403). Check SARVAM_API_KEY in .env.local.");
    if (res.kind === "quota") stop("Sarvam says the credits are used up (402). Top up on Indus and run again.");
    const retryable = ["rate_limited", "upstream", "timeout", "network"].includes(res.kind);
    if (!retryable || attempt === 3) throw new Error(`Bulbul failed: ${res.kind}${res.status ? ` (${res.status})` : ""}`);
    await sleep(attempt * 2000);
  }
}

/** Joins the lines with a short silence after each. */
function join(files, outFile) {
  const inputs = files.flatMap((file) => ["-i", file]);
  const padded = files.map((_, i) => {
    const pad = i === files.length - 1 ? TAIL_SECONDS : GAP_SECONDS;
    return `[${i}:a]aresample=${SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=mono,apad=pad_dur=${pad}[a${i}]`;
  });
  const graph = `${padded.join(";")};${files.map((_, i) => `[a${i}]`).join("")}concat=n=${files.length}:v=0:a=1[out]`;
  const run = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-y", ...inputs, "-filter_complex", graph, "-map", "[out]", "-c:a", "libmp3lame", "-b:a", "96k", "-ar", String(SAMPLE_RATE), "-ac", "1", outFile],
    { encoding: "utf8" },
  );
  if (run.status !== 0) throw new Error(`ffmpeg failed: ${(run.stderr || "").trim().slice(0, 400)}`);
}

function seconds(file) {
  const run = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  const value = Number.parseFloat(run.stdout);
  if (run.status !== 0 || !Number.isFinite(value)) throw new Error(`ffprobe could not read ${path.basename(file)}`);
  return value;
}

for (const lang of LANGS) mkdirSync(path.join(outDir, lang), { recursive: true });
const failed = [];
for (const episode of todo) {
  const work = mkdtempSync(path.join(tmpdir(), "baithak-audio-"));
  try {
    const files = new Array(episode.parts.length);
    for (let i = 0; i < episode.parts.length; i += PARALLEL_LINES) {
      const batch = episode.parts.slice(i, i + PARALLEL_LINES);
      await Promise.all(
        batch.map(async (part, j) => {
          const file = path.join(work, `${String(i + j).padStart(3, "0")}.mp3`);
          writeFileSync(file, await speakLine(part));
          files[i + j] = file;
        }),
      );
      process.stdout.write(`\r${episode.id}: ${Math.min(i + PARALLEL_LINES, episode.parts.length)}/${episode.parts.length} lines`);
    }
    join(files, mp3Path(episode.id));
    let at = 0;
    cues[episode.id] = files.map((file) => {
      const start = Math.round(at * 100) / 100;
      at += seconds(file) + GAP_SECONDS;
      return start;
    });
    hashes[episode.id] = episode.hash;
    writeFileSync(hashFile, `${JSON.stringify(hashes, null, 2)}\n`);
    console.log(`\r${episode.id}: done, ${episode.parts.length} lines -> ${path.relative(ROOT, mp3Path(episode.id))}`);
  } catch (error) {
    failed.push(episode.id);
    console.error(`\n${episode.id}: ${error.message}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

writeManifest();
console.log(`Manifest: ${path.relative(ROOT, manifestFile)}`);
if (failed.length) stop(`Not rendered: ${failed.join(", ")}. Run again to retry them.`);
