import { input, label, hint } from "@/components/ui";
import { OPEN_TO_OPTIONS, type Profile } from "@/lib/types";
import type { Dict } from "@/lib/i18n/dictionaries";

/** Shared field set for onboarding and settings. */
export function ProfileFields({ profile, t, onboarding = false, showName = true }: { profile: Profile; t: Dict; onboarding?: boolean; showName?: boolean }) {
  const isEmployer = profile.role === "employer";
  const isExperienced = profile.role === "experienced";
  const f = t.fields;
  return (
    <>
      {!onboarding && profile.role !== "youth" && profile.is_verified && (
        <p role="note" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink">
          {isEmployer ? f.reverifyEmployer : f.reverify}
        </p>
      )}
      {showName && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="first_name" className={label}>{t.common.firstName}</label>
            <input id="first_name" name="first_name" defaultValue={profile.first_name ?? ""} autoComplete="given-name" required minLength={2} maxLength={40} className={input} />
          </div>
          <div>
            <label htmlFor="middle_name" className={label}>{t.common.middleName}</label>
            <input id="middle_name" name="middle_name" defaultValue={profile.middle_name ?? ""} autoComplete="additional-name" maxLength={40} className={input} />
          </div>
          <div>
            <label htmlFor="last_name" className={label}>{t.common.lastName}</label>
            <input id="last_name" name="last_name" defaultValue={profile.last_name ?? ""} autoComplete="family-name" required minLength={2} maxLength={40} className={input} />
          </div>
        </div>
      )}
      {isEmployer && (
        <div>
          <label htmlFor="company_name" className={label}>{f.company}</label>
          <input id="company_name" name="company_name" defaultValue={profile.company_name} required className={input} />
        </div>
      )}
      <div>
        <label htmlFor="headline" className={label}>{isEmployer ? f.headlineEmployer : f.headline}</label>
        <input id="headline" name="headline" defaultValue={profile.headline} placeholder={f.headlinePh[profile.role]} className={input} />
      </div>
      <div>
        <label htmlFor="city" className={label}>{f.city}</label>
        <input id="city" name="city" defaultValue={profile.city} placeholder={f.cityPh} className={input} />
      </div>
      <div>
        <label htmlFor="bio" className={label}>{f.about}</label>
        <textarea id="bio" name="bio" rows={3} defaultValue={profile.bio} className={input} />
      </div>
      {!isEmployer && (
        <div>
          <label htmlFor="skills" className={label}>{isExperienced ? f.skillsExperienced : f.skillsYouth}</label>
          <input
            id="skills"
            name="skills"
            defaultValue={profile.declared_skills.join(", ")}
            placeholder={f.skillsPh}
            required={isExperienced}
            className={input}
          />
          <p className={hint}>{f.skillsAuto}</p>
        </div>
      )}
      {isExperienced && (
        <fieldset>
          <legend className={label}>{f.openTo}</legend>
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
      {profile.role !== "youth" && "verification_note" in profile && (
        <div>
          <label htmlFor="verification_note" className={label}>{f.verifyLabel}</label>
          <input
            id="verification_note"
            name="verification_note"
            maxLength={300}
            defaultValue={profile.verification_note ?? ""}
            placeholder={f.verifyPh}
            className={input}
          />
          <p className={hint}>{f.verifyHint}</p>
        </div>
      )}
      {!onboarding && profile.role !== "employer" && (
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-border bg-surface-2 p-4 transition has-[:checked]:border-lagoon has-[:checked]:bg-lagoon-soft">
          <input type="checkbox" name="is_discoverable" defaultChecked={profile.is_discoverable} className="mt-1 h-5 w-5" />
          <span>
            <span className="block text-sm font-bold text-heading">{f.discoverTitle}</span>
            <span className="block text-xs text-muted">{f.discoverBody}</span>
          </span>
        </label>
      )}
    </>
  );
}
