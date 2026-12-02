import { NextResponse } from "next/server";
import { getAuthenticatedUser, type AuthenticatedUser } from "./server";
import { getProject, type ProjectWithStats } from "@/lib/db/content-service";
import { hasActivePaidSubscription } from "@/lib/billing/subscription-service";

export type AuthCheckResult =
  | { user: AuthenticatedUser; response?: undefined }
  | { user?: undefined; response: NextResponse };

export type ProjectAccessResult =
  | { user: AuthenticatedUser; project: ProjectWithStats; response?: undefined }
  | { user?: undefined; project?: undefined; response: NextResponse };

/**
 * Verifies that the current request has BOTH a valid Neon Auth session
 * AND an active paid Polar subscription. Never trusts client-supplied user IDs or isPaid flags.
 */
export async function requireApiAuth(): Promise<AuthCheckResult> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      response: NextResponse.json(
        { error: "Authentication required. Please sign in to continue." },
        { status: 401 }
      ),
    };
  }

  const isPaid = await hasActivePaidSubscription(user.id);
  if (!isPaid) {
    return {
      response: NextResponse.json(
        {
          error: "An active Stak subscription ($199/month) is required to access this workspace.",
          code: "SUBSCRIPTION_REQUIRED",
          redirectTo: "/pricing",
        },
        { status: 402 }
      ),
    };
  }

  return { user };
}

/**
 * Verifies that the authenticated paid Neon Auth user owns the requested project.
 */
export async function requireProjectAccess(
  projectId: string | null | undefined
): Promise<ProjectAccessResult> {
  const authResult = await requireApiAuth();
  if (authResult.response) {
    return { response: authResult.response };
  }

  if (!projectId || !projectId.trim()) {
    return {
      response: NextResponse.json(
        { error: "projectId is required" },
        { status: 400 }
      ),
    };
  }

  const project = await getProject(projectId.trim(), authResult.user.id);
  if (!project) {
    return {
      response: NextResponse.json(
        { error: "Project not found or access denied" },
        { status: 403 }
      ),
    };
  }

  return { user: authResult.user, project };
}
