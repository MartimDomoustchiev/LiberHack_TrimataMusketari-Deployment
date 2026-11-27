import type { Lang } from "@/lib/i18n/dictionaries";

export type AuthEmailKind = "confirm" | "signin" | "reset" | "email_change";

const COPY = {
  bg: {
    confirm: {
      subject: "Потвърди имейла си за OneForAll",
      title: (name: string) => (name ? `Здравей, ${name}!` : "Здравей!"),
      body: "Остава една стъпка: потвърди имейла си и започни своя път към първата работа.",
      button: "Потвърди имейла",
    },
    signin: {
      subject: "Твоят линк за вход в OneForAll",
      title: (name: string) => (name ? `Здравей, ${name}!` : "Здравей!"),
      body: "Натисни бутона, за да влезеш в OneForAll. Ако имейлът ти още не е потвърден, това го потвърждава.",
      button: "Влез в OneForAll",
    },
    reset: {
      subject: "Нова парола за OneForAll",
      title: () => "Нова парола",
      body: "Получихме заявка за нова парола за твоя профил. Натисни бутона, за да избереш нова.",
      button: "Задай нова парола",
    },
    email_change: {
      subject: "Потвърди новия си имейл за OneForAll",
      title: (name: string) => (name ? `Здравей, ${name}!` : "Здравей!"),
      body: "Получихме заявка този адрес да стане имейлът на твоя профил. Натисни бутона, за да потвърдиш. Ако не си го поискал, игнорирай този имейл.",
      button: "Потвърди новия имейл",
    },
    fallback: "Ако бутонът не работи, копирай този линк в браузъра:",
    ignore: "Ако не си поискал този имейл, просто го игнорирай. Линкът важи ограничено време.",
    tagline: "От първия стаж до мечтаната работа",
  },
  en: {
    confirm: {
      subject: "Confirm your email for OneForAll",
      title: (name: string) => (name ? `Hi ${name}!` : "Hi!"),
      body: "One step left: confirm your email and start your path to a first job.",
      button: "Confirm email",
    },
    signin: {
      subject: "Your OneForAll sign-in link",
      title: (name: string) => (name ? `Hi ${name}!` : "Hi!"),
      body: "Tap the button to sign in to OneForAll. If your email isn't confirmed yet, this confirms it.",
      button: "Sign in to OneForAll",
    },
    reset: {
      subject: "Reset your OneForAll password",
      title: () => "New password",
      body: "We received a request to reset the password for your account. Tap the button to choose a new one.",
      button: "Set a new password",
    },
    email_change: {
      subject: "Confirm your new OneForAll email",
      title: (name: string) => (name ? `Hi ${name}!` : "Hi!"),
      body: "We received a request to use this address as the email of your profile. Tap the button to confirm. If you didn't ask for this, ignore this email.",
      button: "Confirm new email",
    },
    fallback: "If the button doesn't work, copy this link into your browser:",
    ignore: "If you didn't ask for this email, you can ignore it. The link expires after a while.",
    tagline: "From your first internship to your dream job",
  },
} as const;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Branded, email-client-safe HTML (tables + inline styles) plus a plain-text version. */
export function renderAuthEmail(kind: AuthEmailKind, lang: Lang, opts: { name?: string; link: string; siteUrl: string }) {
  const c = COPY[lang];
  const k = c[kind];
  const name = (opts.name ?? "").split(" ")[0];
  const link = esc(opts.link);
  const site = esc(opts.siteUrl);
  const html = `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(k.subject)}</title></head>
<body style="margin:0;padding:0;background:#fafafc;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fafafc;padding:24px 12px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
    <tr><td style="padding:0 8px 16px;font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:bold;color:#2e2a40;">
      <a href="${site}" style="color:#2e2a40;text-decoration:none;">One<span style="color:#b84e00;">ForAll</span></a>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid #e6e4ee;border-radius:16px;padding:32px 28px;font-family:Arial,Helvetica,sans-serif;color:#2e2a40;">
      <div style="height:6px;width:72px;border-radius:6px;background:#ec7000;margin-bottom:20px;"></div>
      <h1 style="margin:0 0 12px;font-family:Arial,Helvetica,sans-serif;font-size:26px;line-height:1.2;color:#2e2a40;">${esc(k.title(name))}</h1>
      <p style="margin:0 0 24px;font-size:16px;line-height:1.55;color:#4a4558;">${esc(k.body)}</p>
      <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:#b84e00;">
        <a href="${link}" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px;">${esc(k.button)}</a>
      </td></tr></table>
      <p style="margin:24px 0 6px;font-size:13px;line-height:1.5;color:#6b6680;">${esc(c.fallback)}</p>
      <p style="margin:0 0 20px;font-size:13px;line-height:1.5;word-break:break-all;"><a href="${link}" style="color:#b84e00;">${link}</a></p>
      <p style="margin:0;font-size:13px;line-height:1.5;color:#6b6680;">${esc(c.ignore)}</p>
    </td></tr>
    <tr><td style="padding:16px 8px;text-align:center;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#6b6680;">
      <a href="${site}" style="color:#6b6680;">OneForAll</a> · ${esc(c.tagline)}
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
  const text = `${k.title(name)}\n\n${k.body}\n\n${k.button}: ${opts.link}\n\n${c.ignore}\n\nOneForAll · ${c.tagline}\n${opts.siteUrl}`;
  return { subject: k.subject, html, text };
}
