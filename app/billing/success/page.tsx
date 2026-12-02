import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getAuthenticatedUser } from "@/lib/auth/server";
import {
  hasActivePaidSubscription,
  syncCheckoutForUser,
} from "@/lib/billing/subscription-service";

export const metadata: Metadata = {
  title: "Confirming Subscription | Stak",
  robots: { index: false, follow: false },
};

async function BillingSuccessContent({
  searchParams,
}: {
  searchParams: Promise<{ checkout_id?: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/auth/sign-in");
  }

  let isPaid = await hasActivePaidSubscription(user.id);

  if (!isPaid) {
    const resolved = await searchParams;
    if (resolved?.checkout_id) {
      isPaid = await syncCheckoutForUser(resolved.checkout_id, user);
    }
  }

  if (isPaid) {
    redirect("/app");
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-2xs">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-stone-500">
        Subscription Confirmation
      </p>
      <h1 className="mt-2 font-serif text-2xl font-normal text-[#14181f]">
        Finalizing your Stak subscription
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-stone-600 font-light">
        We received your return from Polar checkout and are confirming payment via webhook. This usually takes a few seconds.
      </p>
      <div className="mt-6 flex flex-col gap-2.5">
        <Link
          href="/app"
          className="inline-flex items-center justify-center rounded-lg bg-[#14181f] px-5 py-2.5 text-sm font-medium text-white hover:bg-stone-800 transition-colors"
        >
          Open Stak Workspace →
        </Link>
        <Link
          href="/pricing"
          className="inline-flex items-center justify-center rounded-lg border border-stone-200 bg-white px-5 py-2.5 text-xs font-mono text-stone-600 hover:bg-stone-50 transition-colors"
        >
          Return to Pricing
        </Link>
      </div>
    </div>
  );
}

export default function BillingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout_id?: string }>;
}) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#fbfbfa] px-4 text-[#14181f]">
      <Suspense
        fallback={
          <div className="font-mono text-xs text-stone-500">
            Confirming your subscription...
          </div>
        }
      >
        <BillingSuccessContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
