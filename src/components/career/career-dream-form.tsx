import { ActionForm } from "@/components/action-form";
import { Card, hint, input, label } from "@/components/ui";
import { addDreamCareer } from "@/app/actions/career-careers";
import { MAX_DREAM_LENGTH } from "@/lib/ai/path";
import type { CareerDict } from "@/lib/i18n/career";

/** "Have a dream of your own?": free text that the server turns into a role profile (see `addDreamCareer`). Server component. */
export function CareerDreamForm({ c }: { c: CareerDict }) {
  const D = c.careers.dream;
  return (
    <Card>
      <section aria-labelledby="career-dream-title">
        <h2 id="career-dream-title" className="font-heading text-lg font-bold text-heading">
          {D.title}
        </h2>
        <p className="mt-0.5 text-sm text-muted">{D.sub}</p>
        <ActionForm action={addDreamCareer} submitLabel={D.submit} pendingLabel={D.adding} resetOnSuccess className="mt-4 space-y-3">
          <div>
            <label htmlFor="career-dream" className={label}>
              {D.label}
            </label>
            <input id="career-dream" name="dream" required minLength={3} maxLength={MAX_DREAM_LENGTH} autoComplete="off" placeholder={D.placeholder} aria-describedby="career-dream-hint" className={input} />
            <p id="career-dream-hint" className={hint}>
              {D.hint}
            </p>
          </div>
        </ActionForm>
      </section>
    </Card>
  );
}
