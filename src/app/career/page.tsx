import { redirect } from "next/navigation";

/** /career is the Кариера tab's address: it lives at /career/career. Old links keep working (the query is kept). */
export default async function CareerRedirect({ searchParams }: PageProps<"/career">) {
  const sp = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    for (const item of Array.isArray(value) ? value : [value]) if (item !== undefined) query.append(key, item);
  }
  const qs = query.toString();
  redirect(`/career/career${qs ? `?${qs}` : ""}`);
}
