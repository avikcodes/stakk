import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AuthView } from "@neondatabase/auth-ui";

const AUTH_COPY: Record<
  string,
  { eyebrow: string; title: string; subtitle: string }
> = {
  "sign-in": {
    eyebrow: "Workspace Access",
    title: "Sign in to Stak",
    subtitle:
      "Continue working on your projects, brand context, research dossiers, and drafts.",
  },
  "sign-up": {
    eyebrow: "Create Account",
    title: "Start with Stak",
    subtitle:
      "Create your account to connect your website, calibrate brand voice, and draft research-grounded content.",
  },
  "forgot-password": {
    eyebrow: "Account Recovery",
    title: "Reset your password",
    subtitle:
      "Enter the email associated with your Stak account and we will send a reset link.",
  },
  "reset-password": {
    eyebrow: "Account Recovery",
    title: "Choose a new password",
    subtitle: "Set a new password to restore access to your Stak workspace.",
  },
  "sign-out": {
    eyebrow: "Session",
    title: "Signing out",
    subtitle: "Ending your active Stak session cleanly.",
  },
  callback: {
    eyebrow: "Authentication",
    title: "Completing sign-in",
    subtitle: "Verifying your session and redirecting to your workspace.",
  },
};

export function generateStaticParams() {
  return [
    { path: "sign-in" },
    { path: "sign-up" },
    { path: "forgot-password" },
    { path: "reset-password" },
    { path: "sign-out" },
    { path: "callback" },
  ];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ path: string }>;
}): Promise<Metadata> {
  const { path } = await params;
  const copy = AUTH_COPY[path] || {
    title: "Authentication",
    subtitle: "Access your Stak workspace.",
  };
  return {
    title: copy.title,
    description: copy.subtitle,
    robots: { index: false, follow: false },
  };
}

async function AuthContent({
  params,
}: {
  params: Promise<{ path: string }>;
}) {
  const { path } = await params;
  const copy = AUTH_COPY[path] || {
    eyebrow: "Authentication",
    title: "Stak Workspace",
    subtitle: "Authenticate to access your projects and editorial workspace.",
  };

  return (
    <div className="w-full max-w-[420px]">
      <div className="mb-7 text-center">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-stone-500">
          {copy.eyebrow}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-normal tracking-[-0.02em] text-[#14181f]">
          {copy.title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600 font-light">
          {copy.subtitle}
        </p>
      </div>

      <div className="w-full [&_[data-slot=card]]:rounded-2xl [&_[data-slot=card]]:border-stone-200/90 [&_[data-slot=card]]:bg-white [&_[data-slot=card]]:shadow-2xs">
        <AuthView pathname={path} />
      </div>
    </div>
  );
}

function AuthFallback() {
  return (
    <div className="w-full max-w-[420px]">
      <div className="mb-7 text-center space-y-2">
        <div className="mx-auto h-3 w-24 rounded bg-stone-200/70" />
        <div className="mx-auto h-8 w-48 rounded bg-stone-200/70" />
        <div className="mx-auto h-4 w-64 rounded bg-stone-100" />
      </div>
      <div className="h-72 w-full rounded-2xl border border-stone-200/90 bg-white p-6" />
    </div>
  );
}

export default function AuthPage({
  params,
}: {
  params: Promise<{ path: string }>;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-[#fbfbfa] text-[#14181f]">
      {/* Minimal Editorial Header (Instant Static Shell) */}
      <header className="w-full border-b border-stone-200/80 bg-white/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-serif text-xl tracking-[-0.02em] text-[#14181f]"
          >
            <span>STAK</span>
            <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-[10px] text-stone-600">
              $129/mo
            </span>
          </Link>
          <Link
            href="/"
            className="font-mono text-xs text-stone-500 hover:text-[#14181f] transition-colors"
          >
            ← Back to site
          </Link>
        </div>
      </header>

      {/* Main Centered Auth Surface */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-12 sm:px-6">
        <Suspense fallback={<AuthFallback />}>
          <AuthContent params={params} />
        </Suspense>
      </main>

      {/* Minimal Footer (Instant Static Shell) */}
      <footer className="border-t border-stone-200/70 py-5">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 font-mono text-[11px] text-stone-400">
          <span>Stak · Research-grounded editorial engine</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-stone-700 transition-colors">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-stone-700 transition-colors">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
