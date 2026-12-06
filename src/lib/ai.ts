import { z } from "zod";
import { AI_VERDICTS, CATEGORIES, SEVERITIES } from "./constants";

/**
 * Provider-agnostic defect analysis.
 *
 * Configure with env vars:
 *   AI_PROVIDER = "anthropic" | "openai" | "gemini" | "mock"   (default: "openai")
 *   AI_BASE_URL = e.g. https://api.ilmu.ai/anthropic   (anthropic provider)
 *               or https://api.example.com/v1          (openai provider)
 *   AI_API_KEY  = your key (server-only, never commit)
 *   AI_MODEL    = model name from the provider's docs
 *
 * "anthropic" = Anthropic Messages API format (POST {base}/v1/messages).
 *               ILMUcode uses this: base URL https://api.ilmu.ai/anthropic
 * "openai"    = any OpenAI-compatible /chat/completions endpoint that accepts images.
 * "gemini"    = Google Gemini.
 */

const DefectSchema = z.object({
  category: z.string(),
  severity: z.string(),
  title: z.string(),
  description: z.string(),
  recommendation: z.string().optional().nullable(),
});

const AnalysisSchema = z.object({
  defects: z.array(DefectSchema),
});

export type AnalyzedDefect = {
  category: (typeof CATEGORIES)[number];
  severity: (typeof SEVERITIES)[number];
  title: string;
  description: string;
  recommendation: string;
};

export type Analysis = {
  defects: AnalyzedDefect[];
  provider: string;
};

const PROMPT = `You are a careful property defect inspector in Malaysia (new-house vacant possession checks, renovation and tenancy check-outs).
Look at the photo and list the visible defects (maximum 3). If you cannot see any defect, return an empty list - do NOT invent defects.

For each defect choose:
- category: exactly one of ${CATEGORIES.join(", ")}
- severity: exactly one of ${SEVERITIES.join(", ")}
- title: max 8 words
- description: 1-2 sentences describing what is visible and where in the photo
- recommendation: 1 short sentence on what a contractor should do

Reply with ONLY valid JSON, no markdown, in this exact shape:
{"defects":[{"category":"crack","severity":"medium","title":"Diagonal crack near window","description":"...","recommendation":"..."}]}`;

/** Pull a JSON object out of a model reply even if it wrapped it in ``` fences or prose. */
export function extractJson(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end <= start) throw new Error("AI reply contained no JSON");
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

function normalise(raw: z.infer<typeof AnalysisSchema>): AnalyzedDefect[] {
  return raw.defects.slice(0, 3).map((d) => {
    const category = d.category.toLowerCase().trim().replace(/[\s/-]+/g, "_");
    const severity = d.severity.toLowerCase().trim();
    return {
      category: (CATEGORIES as readonly string[]).includes(category)
        ? (category as AnalyzedDefect["category"])
        : "other",
      severity: (SEVERITIES as readonly string[]).includes(severity)
        ? (severity as AnalyzedDefect["severity"])
        : "medium",
      title: d.title.trim().slice(0, 120) || "Defect",
      description: d.description.trim().slice(0, 600),
      recommendation: (d.recommendation ?? "").trim().slice(0, 300),
    };
  });
}

type Img = { base64: string; mime: string };

function requireEnv(needKeyOnly = false) {
  const baseUrl = process.env.AI_BASE_URL;
  const key = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  if (!key || !model || (!needKeyOnly && !baseUrl)) {
    throw new Error("AI_BASE_URL, AI_API_KEY and AI_MODEL must be set in .env");
  }
  return { baseUrl: baseUrl ?? "", key, model };
}

async function callOpenAICompatible(prompt: string, images: Img[]): Promise<string> {
  const { baseUrl, key, model } = requireEnv();
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            ...images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.base64}` } })),
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    throw new Error(`AI provider error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const json = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
  const content = json.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((p: { text?: string }) => p.text ?? "").join("");
  }
  throw new Error("AI provider returned no message content");
}

