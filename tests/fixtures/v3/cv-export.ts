import { normalizeSkill } from "@/lib/contracts/skills";
import { buildCvDocument } from "@/lib/cv-export/document";

export const cvExportFixture = {
  lang: "bg",
  cv: {
    summary: "Специалист по данни с опит в автоматизирането на отчети " +
      "и подобряването на качеството на данните.",
    bullets: [
      { achievement_id: "a1", text: "Създадох табло за измерване на времето за обработка на поръчки." },
      { achievement_id: "a2", text: "Автоматизирах месечните справки и съкратих подготовката им с два дни." },
      { achievement_id: "a3", text: "Проведох три практически обучения по визуализация на данни за колеги." },
    ],
    skills: ["SQL", "Python", "Power BI"],
  },
  profile: {
    id: "review-user",
    full_name: "Неда Каравелчева",
    city: "Пловдив",
    email: "neda.karavelcheva@example.test",
    headline: "Анализатор на данни",
    skills: ["SQL", "Git"],
  },
  achievements: [
    { id: "a1", user_id: "review-user" },
    { id: "a2", user_id: "review-user" },
    { id: "a3", user_id: "review-user" },
  ],
  facts: {
    headline: null,
    location: null,
    experience: [
      {
        title: "Анализатор на данни",
        company: "Делта Логистика",
        from: "2023-06",
        to: "2026-10",
        description: "Изграждах отчети за доставки и поддържах справочници за складови наличности.",
      },
      {
        title: "Младши анализатор",
        company: "Синьо бюро",
        from: "2021-09",
        to: "2023-05",
        description: "Проверявах данни от проучвания и подготвях визуализации за клиентски презентации.",
      },
    ],
    education: [{
      school: "Пловдивски университет „Паисий Хилендарски“",
      degree: "Бакалавър",
      field: "Статистика",
      from: "2017",
      to: "2021",
    }],
    skills: [{ skill: normalizeSkill("Excel"), label: "Excel", endorsementCount: null }],
    languages: [
      { name: "Български", proficiency: "Майчин език" },
      { name: "Английски", proficiency: null, levels: { listening: "C1", reading: "C1", writing: "B2" } },
    ],
    certifications: [{
      name: "Визуализация на данни",
      issuer: "Академия за приложен анализ",
      issuedOn: "2024-11",
      credentialUrl: null,
    }],
    projects: [{
      name: "Месечен обзор на доставки",
      description: "Подготвих сравнение на сроковете за доставка по региони и сезони.",
      url: null,
    }],
  },
} satisfies Parameters<typeof buildCvDocument>[0];
