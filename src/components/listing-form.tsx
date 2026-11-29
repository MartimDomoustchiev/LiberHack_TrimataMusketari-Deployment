import { ActionForm } from "@/components/action-form";
import { FormFlow } from "@/components/form-flow";
import { hint, input, label } from "@/components/ui";
import { saveListing } from "@/app/actions/listings";
import { CATEGORIES, CITIES, SCHEDULES, WORKPLACES, type Listing } from "@/lib/listings";
import { todayInSofia } from "@/lib/dates";
import type { Dict } from "@/lib/i18n/dictionaries";

const box = "rounded-xl border border-border bg-surface-2 p-3.5";

/** Create or edit a listing. */
export function ListingForm({ t, listing, companyId }: { t: Dict; listing?: Listing; companyId: string }) {
  const J = t.jobs;
  const F = J.form;
  const l = listing;
  return (
    <ActionForm action={saveListing} submitLabel={l ? F.saveChanges : F.publish} pendingLabel={F.publishing} className="space-y-5">
      <FormFlow steps={3} className="space-y-5">
      {l && <input type="hidden" name="id" value={l.id} />}
      {/* the company the listing is posted for (its owners only; the server checks it) */}
      <input type="hidden" name="company_id" value={companyId} />
      <div data-field>
        <label htmlFor="title" className={label}>{F.title}</label>
        <input id="title" name="title" required minLength={3} maxLength={120} defaultValue={l?.title} placeholder={F.titlePh} className={input} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div data-field>
          <label htmlFor="category" className={label}>{F.category}</label>
          <select id="category" name="category" required defaultValue={l?.category ?? ""} className={input}>
            <option value="" disabled>—</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{J.categories[c]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="kind" className={label}>{F.kind}</label>
          <select id="kind" name="kind" defaultValue={l?.kind ?? "internship"} className={input}>
            <option value="internship">{J.kindOne.internship}</option>
            <option value="job">{J.kindOne.job}</option>
          </select>
        </div>
        <div>
          <label htmlFor="city" className={label}>{F.city}</label>
          <input id="city" name="city" maxLength={60} list="listing-cities" defaultValue={l?.city} placeholder={F.cityPh} className={input} />
          <datalist id="listing-cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div>
          <label htmlFor="workplace" className={label}>{F.workplace}</label>
          <select id="workplace" name="workplace" defaultValue={l?.workplace ?? "onsite"} className={input}>
            {WORKPLACES.map((w) => <option key={w} value={w}>{J.workplace[w]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="schedule" className={label}>{F.schedule}</label>
          <select id="schedule" name="schedule" defaultValue={l?.schedule ?? "full_time"} className={input}>
            {SCHEDULES.map((s) => <option key={s} value={s}>{J.schedule[s]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="term" className={label}>{F.term}</label>
          <input id="term" name="term" maxLength={60} defaultValue={l?.term} placeholder={F.termPh} className={input} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={box}>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-semibold text-heading">
            <input type="checkbox" name="paid" defaultChecked={l ? l.paid : true} className="size-4 shrink-0" /> {F.paid}
          </label>
          <label htmlFor="pay_text" className={`${label} mt-3`}>{F.payText}</label>
          <input id="pay_text" name="pay_text" maxLength={60} defaultValue={l?.pay_text} placeholder={F.payPh} className={`${input} bg-surface`} />
        </div>
        <div className={box}>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-semibold text-heading">
            <input type="checkbox" name="is_summer" defaultChecked={l?.is_summer ?? false} className="size-4 shrink-0" /> {F.summer}
          </label>
          <label htmlFor="closes_at" className={`${label} mt-3`}>{F.closes}</label>
          <input id="closes_at" name="closes_at" type="date" min={todayInSofia()} defaultValue={l?.closes_at ?? ""} className={`${input} bg-surface`} />
        </div>
      </div>
      <div>
        <label htmlFor="who_can_apply" className={label}>{F.who}</label>
        <input id="who_can_apply" name="who_can_apply" maxLength={200} defaultValue={l?.who_can_apply} placeholder={F.whoPh} className={input} />
      </div>
      <div>
        <label htmlFor="skills" className={label}>{F.skills}</label>
        <input id="skills" name="skills" maxLength={600} defaultValue={l?.skills.join(", ")} placeholder={F.skillsPh} className={input} aria-describedby="skills-hint" />
        <p id="skills-hint" className={hint}>{t.common.skillsHint}</p>
      </div>
      <div data-field>
        <label htmlFor="description" className={label}>{F.description}</label>
        <textarea id="description" name="description" required minLength={30} maxLength={5000} rows={9} defaultValue={l?.description} placeholder={F.descriptionPh} className={input} />
        {/* fills up to the 30-character minimum, then turns green (see FormFlow) */}
        <div className="jb-meter" aria-hidden="true"><span /></div>
      </div>
      </FormFlow>
    </ActionForm>
  );
}
