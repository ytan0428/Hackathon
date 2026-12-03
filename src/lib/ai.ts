import { z } from "zod";
import { CATEGORIES, SEVERITIES } from "./constants";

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

async function callOpenAICompatible(base64: string, mime: string): Promise<string> {
  const baseUrl = process.env.AI_BASE_URL;
  const key = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  if (!baseUrl || !key || !model) {
    throw new Error("AI_BASE_URL, AI_API_KEY and AI_MODEL must be set in .env");
  }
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
            { type: "text", text: PROMPT },
            { type: "image_url", image_url: { url: `data:${mime};base64,${base64}` } },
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

async function callAnthropicCompatible(base64: string, mime: string): Promise<string> {
  const baseUrl = process.env.AI_BASE_URL;
  const key = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  if (!baseUrl || !key || !model) {
    throw new Error("AI_BASE_URL, AI_API_KEY and AI_MODEL must be set in .env");
  }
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
            { type: "image", source: { type: "base64", media_type: mime, data: base64 } },
            { type: "text", text: PROMPT },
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

async function callGemini(base64: string, mime: string): Promise<string> {
  const key = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  if (!key || !model) throw new Error("AI_API_KEY and AI_MODEL must be set in .env");
  const base = process.env.AI_BASE_URL?.replace(/\/$/, "") ?? "https://generativelanguage.googleapis.com/v1beta";
  const res = await fetch(`${base}/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [
        { parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: base64 } }] },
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

export async function analyzeImage(buffer: Buffer, mime: string): Promise<Analysis> {
  const provider = (process.env.AI_PROVIDER ?? "openai").toLowerCase();
  const base64 = buffer.toString("base64");

  const call = async (): Promise<string> => {
    if (provider === "mock") return mockReply();
    if (provider === "gemini") return callGemini(base64, mime);
    if (provider === "anthropic") return callAnthropicCompatible(base64, mime);
    if (provider === "openai") return callOpenAICompatible(base64, mime);
    throw new Error(`Unknown AI_PROVIDER "${provider}"`);
  };

  // One retry: models occasionally return malformed JSON or time out once.
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const text = await call();
      const parsed = AnalysisSchema.parse(extractJson(text));
      return { defects: normalise(parsed), provider };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("AI analysis failed");
}
