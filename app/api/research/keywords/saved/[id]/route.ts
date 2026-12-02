import { NextResponse } from "next/server";
import { removeSavedKeyword } from "@/lib/db/research-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    const success = await removeSavedKeyword(access.project.id, id);
    return NextResponse.json({ success });
  } catch (error: any) {
    console.error("Delete saved keyword error:", error);
    return NextResponse.json(
      { error: "Failed to remove saved keyword" },
      { status: 500 }
    );
  }
}

