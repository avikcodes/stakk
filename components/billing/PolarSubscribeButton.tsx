"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth/client";

interface PolarSubscribeButtonProps {
  className?: string;
  label?: string;
}

export function PolarSubscribeButton({
  className = "",
  label = "Subscribe for $199/month",
}: PolarSubscribeButtonProps) {
  const router = useRouter();
  const session = authClient.useSession();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubscribe = async () => {
    setError(null);

    // If session is already known to be signed out, go straight to sign-up without a wasted checkout call
    if (!session.isPending && !session.data?.user) {
      router.push("/auth/sign-up?redirectTo=%2Fpricing");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/polar/checkout", {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        router.push("/auth/sign-up?redirectTo=%2Fpricing");
        return;
      }

      if (!res.ok || !data.url) {
        setError(data.error || "Unable to start Polar checkout. Please try again.");
        setIsLoading(false);
        return;
      }

      if (data.alreadySubscribed) {
        router.push("/app");
        return;
      }

      window.location.assign(data.url);
    } catch {
      setError("Network error while starting checkout. Please try again.");
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-stretch sm:items-start">
      <button
        type="button"
        onClick={handleSubscribe}
        disabled={isLoading}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#14181f] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#232933] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14181f] focus-visible:ring-offset-2 ${className}`}
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Opening Polar checkout...</span>
          </>
        ) : (
          <>
            <span>{label}</span>
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
      {error && (
        <p className="mt-2 font-mono text-xs text-rose-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
