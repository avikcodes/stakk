import { NextRequest, NextResponse } from "next/server";
import { getArticlePublications, getProjectPublications } from "@/lib/db/integrations-service";
import { getArticle } from "@/lib/db/content-service";
import { requireProjectAccess } from "@/lib/auth/authorize";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const articleId = searchParams.get("articleId");
    const projectId = searchParams.get("projectId");

    if (articleId) {
      const article = await getArticle(articleId);
      if (!article) {
        return NextResponse.json({ error: "Article not found" }, { status: 404 });
      }
      const access = await requireProjectAccess(article.projectId);
      if (access.response) return access.response;

      const history = await getArticlePublications(articleId);
      return NextResponse.json({ history });
    }

    if (projectId) {
      const access = await requireProjectAccess(projectId);
      if (access.response) return access.response;

      const history = await getProjectPublications(access.project.id);
      return NextResponse.json({ history });
    }

    return NextResponse.json(
      { error: "Either articleId or projectId is required" },
      { status: 400 }
    );
  } catch (err: any) {
    console.error("GET /api/integrations/history error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load publication history" },
      { status: 500 }
    );
  }
}

