// npm test
import assert from "node:assert/strict";
import { captionWords, sameWords } from "../src/lib/words.ts";

const words = captionWords("Phir mera dabba aaya. Wo darwaze se andar hi nahi gaya.");
const groups = Object.values(Object.groupBy(words, (w) => w.group)).map((g) => g.map((w) => w.word).join(" "));
assert.deepEqual(groups, ["Phir mera dabba aaya.", "Wo darwaze se andar", "hi nahi gaya."]);
assert.ok(Math.abs(words.at(-1).end - 1) < 1e-9);
assert.deepEqual(captionWords(""), []);

assert.ok(sameWords("Left ko 0 rakha, sum 9 aaya", "left ko 0 rakha sum 9 aaya"));
assert.ok(!sameWords("left ko 0 rakha, sum 9 aaya", "right ko ek peeche kiya"));
assert.ok(!sameWords("", ""));
console.log("ok");
