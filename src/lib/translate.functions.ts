import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const inputSchema = z.object({
  texts: z.array(z.string().min(1).max(600)).min(1).max(120),
  target: z.enum(["hi"]).default("hi"),
});

export const translateTexts = createServerFn({ method: "POST" })
  .inputValidator((input) => inputSchema.parse(input))
  .handler(async ({ data }) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return { translations: data.texts };

    const prompt = [
      "Translate each string of the JSON array from English to Hindi (Devanagari).",
      "Rules: keep brand/product names (FixNear India, Aadhaar, PAN, GST, WhatsApp) as-is,",
      "keep numbers, symbols, emails and currency untouched, keep the same array length and order,",
      "translate UI labels naturally and concisely.",
      'Respond ONLY with JSON: {"translations": ["..."]}',
      "",
      JSON.stringify(data.texts),
    ].join("\n");

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      },
    );

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Translation failed (${response.status}): ${detail.slice(0, 200)}`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const content = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";

    let translations: string[] = [];
    try {
      const parsed = JSON.parse(content) as { translations?: unknown };
      if (Array.isArray(parsed.translations)) {
        translations = parsed.translations.map((value, index) =>
          typeof value === "string" && value.trim() ? value : data.texts[index],
        );
      }
    } catch {
      translations = [];
    }

    if (translations.length !== data.texts.length) {
      translations = data.texts;
    }

    return { translations };
  });
