import { NextResponse } from "next/server";
import { getRecentResearchRuns } from "@/lib/db/research-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");

  const access = await requireProjectAccess(projectId);
  if (access.response) return access.response;

  const runs = await getRecentResearchRuns(access.project.id, 10);
  return NextResponse.json({ runs });
}

