// Renders a shot on the GPU. Usage: node render.mjs <out.png> <shot> '<json overrides>'
// e.g. node render.mjs home.png home '{"lamp":1,"mode":3,"scale":1.5,"samples":2000,"ms":60000}'
// mode: 0 no tonearm, 1 only the tonearm (with alpha), 2 only its shadow, 3 everything
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { SHOTS } from "./shots.mjs";
const [out, shot, over = "{}"] = process.argv.slice(2);
const S = { mode: 3, lamp: 1, scale: 1, samples: 100, ms: 50000, ...SHOTS[shot], ...JSON.parse(over) };
const covers = [1, 2, 3, 4, 5].map((n) => "data:image/jpeg;base64," + readFileSync(new URL(`covers/ep${n}.jpg`, import.meta.url)).toString("base64"));
const port = 9900 + Math.floor(Math.random() * 900);
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--use-angle=metal", "--enable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(tmpdir() + "/room-")}`, "file://" + fileURLToPath(new URL("room.html", import.meta.url))], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 40 && !ws; i++) { try { const t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); ws = new WebSocket(t.find((x) => x.type === "page").webSocketDebuggerUrl); } catch { await sleep(250); } }
await new Promise((r) => (ws.onopen = r));
const t0 = Date.now();
const reply = new Promise((r) => (ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) r(d.result); }));
await sleep(500);
ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `render(${JSON.stringify(S)},${JSON.stringify(covers)})`, awaitPromise: true, returnByValue: true } }));
const r = await reply;
if (r.exceptionDetails) console.error("failed:", r.exceptionDetails.exception?.description?.slice(0, 1800));
else { const v = JSON.parse(r.result.value); writeFileSync(out, Buffer.from(v.url.split(",")[1], "base64")); console.log(out.split("/").pop(), v.n + " samples", ((Date.now() - t0) / 1000).toFixed(1) + "s"); }
ws.close(); chrome.kill();
