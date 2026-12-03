/**
 * Run: npx tsx scripts/test-backend.ts
 * Tests the AI module, storage and /api/analyze WITHOUT needing a real API key
 * or a database: it spins up fake AI servers locally.
 */
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";

process.chdir(mkdtempSync(path.join(os.tmpdir(), "defectai-test-")));

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let lastRequest: { url?: string; headers: http.IncomingHttpHeaders; body: any } | null = null;
let mode: "good" | "fenced" | "badjson-once" | "http500" | "badcategory" = "good";
let calls = 0;

const reply = (defects: unknown) => JSON.stringify({ defects });
const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    calls++;
    lastRequest = { url: req.url, headers: req.headers, body: JSON.parse(raw || "{}") };
    if (mode === "http500") {
      res.writeHead(500).end("boom");
      return;
    }
    let text = reply([{ category: "crack", severity: "high", title: "Wall crack", description: "Long crack.", recommendation: "Fill it." }]);
    if (mode === "fenced") text = "Here you go:\n```json\n" + text + "\n```";
    if (mode === "badjson-once" && calls % 2 === 1) text = "not json at all";
    if (mode === "badcategory")
      text = reply([{ category: "Water Leak/Stain", severity: "SEVERE", title: "x", description: "y" }]);
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url?.endsWith("/v1/messages")) {
      res.end(JSON.stringify({ content: [{ type: "thinking", thinking: "hmm" }, { type: "text", text }] }));
    } else if (req.url?.includes(":generateContent")) {
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
    } else {
      res.end(JSON.stringify({ choices: [{ message: { content: text } }] }));
    }
  });
});

