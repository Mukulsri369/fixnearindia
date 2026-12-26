import { GoogleGenAI } from "@google/genai";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const inputSchema = z.object({
  texts: z.array(z.string().min(1).max(600)).min(1).max(120),
  target: z.enum(["hi"]).default("hi"),
});

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

export const translateTexts = createServerFn({ method: "POST" })
  .inputValidator((input) => inputSchema.parse(input))
  .handler(async ({ data }) => {
    const ai = getGeminiClient();
    if (!ai) {
      return { translations: data.texts, skipped: true };
    }

    const prompt = [
      "Translate each string of the JSON array from English to Hindi (Devanagari).",
      "Keep the exact same array length and order.",
      "",
      JSON.stringify(data.texts),
    ].join("\n");

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: prompt,
      system_instruction:
        "You are a UI translator for FixNear India. Translate English UI strings naturally and concisely into Hindi (Devanagari). Keep brand and product names (FixNear India, FixNear, Aadhaar, PAN, GST, WhatsApp, AMC, UPI, IFSC) as-is, and keep numbers, symbols, emails, URLs, and currency symbols untouched. Return a JSON object with a 'translations' array matching the exact input array length and order.",
      generation_config: {
        thinking_level: "minimal",
      },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            translations: {
              type: "array",
              items: { type: "string" },
              description: "Hindi translations matching the input array order and length.",
            },
          },
          required: ["translations"],
        },
      },
    });

    const content = interaction.output_text?.trim() || "{}";
    let translations: string[] = [];

    try {
      const parsed = JSON.parse(content) as { translations?: unknown };
      if (Array.isArray(parsed.translations)) {
        translations = parsed.translations.map((value, index) =>
          typeof value === "string" && value.trim() ? value : data.texts[index],
        );
      }
    } catch {
      throw new Error("Hindi translation returned an unreadable response. Please try again.");
    }

    if (translations.length !== data.texts.length) {
      throw new Error("Hindi translation returned an incomplete result. Please try again.");
    }

    return { translations };
  });
