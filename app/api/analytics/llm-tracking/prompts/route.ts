import { NextRequest, NextResponse } from "next/server";
import { getTrackedPrompts, createTrackedPrompt } from "@/lib/db/analytics-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    const prompts = await getTrackedPrompts(access.project.id);
    return NextResponse.json({ prompts });
  } catch (err: any) {
    console.error("GET /api/analytics/llm-tracking/prompts error:", err);
    return NextResponse.json({ error: err.message || "Failed to load tracked prompts" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { projectId, promptText, targetBrand, knownCompetitors, runImmediately } = body;

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    if (!promptText || !promptText.trim()) {
      return NextResponse.json(
        { error: "promptText is required" },
        { status: 400 }
      );
    }

    const created = await createTrackedPrompt({
      projectId: access.project.id,
      promptText: promptText.trim(),
      targetBrand: targetBrand?.trim() || "Stak",
      knownCompetitors: knownCompetitors?.trim() || undefined,
      runImmediately: runImmediately ?? true,
    });

    return NextResponse.json({ prompt: created }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/analytics/llm-tracking/prompts error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to create tracked prompt" },
      { status: 500 }
    );
  }
}
