import { NextRequest, NextResponse } from "next/server";
import { analyzeAndGenerateBrandVoice } from "@/lib/db/brand-voice-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { projectId } = body;

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    const brandVoice = await analyzeAndGenerateBrandVoice(access.project.id);
    return NextResponse.json({
      success: true,
      message: "Successfully analyzed website and existing content to generate Brand Voice context.",
      brandVoice,
    });
  } catch (err: any) {
    console.error("POST /api/brand-voice/generate error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to analyze and generate brand voice" },
      { status: 500 }
    );
  }
}

