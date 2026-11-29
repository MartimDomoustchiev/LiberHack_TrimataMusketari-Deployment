import Link from "next/link";
import type { ReactNode } from "react";
import { LogOut, Monitor, Moon, Pencil, Settings, Sun } from "lucide-react";
import { SubmitButton } from "@/components/action-form";
import { changeName, updateSettings } from "@/app/actions/profile";
import { changePassword, deleteAccount } from "@/app/actions/account";
import { requestEmailChange, signOut } from "@/app/actions/auth";
import { setLang } from "@/app/actions/lang";
import { setTheme } from "@/app/actions/preferences";
import { ClearNotice } from "@/components/clear-notice";
import { ConfirmDialog } from "@/components/confirm-delete";
import { InlineEditor } from "@/components/inline-editor";
import { PasswordInput } from "@/components/password-input";
import { AvatarEditor } from "@/components/avatar-editor";
import { Card, PageHeader, chip, hint, input, label, textLink } from "@/components/ui";
import { avatarUrl } from "@/lib/anonymous";
import { OPEN_TO_OPTIONS } from "@/lib/types";
import { getOwnerCode } from "@/lib/companies";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { linkedinStrings } from "@/lib/i18n/linkedin";
import { LinkedinLink } from "@/components/linkedin/linkedin-link";
import { getTheme, type Theme } from "@/lib/theme";
import type { Dict } from "@/lib/i18n/dictionaries";
import "@/styles/auth.css";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.settings };
}

/** A bubble for one thing the person can change: closed it shows the value, open it shows the form. */
const bubble = "group/bubble rounded-2xl border border-border bg-surface-2 transition open:bg-surface open:shadow-card";
const bubbleSummary =
  "relative flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 pr-11 transition hover:bg-surface sm:px-5 sm:pr-12 [&::-webkit-details-marker]:hidden";
const bubbleForm = "space-y-4 border-t border-border p-4 sm:p-5";

/** `value` is left out for the password: it is never shown, not even as dots. The pencil is the universal "edit" sign. */
function BubbleRow({ label: text, value, change }: { label: string; value?: string; change: string }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        {value === undefined ? (
          <span className="block font-bold text-heading">{text}</span>
        ) : (
          <>
            <span className="block text-xs font-semibold text-muted">{text}</span>
            <span className="block font-bold wrap-anywhere text-heading">{value}</span>
          </>
        )}
      </span>
      <span className="absolute right-3 top-3 text-muted transition group-hover/bubble:text-heading sm:right-4">
        <Pencil size={16} aria-hidden="true" />
        <span className="sr-only">{change}</span>
      </span>
    </>
  );
}

function Section({ id, title, sub, children }: { id: string; title: string; sub?: string; children: ReactNode }) {
  return (
    <Card>
      <section aria-labelledby={id} className="space-y-5">
        <div>
          <h2 id={id} className="font-heading text-lg font-bold text-heading">{title}</h2>
          {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
        </div>
        {children}
      </section>
    </Card>
  );
}

const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon } as const;

