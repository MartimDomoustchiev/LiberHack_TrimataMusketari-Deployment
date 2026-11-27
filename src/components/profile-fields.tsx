import { input, label, hint } from "@/components/ui";
import { OPEN_TO_OPTIONS, type Profile } from "@/lib/types";

/** Shared field set for onboarding and settings. */
export function ProfileFields({ profile, onboarding = false }: { profile: Profile; onboarding?: boolean }) {
  const isEmployer = profile.role === "employer";
  const isExperienced = profile.role === "experienced";
  return (
    <>
      <div>
        <label htmlFor="full_name" className={label}>Full name</label>
        <input id="full_name" name="full_name" defaultValue={profile.full_name} required className={input} />
      </div>
      {isEmployer && (
        <div>
          <label htmlFor="company_name" className={label}>Company or organisation</label>
          <input id="company_name" name="company_name" defaultValue={profile.company_name} required className={input} />
        </div>
      )}
      <div>
        <label htmlFor="headline" className={label}>
          {isEmployer ? "What do you do?" : "Headline"}
        </label>
        <input
          id="headline"
          name="headline"
          defaultValue={profile.headline}
          placeholder={isExperienced ? "Senior DevOps engineer, 12 years" : isEmployer ? "Design studio hiring juniors" : "Aspiring graphic designer"}
          className={input}
        />
      </div>
      <div>
        <label htmlFor="city" className={label}>City</label>
        <input id="city" name="city" defaultValue={profile.city} placeholder="Sofia" className={input} />
      </div>
      <div>
        <label htmlFor="bio" className={label}>About</label>
        <textarea id="bio" name="bio" rows={3} defaultValue={profile.bio} className={input} />
      </div>
      {!isEmployer && (
        <div>
          <label htmlFor="skills" className={label}>
            {isExperienced ? "Key skills (required)" : "Skills you already have (optional)"}
          </label>
          <input
            id="skills"
            name="skills"
            defaultValue={profile.declared_skills.join(", ")}
            placeholder="Figma, Illustration, Teamwork"
            required={isExperienced}
            className={input}
          />
          <p className={hint}>Separate with commas. Skills from your logged achievements are added automatically.</p>
        </div>
      )}
      {isExperienced && (
        <fieldset>
          <legend className={label}>I&apos;m open to</legend>
          <div className="flex flex-wrap gap-3">
            {OPEN_TO_OPTIONS.map((o) => (
              <label key={o} className="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-surface-2 px-3 py-1.5 text-sm font-semibold has-[:checked]:border-lagoon has-[:checked]:bg-lagoon-soft has-[:checked]:text-lagoon-ink">
                <input type="checkbox" name="open_to" value={o} defaultChecked={profile.open_to.includes(o)} />
                {o}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {!onboarding && profile.role !== "employer" && (
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-border bg-surface-2 p-4 transition has-[:checked]:border-lagoon has-[:checked]:bg-lagoon-soft">
          <input type="checkbox" name="is_discoverable" defaultChecked={profile.is_discoverable} className="mt-1 h-5 w-5" />
          <span>
            <span className="block text-sm font-semibold">Make me discoverable to employers</span>
            <span className="block text-xs text-muted">
              Off by default. When on, signed-in employers can find your profile, path progress and achievements, and message you.
              Your CV stays private.
            </span>
          </span>
        </label>
      )}
    </>
  );
}
