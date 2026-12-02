export interface OpenRouterMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface GenerateWithOpenRouterOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  retries?: number;
}

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callOpenRouter(
  messages: OpenRouterMessage[],
  options: GenerateWithOpenRouterOptions = {}
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    throw new Error("OPENROUTER_API_KEY_MISSING");
  }

  const model =
    options.model ||
    process.env.OPENROUTER_MODEL?.trim() ||
    "google/gemini-2.0-flash-001";
  const timeoutMs = options.timeoutMs ?? 45000;
  const maxRetries = options.retries ?? 2;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          "HTTP-Referer": "https://stak.co.in",
          "X-Title": "Stak AI Content Engine",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: options.temperature ?? 0.3,
          max_tokens: options.maxTokens ?? 3500,
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        console.error(
          `OpenRouter API error (attempt ${attempt + 1}/${maxRetries + 1}):`,
          response.status,
          errorText.slice(0, 300)
        );

        if (RETRYABLE_STATUSES.has(response.status) && attempt < maxRetries) {
          await delay(800 * Math.pow(2, attempt));
          continue;
        }

        if (response.status === 401 || response.status === 403) {
          throw new Error("AI provider authentication failed. Check server configuration.");
        }
        if (response.status === 429) {
          throw new Error("AI provider rate limit reached. Please retry in a moment.");
        }
        throw new Error(`AI generation request failed (HTTP ${response.status}). Please retry.`);
      }

      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        throw new Error("AI provider returned an empty response. Please retry.");
      }

      return content.trim();
    } catch (err: unknown) {
      clearTimeout(timer);
      const isAbort = err instanceof Error && err.name === "AbortError";
      lastError = isAbort
        ? new Error("AI request timed out. Please retry.")
        : err instanceof Error
        ? err
        : new Error("AI request failed.");

      if ((isAbort || lastError.message.includes("fetch")) && attempt < maxRetries) {
        await delay(800 * Math.pow(2, attempt));
        continue;
      }

      if (attempt >= maxRetries) {
        throw lastError;
      }
    }
  }

  throw lastError || new Error("AI request failed.");
}
