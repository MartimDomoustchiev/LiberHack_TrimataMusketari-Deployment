import { Packer } from "docx";
import { isV3Enabled } from "@/lib/contracts/flags";
import { buildCvDocx } from "@/lib/cv-export/docx";
import { buildCvText } from "@/lib/cv-export/text";
import { loadCvDocument } from "@/lib/cv-export/load";
import { getT } from "@/lib/i18n/server";
import { getOptionalUser } from "@/lib/session";

const cacheHeaders = { "Cache-Control": "no-store" };

function attachment(name: string, ext = "docx"): string {
  const stem = name.replace(/[^\p{L}\p{M}\p{N} .'-]/gu, "-").replace(/^[.\s-]+|[.\s-]+$/g, "");
  const ascii = stem.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const utf8 = encodeURIComponent(`${stem || "Europass"}-CV.${ext}`)
    .replace(/'/g, "%27");
  return `attachment; filename="${ascii || "Europass"}-CV.docx"; filename*=UTF-8''${utf8}`;
}

/** Download the signed-in user's own saved CV: editable Word (format=docx) or plain text (format=txt). */
export async function GET(request: Request): Promise<Response> {
  if (!isV3Enabled()) return new Response(null, { status: 404, headers: cacheHeaders });

  const [{ supabase, user, profile }, { lang, t }] = await Promise.all([getOptionalUser(), getT()]);
  const errors = t.coach.cvExport.errors;
  if (!user) return Response.json({ error: errors.signIn }, { status: 401, headers: cacheHeaders });
  const format = new URL(request.url).searchParams.get("format");
  if (format !== "docx" && format !== "txt") {
    return Response.json({ error: errors.format }, { status: 400, headers: cacheHeaders });
  }
  const cv = profile && await loadCvDocument({ supabase, user, profile, lang });
  if (!cv) return Response.json({ error: errors.missing }, { status: 404, headers: cacheHeaders });

  if (format === "txt") {
    return new Response(buildCvText(cv), {
      headers: {
        ...cacheHeaders,
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": attachment(cv.name, "txt"),
      },
    });
  }

  return new Response(await Packer.toArrayBuffer(buildCvDocx(cv)), {
    headers: {
      ...cacheHeaders,
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": attachment(cv.name),
    },
  });
}