async function callAnthropicCompatible(prompt: string, images: Img[]): Promise<string> {
  const { baseUrl, key, model } = requireEnv();
  // Accept the base URL with or without a trailing /v1.
  const root = baseUrl.replace(/\/$/, "").replace(/\/v1$/, "");
  const res = await fetch(`${root}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      Authorization: `Bearer ${key}`,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      temperature: 0.2,
      messages: [
        {
          role: "user",
          content: [
            ...images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mime, data: i.base64 } })),
            { type: "text", text: prompt },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    throw new Error(`AI provider error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const json = (await res.json()) as { content?: { type?: string; text?: string }[] };
  // Skip any "thinking" blocks; keep only the text answer.
  const text = json.content
    ?.filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("");
  if (!text) throw new Error("AI provider returned no text");
  return text;
}

async function callGemini(prompt: string, images: Img[]): Promise<string> {
  const { key, model } = requireEnv(true);
  const base = process.env.AI_BASE_URL?.replace(/\/$/, "") ?? "https://generativelanguage.googleapis.com/v1beta";
  const res = await fetch(`${base}/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: prompt }, ...images.map((i) => ({ inline_data: { mime_type: i.mime, data: i.base64 } }))],
        },
      ],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    throw new Error(`AI provider error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const json = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
  if (!text) throw new Error("AI provider returned no text");
  return text;
}

function mockReply(): string {
  return JSON.stringify({
    defects: [
      {
        category: "crack",
        severity: "medium",
        title: "Diagonal crack near corner",
        description: "[MOCK] A hairline crack runs diagonally from the corner of the wall.",
        recommendation: "[MOCK] Rake out, fill with flexible filler and repaint.",
      },
    ],
  });
}

/** Send a prompt plus images to the configured provider, parse + validate the JSON reply, retry once. */
async function askModel<T>(
  prompt: string,
  images: Img[],
  schema: z.ZodType<T>,
  mock: () => string,
): Promise<{ result: T; provider: string }> {
  const provider = (process.env.AI_PROVIDER ?? "openai").toLowerCase();

  const call = async (): Promise<string> => {
    if (provider === "mock") return mock();
    if (provider === "gemini") return callGemini(prompt, images);
    if (provider === "anthropic") return callAnthropicCompatible(prompt, images);
    if (provider === "openai") return callOpenAICompatible(prompt, images);
    throw new Error(`Unknown AI_PROVIDER "${provider}"`);
  };

  // One retry: models occasionally return malformed JSON or time out once.
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return { result: schema.parse(extractJson(await call())), provider };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("AI request failed");
}

export async function analyzeImage(buffer: Buffer, mime: string): Promise<Analysis> {
  const { result, provider } = await askModel(
    PROMPT,
    [{ base64: buffer.toString("base64"), mime }],
    AnalysisSchema,
    mockReply,
  );
  return { defects: normalise(result), provider };
}

// ---------- Before / after repair check ----------

const VerificationSchema = z.object({
  verdict: z.string(),
  reason: z.string().default(""),
});

export type Verification = {
  verdict: (typeof AI_VERDICTS)[number];
  note: string;
  provider: string;
};

const VERIFY_PROMPT = (d: { title: string; description: string; category: string }) =>
  `You are checking a repair on a property in Malaysia.
Image 1 is the BEFORE photo showing a defect. Image 2 is the AFTER photo submitted by the contractor.
Defect: ${d.title} (${d.category}). ${d.description}

Decide whether the defect in image 1 has been properly repaired in image 2.
- "fixed": it is the same area and the defect is no longer visible and the finish looks properly done.
- "not_fixed": the defect is still visible, only partly repaired, or the repair looks unfinished.
- "unclear": image 2 does not clearly show the same area (different place, too dark or blurry, or cropped).
Be strict. Do not give the benefit of the doubt. A person will double-check your answer.

Reply with ONLY valid JSON, no markdown, in this exact shape:
{"verdict":"fixed","reason":"One or two short sentences explaining what you see."}`;

/**
 * Compare the before and after photos. Never throws: on any AI failure it returns "unclear",
 * so the contractor's upload is still saved and the owner decides by eye.
 */
export async function verifyFix(
  before: { buffer: Buffer; mime: string },
  after: { buffer: Buffer; mime: string },
  defect: { title: string; description: string; category: string },
): Promise<Verification> {
  // Stay inside the serverless time limit even if the provider is slow (two attempts could take 2 minutes).
  const giveUp = new Promise<Verification>((resolve) =>
    setTimeout(
      () => resolve({ verdict: "unclear", note: "The AI check took too long. Please judge from the photos.", provider: "none" }),
      45_000,
    ).unref?.(),
  );
  return Promise.race([verifyFixInner(before, after, defect), giveUp]);
}

async function verifyFixInner(
  before: { buffer: Buffer; mime: string },
  after: { buffer: Buffer; mime: string },
  defect: { title: string; description: string; category: string },
): Promise<Verification> {
  try {
    const { result, provider } = await askModel(
      VERIFY_PROMPT(defect),
      [
        { base64: before.buffer.toString("base64"), mime: before.mime },
        { base64: after.buffer.toString("base64"), mime: after.mime },
      ],
      VerificationSchema,
      () => JSON.stringify({ verdict: "fixed", reason: "[MOCK] The defect is no longer visible." }),
    );
    const v = result.verdict.toLowerCase().trim().replace(/[\s-]+/g, "_");
    return {
      verdict: (AI_VERDICTS as readonly string[]).includes(v) ? (v as Verification["verdict"]) : "unclear",
      note: result.reason.trim().slice(0, 300),
      provider,
    };
  } catch (err) {
    console.error("AI fix check failed:", err);
    return { verdict: "unclear", note: "The AI check was not available. Please judge from the photos.", provider: "none" };
  }
}