function themeOptions(S: Dict["settings"]): [Theme, string][] {
  return [
    ["system", S.themeSystem],
    ["light", S.themeLight],
    ["dark", S.themeDark],
  ];
}

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const [{ supabase, user, profile }, { lang, t }, theme, sp] = await Promise.all([
    requireOnboarded(),
    getT(),
    getTheme(),
    searchParams,
  ]);
  const S = t.settings;
  const ownerCode = await getOwnerCode(supabase);
  // the LinkedIn link: read with my_linkedin(), the one place the owner's link is read
  const linkedinRow = (await supabase.rpc("my_linkedin")).data as { username: string | null; verified_at: string | null }[] | null;
  const linkedinState = { username: linkedinRow?.[0]?.username ?? null, verified: Boolean(linkedinRow?.[0]?.verified_at) };
  const deleteFailed = sp.deleteFailed === "1";
  const nameParts = [
    { id: "first_name", label: t.common.firstName, value: profile.first_name ?? "", autoComplete: "given-name", optional: false },
    { id: "middle_name", label: t.common.middleName, value: profile.middle_name ?? "", autoComplete: "additional-name", optional: true },
    { id: "last_name", label: t.common.lastName, value: profile.last_name ?? "", autoComplete: "family-name", optional: false },
  ] as const;
  const profileRows = [
    { label: t.fields.about, value: profile.bio || S.notSet },
    ...(profile.role === "experienced"
      ? [{ label: t.fields.openTo, value: profile.open_to.map((o) => t.common.openTo[o]).join(", ") || S.notSet }]
      : []),
  ];
  const emailChange = typeof sp.emailChange === "string" ? sp.emailChange : "";
  const emailNotice =
    emailChange === "done"
      ? { ok: true, text: S.emailChangeDone }
      : emailChange === "taken"
        ? { ok: false, text: S.errEmailTaken }
        : emailChange === "expired"
          ? { ok: false, text: S.emailChangeExpired }
          : emailChange === "failed"
            ? { ok: false, text: S.errGeneric }
            : null;

  return (
    <div className="stagger mx-auto max-w-xl space-y-6">
      <PageHeader
        icon={Settings}
        tone="night"
        title={S.title}
        subtitle={S.sub}
      />

      {emailNotice && (
        <>
          <ClearNotice param="emailChange" />
          <p role={emailNotice.ok ? "status" : "alert"} className={`fm ${emailNotice.ok ? "" : "fm-error"} rounded-2xl px-4 py-3 text-sm font-semibold ${emailNotice.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
            {emailNotice.text}
          </p>
        </>
      )}

      {deleteFailed && (
        <p role="alert" className="fm fm-error rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
          {S.errDelete}
        </p>
      )}

      <Card>
        <section aria-labelledby="profile-title">
        <h2 id="profile-title" className="mb-4 font-heading text-lg font-bold text-heading">{S.profileInfo}</h2>
        <div className="space-y-3">
          <AvatarEditor
            name={profile.full_name}
            src={avatarUrl(profile.avatar_path)}
            labels={{
              change: S.photoChange,
              choose: S.photoChoose,
              adjust: S.photoAdjust,
              zoom: S.photoZoom,
              none: S.photoNone,
              done: S.photoDone,
              saving: t.common.saving,
              cancel: t.common.cancel,
              remove: S.photoRemove,
              errType: S.errPhotoType,
              errSize: S.errPhotoSize,
            }}
          />
        </div>
        <div className="mt-6 border-t border-border pt-6">
          {/* one pencil for the whole section: pressing it puts the fields in place of the values, at the top */}
          <InlineEditor
            className="group/profile"
            summaryClassName="relative block cursor-pointer list-none space-y-4 pr-12 [&::-webkit-details-marker]:hidden"
            summary={
              <>
                <span className="block space-y-3 group-open/profile:hidden">
                  {profileRows.map(({ label: text, value }) => (
                    <span key={text} className="block">
                      <span className="block text-sm font-bold text-heading">{text}</span>
                      <span className="block break-words font-normal text-foreground">{value}</span>
                    </span>
                  ))}
                </span>
                <span className="absolute right-0 top-0 text-muted transition group-hover/profile:text-heading">
                  <Pencil size={18} aria-hidden="true" />
                  <span className="sr-only">{S.change}</span>
                </span>
              </>
            }
            action={updateSettings}
            submitLabel={t.common.save}
            pendingLabel={t.common.saving}
            cancelLabel={t.common.cancel}
            formClassName="mt-5 space-y-4 border-t border-border pt-5"
            showSavedMessage
          >
            <div>
              <label htmlFor="profile-bio" className={label}>{t.fields.about}</label>
              <textarea id="profile-bio" name="bio" rows={3} defaultValue={profile.bio} maxLength={1000} className={input} />
            </div>
            {profile.role === "experienced" && (
              <fieldset>
                <legend className={label}>{t.fields.openTo}</legend>
                <div className="flex flex-wrap gap-2">
                  {OPEN_TO_OPTIONS.map((o) => (
                    <label
                      key={o}
                      className="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-surface-2 px-3 py-1.5 text-sm font-semibold has-[:checked]:border-lagoon has-[:checked]:bg-lagoon-soft has-[:checked]:text-lagoon-ink"
                    >
                      <input type="checkbox" name="open_to" value={o} defaultChecked={profile.open_to.includes(o)} className="h-5 w-5" />
                      {t.common.openTo[o]}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </InlineEditor>
        </div>
        </section>
      </Card>

      <LinkedinLink state={linkedinState} L={linkedinStrings(lang)} />

      <Section id="owner-code-title" title={t.companies.ownerCodeTitle} sub={t.companies.ownerCodeSub}>
        {/* the code other owners type to add you to their company; only you see it */}
        <p className="font-heading text-2xl font-bold tracking-widest text-heading">
          <span className="sr-only">{ownerCode ?? "—"}</span>
          {/* each character drops in after the one before it: a small reveal for the one thing on this page that is a secret */}
          {[...(ownerCode ?? "—")].map((ch, i) => (
            <span key={i} aria-hidden="true" className="rise inline-block" style={{ ["--i" as string]: i + 3 }}>
              {ch}
            </span>
          ))}
        </p>
      </Section>

      <Section id="account-title" title={S.account} sub={S.accountSub}>
        {/* each is a bubble that shows its value (the password stays hidden); pressing it opens the form to change it */}
        {/* one name bubble: pressing it opens all three parts (first, middle, last) together */}
        <InlineEditor
          className={bubble}
          summaryClassName={bubbleSummary}
          summary={<BubbleRow label={S.nameTitle} value={profile.full_name} change={S.change} />}
          action={changeName}
          submitLabel={S.nameSave}
          pendingLabel={t.common.saving}
          cancelLabel={t.common.cancel}
          formClassName={bubbleForm}
          showSavedMessage
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {nameParts.map(({ id, label: text, value, autoComplete, optional }) => (
              <div key={id}>
                <label htmlFor={`name-${id}`} className={label}>{text}</label>
                <input
                  id={`name-${id}`}
                  name={id}
                  defaultValue={value}
                  required={!optional}
                  minLength={optional ? undefined : 2}
                  maxLength={40}
                  autoComplete={autoComplete}
                  className={input}
                />
              </div>
            ))}
          </div>
        </InlineEditor>

        <InlineEditor
          className={bubble}
          summaryClassName={bubbleSummary}
          summary={<BubbleRow label={S.emailLabel} value={user.email ?? ""} change={S.change} />}
          action={requestEmailChange}
          submitLabel={S.emailSend}
          pendingLabel={t.common.saving}
          cancelLabel={t.common.cancel}
          formClassName={bubbleForm}
          showSavedMessage
          clearOnSuccess
        >
          <div>
            <label htmlFor="new-email" className={label}>{S.emailNew}</label>
            <input id="new-email" name="email" type="email" autoComplete="email" required className={input} />
          </div>
          <div>
            <label htmlFor="email-password" className={label}>{S.passwordCurrent}</label>
            <PasswordInput id="email-password" name="password" autoComplete="current-password" showLabel={t.common.showPassword} />
            <p className={hint}>{S.emailHint}</p>
          </div>
        </InlineEditor>

        <InlineEditor
          className={bubble}
          summaryClassName={bubbleSummary}
          summary={<BubbleRow label={S.passwordLabel} change={S.change} />}
          action={changePassword}
          submitLabel={S.passwordSave}
          pendingLabel={t.common.saving}
          cancelLabel={t.common.cancel}
          formClassName={bubbleForm}
          showSavedMessage
          clearOnSuccess
        >
          <div>
            <label htmlFor="current_password" className={label}>{S.passwordCurrent}</label>
            <PasswordInput id="current_password" name="current_password" autoComplete="current-password" showLabel={t.common.showPassword} />
            <Link href="/forgot-password" className={`${textLink} text-xs font-bold text-brand hover:underline`}>
              {S.forgotCurrent}
            </Link>
          </div>
          <div>
            <label htmlFor="new_password" className={label}>{S.passwordNew}</label>
            <PasswordInput id="new_password" name="new_password" autoComplete="new-password" minLength={8} showLabel={t.common.showPassword} strength={t.auth.strength} />
            <p className={hint}>{t.auth.passwordHint}</p>
          </div>
          <div>
            <label htmlFor="confirm_password" className={label}>{S.passwordConfirm}</label>
            <PasswordInput id="confirm_password" name="confirm_password" autoComplete="new-password" minLength={8} showLabel={t.common.showPassword} />
          </div>
        </InlineEditor>
      </Section>

      <Section id="appearance-title" title={S.appearance} sub={S.appearanceSub}>
        <div>
          <p className={label}>{S.theme}</p>
          <div role="group" aria-label={S.theme} className="chip-spring flex flex-wrap gap-2">
            {themeOptions(S).map(([value, text]) => {
              const Icon = THEME_ICONS[value];
              return (
              <form key={value} action={setTheme.bind(null, value)}>
                <button type="submit" aria-pressed={theme === value} className={chip(theme === value)}>
                  <Icon size={15} aria-hidden="true" />
                  {text}
                </button>
              </form>
              );
            })}
          </div>
        </div>
        <div>
          <p className={label}>{t.nav.language}</p>
          <div role="group" aria-label={t.nav.language} className="chip-spring flex gap-2">
            {(["bg", "en"] as const).map((l) => (
              <form key={l} action={setLang.bind(null, l)}>
                <button type="submit" lang={l} aria-pressed={lang === l} className={chip(lang === l)}>
                  {l === "bg" ? "Български" : "English"}
                </button>
              </form>
            ))}
          </div>
        </div>
      </Section>

      <Section id="session-title" title={S.session} sub={S.sessionBody}>
        <form action={signOut}>
          <SubmitButton
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-danger bg-transparent px-5 text-sm font-bold text-danger transition hover:bg-danger-soft active:scale-[.98]"
            pendingLabel={t.common.loading}
          >
            <LogOut size={18} aria-hidden="true" /> {t.common.signOut}
          </SubmitButton>
        </form>
      </Section>

      <Section id="danger-title" title={S.danger} sub={S.dangerBody}>
        <ConfirmDialog action={deleteAccount} label={S.deleteBtn} confirmLabel={S.deleteConfirm} cancelLabel={t.common.cancel} question={S.deleteQuestion} />
      </Section>
    </div>
  );
}
