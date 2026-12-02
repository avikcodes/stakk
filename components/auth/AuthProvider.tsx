"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AuthUIProvider } from "@neondatabase/auth-ui";
import { authClient } from "@/lib/auth/client";

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();

  return (
    <div className="neon-auth-ui">
      <AuthUIProvider
        authClient={authClient as never}
        navigate={router.push}
        replace={router.replace}
        Link={Link}
        redirectTo="/app"
        magicLink={false}
        multiSession={false}
        apiKey={false}
        passkey={false}
        oneTap={false}
      >
        {children}
      </AuthUIProvider>
    </div>
  );
}
