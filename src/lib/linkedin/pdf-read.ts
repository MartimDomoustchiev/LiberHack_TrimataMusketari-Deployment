import "server-only";
import { generateText, Output } from "ai";
import { withModelFallback } from "@/lib/ai/model";
import type { PdfRead } from "@/lib/linkedin/import-flow";
import { factsFromPdfOutput, profileNameFromRecord } from "@/lib/linkedin/parse";
import { PDF_SYSTEM_PROMPT, PdfFactsSchema } from "@/lib/linkedin/pdf-schema";

/**
 * Has Gemini read an uploaded LinkedIn PDF (already checked: real PDF by its first bytes, 2 MB at most) into ProfileFacts,
 * plus the name it shows (only to compare with the account name).
 * The PDF goes to the model as a file part, never as text in the prompt, and the system prompt says it is data.
 * Reading a file takes longer than the 15 s default, so the time budget is larger. Throws when every model fails;
 * the caller answers with a friendly message.
 */
export async function readPdfFacts(bytes: Uint8Array): Promise<PdfRead> {
  const { output } = await withModelFallback(
    (model, abortSignal) =>
      generateText({
        model,
        abortSignal,
        maxRetries: 1,
        output: Output.object({ schema: PdfFactsSchema }),
        system: PDF_SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "Copy the facts of the attached LinkedIn profile PDF into the fields." },
              { type: "file", data: bytes, mediaType: "application/pdf" },
            ],
          },
        ],
      }),
    { perModelMs: 45_000, totalMs: 80_000 },
  );
  return { facts: factsFromPdfOutput(output), name: profileNameFromRecord(output) };
}
