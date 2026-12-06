/** Run: npx tsx scripts/test-verify.ts  (fake AI server, no key or database needed) */
import assert from "node:assert/strict";
import http from "node:http";
import { verifyFix } from "../src/lib/ai";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const img = { buffer: PNG, mime: "image/png" };
const defect = { title: "Crack", description: "Hairline crack", category: "crack" };

let reply = "";
let status = 200;
let lastBody: { messages: { content: { type: string }[] }[] } | null = null;
const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    lastBody = JSON.parse(raw);
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ content: [{ type: "text", text: reply }] }));
  });
});

async function main() {
  await new Promise<void>((r) => server.listen(0, r));
  const port = (server.address() as { port: number }).port;
  Object.assign(process.env, {
    AI_PROVIDER: "anthropic",
    AI_BASE_URL: `http://127.0.0.1:${port}/anthropic`,
    AI_API_KEY: "test-key",
    AI_MODEL: "test-model",
  });

  reply = '```json\n{"verdict":"Fixed","reason":"Wall is smooth."}\n```';
  let v = await verifyFix(img, img, defect);
  assert.equal(v.verdict, "fixed");
  assert.equal(v.note, "Wall is smooth.");
  const kinds = lastBody!.messages[0].content.map((c) => c.type);
  assert.deepEqual(kinds, ["image", "image", "text"], "sends BEFORE and AFTER images then the prompt");

  reply = '{"verdict":"not fixed","reason":"Crack still visible."}';
  v = await verifyFix(img, img, defect);
  assert.equal(v.verdict, "not_fixed");

  reply = '{"verdict":"banana","reason":"?"}';
  assert.equal((await verifyFix(img, img, defect)).verdict, "unclear", "unknown verdict -> unclear");

  reply = "not json at all";
  assert.equal((await verifyFix(img, img, defect)).verdict, "unclear", "garbage -> unclear, never throws");

  status = 500;
  v = await verifyFix(img, img, defect);
  assert.equal(v.verdict, "unclear", "provider error -> unclear, never throws");

  process.env.AI_PROVIDER = "mock";
  assert.equal((await verifyFix(img, img, defect)).verdict, "fixed");

  console.log("verify tests passed");
  server.close();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
