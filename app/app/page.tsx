import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getAuthenticatedUser } from "@/lib/auth/server";
import {
  hasActivePaidSubscription,
  syncCheckoutForUser,
} from "@/lib/billing/subscription-service";
import { getProjects, getArticles, getBrandVoice } from "@/lib/db/content-service";
import { ContentWorkspace } from "@/components/workspace/ContentWorkspace";

export const metadata: Metadata = {
  title: "Workspace | Stak",
  description: "Create and edit research-grounded articles with brand context.",
  alternates: {
    canonical: "/app",
  },
  robots: { index: false, follow: false },
};

async function AuthenticatedAppContent({
  searchParams,
}: {
  searchParams: Promise<{ checkout_id?: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/auth/sign-in");
  }

  let isPaid = await hasActivePaidSubscription(user.id);

  // Direct return from Polar checkout (/app?checkout_id=...) without intermediate page hop
  if (!isPaid) {
    const params = await searchParams;
    if (params?.checkout_id) {
      isPaid = await syncCheckoutForUser(params.checkout_id, user);
    }
  }

  if (!isPaid) {
    redirect("/pricing?upgrade=required");
  }

  const projects = await getProjects(user.id);
  const defaultProject = projects[0];
  const [articles, brandVoice] = defaultProject
    ? await Promise.all([
        getArticles(defaultProject.id),
        getBrandVoice(defaultProject.id),
      ])
    : [[], null];

  return (
    <ContentWorkspace
      initialProjects={projects}
      initialArticles={articles}
      initialBrandVoice={brandVoice}
      currentUser={user}
    />
  );
}

export default function AppPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout_id?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-full items-center justify-center bg-[#fbfbfa] font-mono text-xs text-stone-500">
          Loading Stak workspace...
        </div>
      }
    >
      <AuthenticatedAppContent searchParams={searchParams} />
    </Suspense>
  );
}
