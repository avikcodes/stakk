import { NextResponse } from "next/server";
import { getProjectBrandVoice, saveProjectBrandVoice } from "@/lib/db/brand-voice-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");
  const access = await requireProjectAccess(projectId);
  if (access.response) return access.response;

  const brandVoice = await getProjectBrandVoice(access.project.id);
  return NextResponse.json({ brandVoice });
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const access = await requireProjectAccess(body.projectId);
    if (access.response) return access.response;

    const updated = await saveProjectBrandVoice(access.project.id, body);
    return NextResponse.json({ brandVoice: updated });
  } catch (error: any) {
    console.error("PATCH /api/brand-voice error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update brand voice" },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  return PATCH(req);
}
