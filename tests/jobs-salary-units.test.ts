import { describe, expect, it } from "vitest";
import { cardsBg, cardsEn } from "@/lib/i18n/career/cards";
import { formatSalaryText } from "@/lib/jobs/format";

type SalaryCase = [source: string, english: string];
type WordForms = { forms: SalaryCase[]; abbreviation?: boolean };

function unitCases(groups: WordForms[], placements: string[]): SalaryCase[] {
  return groups.flatMap(({ forms, abbreviation }) => forms.flatMap(([word, english]) =>
    ["", "."].flatMap((dot) => placements.map((text): SalaryCase => [
      text.replace("{word}", word + dot),
      text.replace("{word}", english + (abbreviation ? "" : dot)),
    ])),
  ));
}

const currencies: WordForms[] = [
  { forms: [["лв", "BGN"], ["Лв", "BGN"], ["ЛВ", "BGN"]], abbreviation: true },
  { forms: [["лева", "BGN"], ["Лева", "BGN"], ["ЛЕВА", "BGN"]] },
  { forms: [["евро", "€"], ["Евро", "€"], ["ЕВРО", "€"], ["€", "€"]] },
];

const periods: WordForms[] = [
  { forms: [["час", "hour"], ["Час", "Hour"], ["ЧАС", "HOUR"]] },
  { forms: [["ден", "day"], ["Ден", "Day"], ["ДЕН", "DAY"]] },
  { forms: [["дн", "day"], ["Дн", "Day"], ["ДН", "DAY"]], abbreviation: true },
  { forms: [["седмица", "week"], ["Седмица", "Week"], ["СЕДМИЦА", "WEEK"]] },
  { forms: [["седм", "week"], ["Седм", "Week"], ["СЕДМ", "WEEK"]], abbreviation: true },
  { forms: [["месец", "month"], ["Месец", "Month"], ["МЕСЕЦ", "MONTH"]] },
  { forms: [["мес", "month"], ["Мес", "Month"], ["МЕС", "MONTH"]], abbreviation: true },
  { forms: [["година", "year"], ["Година", "Year"], ["ГОДИНА", "YEAR"]] },
  { forms: [["год", "year"], ["Год", "Year"], ["ГОД", "YEAR"]], abbreviation: true },
];

const adverbs: WordForms[] = [
  { forms: [["месечно", "monthly"], ["Месечно", "Monthly"], ["МЕСЕЧНО", "MONTHLY"]] },
  { forms: [["годишно", "yearly"], ["Годишно", "Yearly"], ["ГОДИШНО", "YEARLY"]] },
];

const slashAdverbs: WordForms[] = [
  { forms: [["месечно", "month"], ["Месечно", "Month"], ["МЕСЕЧНО", "MONTH"]] },
  { forms: [["годишно", "year"], ["Годишно", "Year"], ["ГОДИШНО", "YEAR"]] },
];

const modifiers: WordForms[] = [
  { forms: [["от", "from"], ["От", "From"], ["ОТ", "FROM"]] },
  { forms: [["до", "up to"], ["До", "Up to"], ["ДО", "UP TO"]] },
  { forms: [["нетно", "net"], ["Нетно", "Net"], ["НЕТНО", "NET"]] },
  { forms: [["брутно", "gross"], ["Брутно", "Gross"], ["БРУТНО", "GROSS"]] },
];

