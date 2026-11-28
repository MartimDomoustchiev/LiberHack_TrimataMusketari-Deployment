import type { InterviewEvaluation } from "@/lib/coach/interview";
import type { InterviewTurn } from "@/lib/contracts/interview";
import type { Lang } from "@/lib/i18n/dictionaries";
import { interviewLessonIds, interviewSkills } from "./interview-chapter";

const prompts = {
  en: [
    "How would you find deliveries with no matching scan?",
    "The join returns more deliveries than the source table. How would you investigate?",
    "Show how you would keep only the latest scan per delivery.",
    "Tell me how you raised a data issue with a colleague. What did they need to know?",
    "What would you measure to see whether the fix worked?",
    "The missing scans occur in one depot. How would you verify the cause?",
    "How would you explain the impact when you still aren't sure of the cause?",
    "What check would you schedule before the next report goes out?",
  ],
  bg: [
    "Как ще намериш доставките, за които няма запис от сканиране?",
    "След обединяването излизат повече доставки, отколкото в изходната таблица. Как ще провериш защо?",
    "Как ще запазиш само последното сканиране за всяка доставка?",
    "Дай пример как съобщи за проблем в данните. Какво трябваше да знае човекът отсреща?",
    "Какво ще измериш, за да провериш дали поправката е сработила?",
    "Липсващите сканирания са в едно депо. Как ще провериш причината?",
    "Как ще обясниш последиците, докато причината още не е ясна?",
    "Каква проверка ще насрочиш преди изпращането на следващия отчет?",
  ],
};

const strong = {
  en: [
    "I would LEFT JOIN on delivery ID, then keep rows where the scan's non-null primary key is NULL.",
    "I would compare distinct delivery IDs before and after, then group scans by delivery ID and count rows.",
    "I would rank with ROW_NUMBER per delivery by scanned time, then scan ID as a tie-break, and keep row 1.",
    "I sent three sample IDs, the affected period and the extra count. We agreed who would fix it.",
    "I would compare the share of deliveries without scans before and after by day, using the same cutoff.",
    "I would compare event time and ingest time, then confirm the delayed IDs against the depot's export.",
    "I would state the affected dates and counts, list the suspected cause, and say what would confirm it.",
    "I would alert when the missing-scan rate exceeds the agreed threshold after the data arrives.",
  ],
  bg: [
    "Ще използвам LEFT JOIN по номер на доставка и ще оставя редовете без първичен ключ на сканирането.",
    "Ще сравня броя на различните доставки и ще преброя записите от сканиране за всяка доставка.",
    "Ще използвам ROW_NUMBER по доставка, с подредба по време и номер на сканиране, и ще запазя първия ред.",
    "В учебен проект изпратих три номера, засегнатия период и броя дубликати. Уточнихме кой ще ги провери.",
    "Ще сравня дела на доставките без сканиране преди и след поправката, със същия краен час.",
    "Ще сравня часа на събитието и часа на получаване и ще сверя забавените записи с файла на депото.",
    "Ще посоча датите и броя записи, вероятната причина и проверката, която може да я потвърди.",
    "Ще настроя сигнал при дял над договорения праг, след като изтече срокът за пристигане на данните.",
  ],
};

const weak = {
  en: [
    "I would use SQL and maybe a join.", "Unclear.", "I would keep the latest ones.",
    "I told them there was a problem.", "I would check the numbers.",
    "I would ask someone.", "I would tell them there was an impact.", "An automated check.",
  ],
  bg: [
    "Ще използвам SQL и може би JOIN.", "Не знам.", "Ще запазя последните.",
    "Казах, че има проблем.", "Ще проверя числата.",
    "Ще питам някого.", "Ще кажа, че има проблем.", "Автоматична проверка.",
  ],
};

/** Return fictional weak or strong evidence for the same eight questions. */
export function interviewTranscriptFixture(lang: Lang, strength: "weak" | "strong"): InterviewTurn[] {
  const answers = strength === "strong" ? strong[lang] : weak[lang];
  return prompts[lang].flatMap((content, index): InterviewTurn[] => [
    { role: "interviewer", content },
    { role: "candidate", content: answers[index] },
  ]);
}

/** Return a fictional model evaluation for a matching transcript. */
export function interviewEvaluationFixture(lang: Lang, strength: "weak" | "strong"): InterviewEvaluation {
  const passed = strength === "strong";
  const bg = lang === "bg";
  const actions = passed
    ? bg
      ? ["Провери как се държи JOIN при празен ключ.", "Добави тест за закъснели сканирания.",
        "Посочи срок за следващата актуализация в доклада."]
      : ["Test how the join handles a null key.", "Add a test for scans arriving late.",
        "Add a time for the next update to the incident note."]
    : bg
      ? ["Упражни LEFT JOIN и посочи как ще намериш липсващите сканирания.",
        "Определи с какъв дял ще сравниш данните преди и след поправката.",
        "Опиши засегнатите доставки и датите, когато докладваш грешката."]
      : ["Practise LEFT JOIN and identify which rows have no scan.",
        "Define the rate you would compare before and after the fix.",
        "Include the affected deliveries and dates when you report the issue."];
  return {
    scores: interviewSkills.map((skill, index) => ({ skill, score: (passed ? [83, 77] : [45, 55])[index] })),
    verdict: passed ? "passed" : "not_yet",
    improvements: actions.map((action, index) => ({ lessonId: interviewLessonIds[index], action })),
  };
}
