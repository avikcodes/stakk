import { createPolar, type Environment } from "@polar-sh/sdk/2026-10";

let cachedPolar: ReturnType<typeof createPolar> | null = null;
let cachedKey: string | null = null;

export function getPolarEnvironment(): Environment {
  const raw = (process.env.POLAR_ENVIRONMENT || "production").trim().toLowerCase();
  return raw === "sandbox" ? "sandbox" : "production";
}

export function getPolarAccessToken(): string {
  const token = process.env.POLAR_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new Error("POLAR_ACCESS_TOKEN environment variable is not configured.");
  }
  return token;
}

export function getPolarWebhookSecret(): string {
  const secret = process.env.POLAR_WEBHOOK_SECRET?.trim();
  if (!secret) {
    throw new Error("POLAR_WEBHOOK_SECRET environment variable is not configured.");
  }
  return secret;
}

export function getPolarProductId(): string {
  const productId = process.env.POLAR_PRODUCT_ID?.trim();
  if (!productId) {
    throw new Error("POLAR_PRODUCT_ID environment variable is not configured.");
  }
  return productId;
}

export function getAppBaseUrl(): string {
  const url = (process.env.NEXT_PUBLIC_APP_URL || "https://stak.co.in").trim();
  return url.replace(/\/+$/, "");
}

/**
 * Returns a server-only Polar SDK client configured from environment variables.
 * Never call or import this module from client components.
 */
export function getPolarClient(): ReturnType<typeof createPolar> {
  const accessToken = getPolarAccessToken();
  const environment = getPolarEnvironment();
  const cacheKey = `${environment}:${accessToken.slice(0, 12)}`;

  if (cachedPolar && cachedKey === cacheKey) {
    return cachedPolar;
  }

  cachedPolar = createPolar({
    accessToken,
    environment,
  });
  cachedKey = cacheKey;
  return cachedPolar;
}
