import { linkedinStrings } from "@/lib/i18n/linkedin";

/** The confirmation email: one button, the link works for an hour (see requestLinkedinConfirmation). */
export function linkedinConfirmMail(lang: string, link: string): { subject: string; html: string; text: string } {
  const L = linkedinStrings(lang);
  return {
    subject: L.mailSubject,
    text: `${L.mailBody}\n\n${link}\n`,
    html: `<p>${L.mailBody}</p><p><a href="${link}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#1f4aa8;color:#fff;text-decoration:none;font-weight:700">${L.mailButton}</a></p><p style="color:#777;font-size:12px">${link}</p>`,
  };
}
