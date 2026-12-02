import { NextRequest, NextResponse } from "next/server";
import {
  getRedditComments,
  searchAndSaveRedditDiscussions,
} from "@/lib/db/reddit-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    const status = searchParams.get("status") || undefined;

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    const comments = await getRedditComments(access.project.id, status);
    return NextResponse.json({ comments });
  } catch (err: any) {
    console.error("GET /api/social/reddit/comments error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load Reddit comments" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { projectId, topic } = body;

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    if (!topic || !topic.trim()) {
      return NextResponse.json(
        { error: "projectId and topic are required" },
        { status: 400 }
      );
    }

    const saved = await searchAndSaveRedditDiscussions(projectId, topic.trim());
    return NextResponse.json({ comments: saved }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/social/reddit/comments error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to research Reddit discussions" },
      { status: 500 }
    );
  }
}

