import { NextResponse } from "next/server";
import { z } from "zod";
import { getArticle, updateArticle, deleteArticle } from "@/lib/db/content-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

const updateArticleSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  content: z.string().optional(),
  status: z.enum(["draft", "in_review", "published"]).optional(),
  targetKeywords: z.string().max(1000).nullable().optional(),
  researchBrief: z.string().max(30000).nullable().optional(),
  outline: z.string().max(20000).nullable().optional(),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const article = await getArticle(id);
    if (!article) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    const access = await requireProjectAccess(article.projectId);
    if (access.response) return access.response;

    return NextResponse.json({ article });
  } catch (err) {
    console.error("GET /api/articles/[id] error:", err);
    return NextResponse.json({ error: "Failed to load article" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await getArticle(id);
    if (!existing) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    const access = await requireProjectAccess(existing.projectId);
    if (access.response) return access.response;

    const raw = await req.json();
    const parsed = updateArticleSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid article update payload" }, { status: 400 });
    }
    const updated = await updateArticle(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    return NextResponse.json({ article: updated });
  } catch (err) {
    console.error("PATCH /api/articles/[id] error:", err);
    return NextResponse.json({ error: "Failed to update article" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await getArticle(id);
    if (!existing) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    const access = await requireProjectAccess(existing.projectId);
    if (access.response) return access.response;

    const success = await deleteArticle(id);
    if (!success) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/articles/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete article" }, { status: 500 });
  }
}
