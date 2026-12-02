import { NextRequest, NextResponse } from "next/server";
import { getRedditUsage } from "@/lib/db/reddit-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    const usage = await getRedditUsage(access.project.id);
    return NextResponse.json({ usage });
  } catch (err: any) {
    console.error("GET /api/social/reddit/usage error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load Reddit usage" },
      { status: 500 }
    );
  }
}

