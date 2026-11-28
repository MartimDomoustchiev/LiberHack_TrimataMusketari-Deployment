import { researchWeb } from "@/lib/ai/web-research";
import { PdfFactsSchema } from "@/lib/linkedin/pdf-schema";
import { parseLinkedInUrl } from "@/lib/linkedin/url";

/** Read only public search evidence for the exact profile. Private profiles can be imported from the user's PDF. */
export async function fetchLinkedInProfile(username: string): Promise<unknown[]> {
  const url = `https://www.linkedin.com/in/${encodeURIComponent(username)}`;
  const result = await researchWeb({
    schema: PdfFactsSchema, domains: ["linkedin.com"], maxSearches: 3,
    prompt: `Find public information for exactly this LinkedIn profile: ${url}.
Search for the exact profile URL. Copy only facts explicitly visible in search results for this profile, keeping their original language. Do not use another person's profile or infer skills from their job title. Do not include contact details, birth dates or street addresses.
Return full_name, headline, location, summary, experience (title, company, from, to, description), education (school, degree, field, from, to), skills (strings), languages (name, level), certifications (name, issuer, issuedAt, url), projects (name, description, url). Dates are YYYY-MM or YYYY. Empty fields are empty strings or arrays. If no exact profile is found, return all fields empty.`,
  });
  const target = parseLinkedInUrl(url)?.username.toLowerCase();
  const found = result.sources.some(source => parseLinkedInUrl(source)?.username.toLowerCase() === target);
  return found ? [result.output] : [];
}
