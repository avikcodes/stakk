import { NextResponse } from "next/server";
import { executeKeywordResearchOrchestrator } from "@/lib/db/research-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { projectId, query, queryType = "topic" } = body;

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    if (!query || !query.trim()) {
      return NextResponse.json(
        { error: "A non-empty query is required" },
        { status: 400 }
      );
    }

    const result = await executeKeywordResearchOrchestrator({
      projectId: access.project.id,
      query: query.trim(),
      queryType: queryType === "keyword" ? "keyword" : "topic",
    });

    return NextResponse.json({ result });
  } catch (error: any) {
    console.error("Keyword research API error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to execute keyword research" },
      { status: 500 }
    );
  }
}

