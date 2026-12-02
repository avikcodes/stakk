import { NextResponse } from "next/server";
import { z } from "zod";
import { getProjects, createProject } from "@/lib/db/content-service";
import { assertSafeExternalUrl } from "@/lib/security/url-validator";
import { requireApiAuth } from "@/lib/auth/authorize";

const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  companyName: z.string().trim().min(1).max(120).optional(),
  domain: z.string().trim().max(255).optional(),
  websiteUrl: z.string().trim().max(255).optional(),
  description: z.string().trim().max(2000).optional(),
  companyDescription: z.string().trim().max(2000).optional(),
  industry: z.string().trim().max(200).optional(),
  targetAudience: z.string().trim().max(500).optional(),
  productsServices: z.string().trim().max(1000).optional(),
  companyContext: z.string().max(20000).optional(),
});

export async function GET() {
  try {
    const auth = await requireApiAuth();
    if (auth.response) return auth.response;

    const projects = await getProjects(auth.user.id);
    return NextResponse.json({ projects });
  } catch (err) {
    console.error("GET /api/projects error:", err);
    return NextResponse.json({ error: "Failed to load projects" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiAuth();
    if (auth.response) return auth.response;

    const raw = await req.json();
    const parsed = createProjectSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid project fields provided." }, { status: 400 });
    }

    const body = parsed.data;
    const name = body.name || body.companyName;
    if (!name) {
      return NextResponse.json({ error: "Company / Project name is required" }, { status: 400 });
    }

    const rawDomain = (body.domain || body.websiteUrl || "").trim();
    let safeDomain = rawDomain;
    if (rawDomain) {
      try {
        const normalized = assertSafeExternalUrl(rawDomain, "Website URL");
        safeDomain = normalized.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
      } catch (urlErr: unknown) {
        return NextResponse.json(
          { error: urlErr instanceof Error ? urlErr.message : "Invalid website URL" },
          { status: 400 }
        );
      }
    }

    const result = await createProject({
      userId: auth.user.id,
      name,
      domain: safeDomain,
      description: body.description || body.companyDescription,
      industry: body.industry,
      targetAudience: body.targetAudience,
      productsServices: body.productsServices,
      companyContext: body.companyContext,
    });

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ project: result.project }, { status: 201 });
  } catch (err) {
    console.error("POST /api/projects error:", err);
    return NextResponse.json({ error: "Failed to create project" }, { status: 500 });
  }
}
