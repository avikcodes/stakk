import { NextResponse } from "next/server";
import { z } from "zod";
import { getArticles, createArticle } from "@/lib/db/content-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

const createArticleSchema = z.object({
  projectId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(300),
  content: z.string().optional(),
  status: z.enum(["draft", "in_review", "published"]).optional(),
  targetKeywords: z.string().max(1000).optional(),
  researchBrief: z.string().max(30000).optional(),
  outline: z.string().max(20000).optional(),
});

const VALID_STATUSES = new Set(["all", "draft", "in_review", "published"]);

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    const rawStatus = searchParams.get("status");
    const status =
      rawStatus && VALID_STATUSES.has(rawStatus)
        ? (rawStatus as "all" | "draft" | "in_review" | "published")
        : undefined;

    const access = await requireProjectAccess(projectId);
    if (access.response) return access.response;

    const articles = await getArticles(access.project.id, status);
    return NextResponse.json({ articles });
  } catch (err) {
    console.error("GET /api/articles error:", err);
    return NextResponse.json({ error: "Failed to load articles" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = createArticleSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "projectId and a valid title are required" },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const access = await requireProjectAccess(body.projectId);
    if (access.response) return access.response;

    const result = await createArticle({
      projectId: body.projectId,
      title: body.title,
      content: body.content,
      status: body.status,
      targetKeywords: body.targetKeywords,
      researchBrief: body.researchBrief,
      outline: body.outline,
    });

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ article: result.article }, { status: 201 });
  } catch (err) {
    console.error("POST /api/articles error:", err);
    return NextResponse.json({ error: "Failed to create article" }, { status: 500 });
  }
}
