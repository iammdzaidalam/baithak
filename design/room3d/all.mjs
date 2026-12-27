// Renders the set one picture at a time, resting in between so a laptop stays cool.
// Usage: node all.mjs <out dir> [name ...]
import { execFileSync } from "node:child_process";
import { SET } from "./shots.mjs";
const REST_MS = 40_000;
const [dir, ...only] = process.argv.slice(2);
for (const [name, shot, o] of SET) {
  if (only.length && !only.includes(name)) continue;
  const over = { ...o, scale: 1, samples: 900, ms: o.mode === 1 ? 14000 : 42000 };
  console.log(execFileSync("node", ["render.mjs", `${dir}/${name}.png`, shot, JSON.stringify(over)]).toString().trim());
  await new Promise((r) => setTimeout(r, REST_MS));
}
