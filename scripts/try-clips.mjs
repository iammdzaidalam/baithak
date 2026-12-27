// Runs real voice clips through Saaras and Prism and prints the results.
//   node --env-file=.env.local scripts/try-clips.mjs <folder> [--task "..."] [--step "..."]
//   ... --choice "question|what A means|what B means"
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const MIME = {
  ".opus": "audio/ogg",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".aac": "audio/aac",
  ".webm": "audio/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
};

// Hide Node's warning about loading .ts files.
process.removeAllListeners("warning");
process.on("warning", (warning) => {
  if (warning.code !== "MODULE_TYPELESS_PACKAGE_JSON") console.warn(`${warning.name}: ${warning.message}`);
});

function stop(message) {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
function option(name) {
  const at = args.indexOf(name);
  if (at === -1) return undefined;
  const value = args[at + 1];
  if (value === undefined) stop(`${name} needs a value.`);
  args.splice(at, 2);
  return value;
}
const choiceArg = option("--choice");
const task = option("--task") ?? "Ek DSA problem solve karni hai, two pointers.";
const step = option("--step") ?? "Sirf pehla example haath se chala ke dekho.";
const folder = args[0];

if (!folder) {
  stop('Usage: node --env-file=.env.local scripts/try-clips.mjs <folder> [--task "..."] [--step "..."] [--choice "question|A meaning|B meaning"]');
}
if (!process.env.SARVAM_API_KEY?.trim()) {
  stop("SARVAM_API_KEY is not set. Put it in .env.local, then run:\n  node --env-file=.env.local scripts/try-clips.mjs <folder>");
}

let choiceContext = null;
if (choiceArg !== undefined) {
  const [question, a, b] = choiceArg.split("|").map((part) => part.trim());
  if (!question || !a || !b) stop('--choice needs three parts: "question|A meaning|B meaning"');
  choiceContext = { question, A: a, B: b };
}

let files;
try {
  files = readdirSync(folder)
    .filter((name) => path.extname(name).toLowerCase() in MIME && statSync(path.join(folder, name)).isFile())
    .sort((x, y) => x.localeCompare(y, "en", { numeric: true }));
} catch {
  stop(`Could not read the folder ${folder}`);
}
if (files.length === 0) stop(`No audio clips in ${folder} (looked for ${Object.keys(MIME).join(" ")}).`);

let sarvam, config;
try {
  sarvam = await import("../src/lib/server/sarvam.ts");
  config = await import("../src/lib/config.ts");
} catch (error) {
  stop(`Could not load the app code (${error.code ?? error.message}). This script needs Node 22.18 or newer; this is ${process.version}.`);
}
const threshold = choiceContext ? config.CHOICE_THRESHOLD : config.LABEL_THRESHOLD;

console.log(
  choiceContext
    ? `Choice question: ${choiceContext.question}\n  A: ${choiceContext.A}\n  B: ${choiceContext.B}`
    : `Work question.\n  task: ${task}\n  step: ${step}`,
);
console.log(`Threshold on the raw top probability: ${threshold}\n`);

const rows = [];
for (const name of files) {
  const type = MIME[path.extname(name).toLowerCase()];
  const blob = new Blob([readFileSync(path.join(folder, name))], { type });
  const heard = await sarvam.transcribe(blob, name);
  if (!heard.ok) {
    rows.push({ name, result: `STT ${heard.kind}`, stt: heard.ms });
    continue;
  }
  const transcript = heard.data.trim();
  const judged = choiceContext
    ? await sarvam.judgeChoice(transcript, choiceContext, threshold)
    : await sarvam.judgeWork(transcript, { task, step }, threshold);
  const final = choiceContext ? (judged.choice ?? "unsure") : judged.label;
  rows.push({
    name,
    transcript,
    // "attempt (quit)": Prism said quit but was not sure enough.
    result: judged.raw && judged.raw !== final ? `${final} (${judged.raw})` : final,
    prob: judged.prob,
    probabilities: judged.probabilities,
    stt: heard.ms,
    prism: judged.ms,
  });
}

const nameWidth = Math.min(32, Math.max(4, ...rows.map((r) => r.name.length)));
const WIDTHS = [nameWidth, 16, 6, 7, 9, 0];
const line = (cells) => cells.map((value, i) => String(value ?? "-").padEnd(WIDTHS[i])).join("  ");

console.log(line(["file", "label", "top p", "STT ms", "Prism ms", "transcript"]));
for (const r of rows) {
  console.log(line([r.name.slice(0, nameWidth), r.result, r.prob?.toFixed(3), r.stt, r.prism, r.transcript ?? ""]));
  if (r.probabilities) {
    const all = Object.entries(r.probabilities).map(([id, p]) => `${id} ${p.toFixed(3)}`).join("  ");
    console.log(`${" ".repeat(nameWidth)}  ${all}`);
  }
}

function median(values) {
  const sorted = values.filter((v) => typeof v === "number").sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
const show = (value, digits) => (value === null ? "-" : value.toFixed(digits));

const counts = {};
for (const r of rows) counts[r.result] = (counts[r.result] ?? 0) + 1;

console.log(`\n${rows.length} clips. ${Object.entries(counts).map(([label, n]) => `${label}: ${n}`).join(", ")}`);
console.log(
  `Medians: STT ${show(median(rows.map((r) => r.stt)), 0)} ms, Prism ${show(median(rows.map((r) => r.prism)), 0)} ms, ` +
    `both ${show(median(rows.filter((r) => r.prism !== undefined).map((r) => r.stt + r.prism)), 0)} ms, top probability ${show(median(rows.map((r) => r.prob)), 3)}`,
);
