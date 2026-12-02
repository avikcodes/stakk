import { createNeonAuth } from "@neondatabase/auth/next/server";

const baseUrl = process.env.NEON_AUTH_BASE_URL;
const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET;

if (!baseUrl) {
  throw new Error("NEON_AUTH_BASE_URL environment variable is required.");
}

if (!cookieSecret || cookieSecret.length < 32) {
  throw new Error(
    "NEON_AUTH_COOKIE_SECRET environment variable must be at least 32 characters."
  );
}

export const auth = createNeonAuth({
  baseUrl,
  cookies: {
    secret: cookieSecret,
  },
});

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  image?: string | null;
}

/**
 * Retrieves the currently authenticated Neon Auth user on the server.
 * Never trusts client-supplied user IDs.
 */
export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  try {
    const result = await auth.getSession();
    const user = result?.data?.user;
    if (!user?.id) {
      return null;
    }
    return {
      id: user.id,
      email: user.email,
      name: user.name ?? null,
      image: user.image ?? null,
    };
  } catch (err) {
    console.error("Failed to verify Neon Auth session:", err);
    return null;
  }
}
