// Shared helpers for calling the configured AI provider (Gemini primary, OpenAI secondary)
// and parsing JSON out of its response. Used by both /api/generate and /api/retro.

export const QUOTA_ERROR_MESSAGE = "AI usage limit reached, try again later.";

async function callGemini(systemPrompt: string, userPrompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY!;
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" }
      })
    }
  );

  if (res.status === 429) throw new Error(QUOTA_ERROR_MESSAGE);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Gemini request failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as any;
  const content: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) throw new Error("Gemini response missing content.");
  return content;
}

async function callOpenAI(systemPrompt: string, userPrompt: string): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY!;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ]
    })
  });

  if (res.status === 429) throw new Error(QUOTA_ERROR_MESSAGE);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`OpenAI request failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as any;
  const content: string | undefined = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenAI response missing content.");
  return content;
}

// Returns raw model output as a string, or null if no API key is configured
// (callers should fall back to their own mock response in that case).
export async function getAIContent(systemPrompt: string, userPrompt: string): Promise<string | null> {
  if (process.env.GEMINI_API_KEY) return callGemini(systemPrompt, userPrompt);
  if (process.env.OPENAI_API_KEY) return callOpenAI(systemPrompt, userPrompt);
  return null;
}

// Parses a JSON object out of model output, tolerating extra text wrapped around it.
export function extractJsonObject(content: string): any {
  try {
    return JSON.parse(content);
  } catch {
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) {
      throw new Error("Failed to parse model output as JSON.");
    }
    return JSON.parse(content.slice(start, end + 1));
  }
}