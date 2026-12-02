import { NextRequest, NextResponse } from "next/server";
import {
  getBacklinkOpportunities,
  discoverAndSaveBacklinkOpportunities,
} from "@/lib/db/backlinks-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    const opportunities = await getBacklinkOpportunities(access.project.id);
    return NextResponse.json({ opportunities });
  } catch (err: any) {
    console.error("GET /api/social/backlinks/opportunities error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load backlink opportunities" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { projectId, query } = body;

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    if (!query || !query.trim()) {
      return NextResponse.json(
        { error: "projectId and query are required" },
        { status: 400 }
      );
    }

    const discovered = await discoverAndSaveBacklinkOpportunities(
      projectId,
      query.trim()
    );
    return NextResponse.json({ opportunities: discovered }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/social/backlinks/opportunities error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to discover backlink opportunities" },
      { status: 500 }
    );
  }
}

