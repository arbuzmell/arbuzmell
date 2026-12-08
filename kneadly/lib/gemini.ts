// Minimal Gemini REST client (Google AI Studio key). No SDK needed.
export type Part = {
  text?: string;
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
  [k: string]: unknown; // e.g. thoughtSignature must be echoed back verbatim
};
export type Content = { role: "user" | "model"; parts: Part[] };

export type FunctionDecl = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export const hasGemini = () => !!process.env.GEMINI_API_KEY;

export async function generate(opts: {
  system: string;
  contents: Content[];
  functions?: FunctionDecl[];
  json?: boolean;
  temperature?: number;
}): Promise<Content> {
  const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: opts.contents,
        tools: opts.functions?.length ? [{ functionDeclarations: opts.functions }] : undefined,
        generationConfig: {
          temperature: opts.temperature ?? 0.6,
          ...(opts.json ? { responseMimeType: "application/json" } : {}),
        },
      }),
    },
  );
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { candidates?: { content?: Content }[] };
  const content = data.candidates?.[0]?.content;
  if (!content?.parts) throw new Error("Gemini returned no content");
  return { role: "model", parts: content.parts };
}

export const textOf = (c: Content) => c.parts.map((p) => p.text ?? "").join("").trim();