async function main() {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;

  const { analyzeImage, extractJson } = await import("@/lib/ai");
  const { POST: analyze } = await import("@/app/api/analyze/route");
  const { readPhoto, isSafeFilename } = await import("@/lib/storage");
  const { DefectInput, DefectPatch, InspectionInput } = await import("@/lib/validation");

  let passed = 0;
  const t = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed++;
    console.log("  ok  " + name);
  };

  // --- extractJson
  await t("extractJson: plain, fenced, wrapped in prose", () => {
    assert.deepEqual(extractJson('{"a":1}'), { a: 1 });
    assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
    assert.deepEqual(extractJson('Sure! {"a":1} hope that helps'), { a: 1 });
    assert.throws(() => extractJson("no json here"));
  });

  // --- OpenAI-compatible provider
  process.env.AI_PROVIDER = "openai";
  process.env.AI_BASE_URL = base + "/v1/";
  process.env.AI_API_KEY = "test-key";
  process.env.AI_MODEL = "test-model";

  await t("openai provider: sends bearer key, model and base64 image to /chat/completions", async () => {
    mode = "good";
    const r = await analyzeImage(PNG, "image/png");
    assert.equal(r.defects[0].category, "crack");
    assert.equal(r.defects[0].severity, "high");
    assert.equal(lastRequest!.url, "/v1/chat/completions");
    assert.equal(lastRequest!.headers.authorization, "Bearer test-key");
    assert.equal(lastRequest!.body.model, "test-model");
    const img = lastRequest!.body.messages[0].content[1].image_url.url as string;
    assert.ok(img.startsWith("data:image/png;base64,"));
  });

  await t("handles markdown-fenced JSON", async () => {
    mode = "fenced";
    assert.equal((await analyzeImage(PNG, "image/png")).defects.length, 1);
  });

  await t("retries once when the first reply is not JSON", async () => {
    mode = "badjson-once";
    calls = 0;
    assert.equal((await analyzeImage(PNG, "image/png")).defects.length, 1);
    assert.equal(calls, 2);
  });

  await t("normalises unknown category/severity to safe values", async () => {
    mode = "badcategory";
    const d = (await analyzeImage(PNG, "image/png")).defects[0];
    assert.equal(d.category, "water_leak_stain");
    assert.equal(d.severity, "medium");
  });

  await t("provider HTTP error -> throws", async () => {
    mode = "http500";
    await assert.rejects(analyzeImage(PNG, "image/png"), /AI provider error 500/);
  });

  // --- Anthropic-style provider (ILMUcode)
  await t("anthropic provider: /v1/messages, x-api-key, version header, base64 image, skips thinking", async () => {
    mode = "good";
    process.env.AI_PROVIDER = "anthropic";
    process.env.AI_BASE_URL = base + "/anthropic";
    process.env.AI_API_KEY = "test-key";
    const r = await analyzeImage(PNG, "image/png");
    assert.equal(r.defects[0].category, "crack");
    assert.equal(lastRequest!.url, "/anthropic/v1/messages");
    assert.equal(lastRequest!.headers["x-api-key"], "test-key");
    assert.equal(lastRequest!.headers["anthropic-version"], "2023-06-01");
    assert.equal(lastRequest!.body.model, "test-model");
    const img = lastRequest!.body.messages[0].content[0];
    assert.equal(img.type, "image");
    assert.equal(img.source.media_type, "image/png");
    assert.equal(img.source.type, "base64");
  });

  await t("anthropic provider: base URL ending in /v1 is not doubled", async () => {
    process.env.AI_BASE_URL = base + "/anthropic/v1/";
    await analyzeImage(PNG, "image/png");
    assert.equal(lastRequest!.url, "/anthropic/v1/messages");
  });

  // --- Gemini provider
  await t("gemini provider: key header + inline_data", async () => {
    mode = "good";
    process.env.AI_PROVIDER = "gemini";
    process.env.AI_BASE_URL = base + "/v1beta";
    const r = await analyzeImage(PNG, "image/png");
    assert.equal(r.defects[0].category, "crack");
    assert.equal(lastRequest!.headers["x-goog-api-key"], "test-key");
    assert.ok(lastRequest!.url!.includes("/models/test-model:generateContent"));
    assert.equal(lastRequest!.body.contents[0].parts[1].inline_data.mime_type, "image/png");
  });

  await t("mock provider needs no key", async () => {
    process.env.AI_PROVIDER = "mock";
    delete process.env.AI_API_KEY;
    assert.equal((await analyzeImage(PNG, "image/png")).provider, "mock");
  });

  // --- /api/analyze route
  const post = (body: FormData) => analyze(new Request("http://x/api/analyze", { method: "POST", body }));
  const photoForm = (bytes: Buffer, type: string, name = "a.png") => {
    const f = new FormData();
    f.set("photo", new File([new Uint8Array(bytes)], name, { type }));
    return f;
  };

  await t("route: valid photo -> saved + defects returned", async () => {
    const res = await post(photoForm(PNG, "image/png"));
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.ok(isSafeFilename(j.photo));
    assert.equal(j.defects.length, 1);
    assert.ok(await readPhoto(j.photo));
    assert.equal(readdirSync("uploads").length >= 1, true);
  });

  await t("route: AI failure still saves photo and returns aiError (no 500)", async () => {
    process.env.AI_PROVIDER = "openai";
    process.env.AI_API_KEY = "k";
    process.env.AI_BASE_URL = base + "/v1";
    mode = "http500";
    const res = await post(photoForm(PNG, "image/png"));
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.deepEqual(j.defects, []);
    assert.ok(j.aiError);
    assert.ok(await readPhoto(j.photo));
  });

  await t("route: rejects missing field, wrong type, fake image, oversize", async () => {
    assert.equal((await post(new FormData())).status, 400);
    assert.equal((await post(photoForm(Buffer.from("hello"), "text/plain", "a.txt"))).status, 400);
    assert.equal((await post(photoForm(Buffer.from("not really a png"), "image/png"))).status, 400);
    const big = Buffer.concat([PNG, Buffer.alloc(8 * 1024 * 1024)]);
    assert.equal((await post(photoForm(big, "image/png"))).status, 400);
  });

  await t("photos: path traversal and non-uuid names are refused", async () => {
    for (const bad of ["../.env", "..%2F.env", "a.png", "x/../../etc/passwd"]) {
      assert.equal(isSafeFilename(bad), false);
      assert.equal(await readPhoto(bad), null);
    }
  });

  // --- validation schemas used by the DB routes
  await t("validation: inspection/defect/patch schemas", () => {
    const photo = "123e4567-e89b-12d3-a456-426614174000.jpg";
    const ok = InspectionInput.parse({
      propertyName: " Unit 12-3 ",
      defects: [{ photo, category: "crack", severity: "low", title: "t", room: "Kitchen" }],
    });
    assert.equal(ok.propertyName, "Unit 12-3");
    assert.equal(ok.defects[0].description, "");
    assert.throws(() => InspectionInput.parse({ propertyName: "" }));
    assert.throws(() => DefectInput.parse({ photo: "../x.png", category: "crack", severity: "low", title: "t", room: "r" }));
    assert.throws(() => DefectInput.parse({ photo, category: "hacked", severity: "low", title: "t", room: "r" }));
    assert.deepEqual(DefectPatch.parse({ status: "fixed" }), { status: "fixed" });
    assert.throws(() => DefectPatch.parse({}));
    assert.throws(() => DefectPatch.parse({ status: "deleted" }));
  });

  console.log(`\n${passed} checks passed`);
}

main()
  .catch((e) => {
    console.error("\nFAILED:", e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
