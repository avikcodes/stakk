import { NextRequest, NextResponse } from "next/server";
import { getAnalyticsOverview } from "@/lib/db/analytics-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    const overview = await getAnalyticsOverview(access.project.id);
    return NextResponse.json({ overview });
  } catch (err: any) {
    console.error("GET /api/analytics/overview error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load analytics overview" },
      { status: 500 }
    );
  }
}

