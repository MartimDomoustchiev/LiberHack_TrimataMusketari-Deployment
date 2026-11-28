/** Suffixes that can appear in saved salary text. */
const salaryPeriodsEn = {
  "/h": "/h",
  "/d": "/d",
  "/wk": "/wk",
  "/yr": "/yr",
  "/mo": "/mo",
  "/month": "/month",
  " per month": " per month",
};

const salaryWordsEn = {
  currencies: { лв: "BGN", лева: "BGN", евро: "€" },
  periods: {
    час: "hour",
    ч: "hour",
    ден: "day",
    дн: "day",
    седмица: "week",
    седм: "week",
    месец: "month",
    мес: "month",
    месечно: "monthly",
    година: "year",
    год: "year",
    годишно: "yearly",
  },
  slashPeriods: { месечно: "month", годишно: "year" },
  modifiers: { до: "up to", от: "from", нетно: "net", брутно: "gross" },
  // "на месец" is how Bulgarian ads say "per month"; "на" is only translated right before a period word
  per: { на: "per" },
};

export type SalaryPeriodLabels = typeof salaryPeriodsEn;
export type SalaryWordLabels = typeof salaryWordsEn;

export const cardsEn: { salaryPeriods: SalaryPeriodLabels; salaryWords: SalaryWordLabels | null } = {
  salaryPeriods: salaryPeriodsEn,
  salaryWords: salaryWordsEn,
};

export const cardsBg: typeof cardsEn = {
  salaryPeriods: {
    "/h": "/час",
    "/d": "/ден",
    "/wk": "/седмица",
    "/yr": "/година",
    "/mo": "/месец",
    "/month": "/месец",
    " per month": "/месец",
  },
  salaryWords: null,
};