const examples: SalaryCase[] = [
  ["5лв/час", "5BGN/hour"],
  ["2000лв.", "2000BGN"],
  ["3 000 лв./мес.", "3 000 BGN/month"],
  ["до 4500 BGN/мес", "up to 4500 BGN/month"],
  ["5лвчас", "5BGNhour"],
  ["2500левамесечно", "2500BGNmonthly"],
  ["2500лв.месечно", "2500BGNmonthly"],
  ["2500 EURМесец", "2500 EURMonth"],
  ["2500BgnЧАС", "2500BgnHOUR"],
  ["3 000 ЕВРО/МЕСЕЧНО", "3 000 €/MONTH"],
  ["3000€ / Годишно", "3000€ / Year"],
  ["3000 EUR/месечно", "3000 EUR/month"],
  ["3000 EUR/годишно", "3000 EUR/year"],
  ["От 2000-3000лв Месечно", "From 2000-3000BGN Monthly"],
  ["от 1\u00a0234,50лв. до 2\u202f500,25 лева нетно", "from 1\u00a0234,50BGN up to 2\u202f500,25 BGN net"],
  ["\t1,500.25 – 3,000.50 EUR/ЧАС брутно\t", "\t1,500.25 – 3,000.50 EUR/HOUR gross\t"],
  ["5лв-6лв/ч.", "5BGN-6BGN/hour"],
  ["До 2500 BGN/wk plus bonus", "Up to 2500 BGN/wk plus bonus"],
  ["2000 BGN/WK NET", "2000 BGN/WK NET"],
  ["2000 BGN/fortnight", "2000 BGN/fortnight"],
  ["2000 BGN/wk + bonus", "2000 BGN/wk + bonus"],
  ["2000 BGN/двуседмично", "2000 BGN/двуседмично"],
  ["2000лв./двуседмично", "2000BGN/двуседмично"],
  ["2000лв/часовник + предиобедно + отстъпка", "2000BGN/часовник + предиобедно + отстъпка"],
  ["5левант + 6ЕвроБонус + bonusмесец + предо + супернетно.", "5левант + 6ЕвроБонус + bonusмесец + предо + супернетно."],
  ["от2000 до3000 2000нетно 3000брутно брутно_нетно", "от2000 до3000 2000нетно 3000брутно брутно_нетно"],
  ["2000 BGN до 5 ч. и 6 Ч", "2000 BGN up to 5 ч. и 6 Ч"],
  ["5 лв. (ч. 2)", "5 BGN (ч. 2)"],
  // "на <period>" is "per <period>" ...
  ["1500-2500 лева на месец", "1500-2500 BGN per month"],
  ["до 100 лв. на час", "up to 100 BGN per hour"],
  ["2000 лв. На Седмица", "2000 BGN Per Week"],
  ["2000 лв. НА ДЕН", "2000 BGN PER DAY"],
  // ... but "на" stays when no period word follows, or when a number or a bare "ч" is involved
  ["2000 лв. на всеки", "2000 BGN на всеки"],
  ["2000 лв. на 5 дни", "2000 BGN на 5 дни"],
  ["2000 лв. на ч. 2", "2000 BGN на ч. 2"],
  ["заплата на фирмата", "заплата на фирмата"],
];

function amountsAndRangeSeparators(text: string): string[] {
  return text.match(/\p{Nd}+(?:[.,'’\s]\p{Nd}+)*|[^\S\r\n]*[-–—][^\S\r\n]*/gu) ?? [];
}

describe("salary units", () => {
  it.each([
    ...unitCases(currencies, ["2000{word}", "2000 {word}", "2000{word}/hour", "2000 {word} per hour"]),
    ...unitCases(periods, ["2000{word}", "2000 {word}", "2000 BGN/{word}", "2000 BGN / {word}"]),
    ...unitCases(adverbs, ["2000{word}", "2000 {word}"]),
    ...unitCases(slashAdverbs, ["2000EUR/{word}", "2000 EUR / {word}"]),
    ...unitCases([{ forms: [["ч", "hour"], ["Ч", "HOUR"]], abbreviation: true }], ["5BGN/{word}", "5 BGN / {word}"]),
    ...unitCases(modifiers, ["{word} 2000", "2000 {word}"]),
    ...examples,
  ])("translates %s to %s and preserves the amounts", (source, english) => {
    const actual = formatSalaryText(source, cardsEn.salaryPeriods, cardsEn.salaryWords);
    expect(actual).toBe(english);
    expect(formatSalaryText(actual, cardsEn.salaryPeriods, cardsEn.salaryWords)).toBe(english);
    expect(formatSalaryText(source, cardsBg.salaryPeriods, cardsBg.salaryWords)).toBe(source);
    expect(amountsAndRangeSeparators(actual ?? "")).toEqual(amountsAndRangeSeparators(source));
  });
});
