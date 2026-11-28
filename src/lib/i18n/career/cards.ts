/** Suffixes that can appear in saved salary text. */
export const cardsEn = {
  salaryPeriods: {
    "/h": "/h",
    "/d": "/d",
    "/wk": "/wk",
    "/yr": "/yr",
    "/mo": "/mo",
    "/month": "/month",
    " per month": " per month",
  },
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
};

export type SalaryPeriodLabels = typeof cardsEn.salaryPeriods;
