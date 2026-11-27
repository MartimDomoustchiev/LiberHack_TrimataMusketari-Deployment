# OneForAll — build your career path, prove it, get found

> Working name, inspired by the team (Трите мускетари, "all for one, one for all").
> Alternative names: **PathUp**, **Stepwise**, **Vouch**.
> Version 2: reworked into a LinkedIn-style career platform built around career paths (previous version was a beginner job board).

## 1. The problem

**Two groups, one broken market.**

**Young people** do not know the steps from where they are to the job they want. They have nothing to put on a CV, no network, and nobody to guide them.
- In 2025, **13.8% of young Bulgarians (15–29) were neither working nor studying (NEET)**, the 2nd-highest share in the EU (Eurostat, via BTA).
- Youth unemployment (under 25) was about **11.5% in May 2026** (Eurostat monthly figure, via Trading Economics).

**Employers** say they cannot find the right people, especially experienced ones. Senior people are in demand, but a keyword search on a CV does not show who is actually right: what they have done, what they are open to, and who vouches for them.

The big Bulgarian boards (jobs.bg, zaplata.bg, DEV.bg) are listings. LinkedIn is a network that rewards people who already have a track record and connections. Neither one says "here are the steps to get there" or keeps a living record of what you have actually done.

## 2. The idea (one sentence)

**A LinkedIn-style platform where you pick a dream career, get a step-by-step path, log what you actually do on each step, and get discovered by employers who see real progress and proof, not just a CV.**

### Who it is for
| Role | What they get |
|---|---|
| **Youth** (primary: 16–29, students, school-leavers, career-switchers) | A clear career path, a place to log achievements, a profile that grows with them, direct contact with employers |
| **Experienced / senior people** (secondary) | A profile built on logged achievements and availability, so the right employers can find them. They can also mentor youth and vouch for them |
| **Employers** (companies, NGOs, startups) | Search by skills, proof and path progress, instead of keywords. Describe a need in plain language and get ranked, explained matches |

The two groups feed each other: seniors give youth guidance and vouches, and the youth pipeline gives employers early access to talent.

## 3. Core features

1. **Dream → Career Path.** The user picks or types a goal ("graphic designer", "backend developer", "nurse"). AI generates a path of about 5–8 steps (learn, build, practice, get certified, apply). Each step has concrete actions. The user can edit steps and mark them done.
2. **Achievement Log.** Quick entries for what you did: a project, a course, a volunteer task, a competition, a job. Each entry has a title, description, skills, date and an optional proof link or file. An entry can be attached to a path step, which moves progress forward. This log becomes the profile.
3. **Living Profile (LinkedIn-style).** Public profile showing the dream, path progress, logged achievements, skills and endorsements. It is auto-generated from the log, so there is no blank page. A CV can be exported from it.
4. **Employer Discovery.** Employers search by role, skills, city, and availability. They can also describe the person they need in plain language, and AI ranks candidates and explains each match ("did 3 logged design projects, 5/6 path steps done, endorsed by a senior designer"). They can message candidates directly.
5. **Seniors, found.** Experienced people mark what they are open to (full-time, part-time, advisory, mentoring) and their key skills. Employers can filter for "experienced" and see logged achievements plus endorsements, which makes the right person easier to spot.
6. **Endorsements and Mentors.** Experienced users can endorse a specific achievement or skill ("I reviewed this project, it is solid"). A short, specific endorsement on a logged item beats a generic recommendation.
7. **Jobs and opportunities (light).** Employers can post roles and tasks. Candidates get matched by path and skills. This is secondary to discovery.

## 4. Competitors and the gap

| Competitor | What it does | Why it doesn't solve our problem |
|---|---|---|
| **LinkedIn** | Professional network, profiles, jobs, messaging | Rewards people who already have experience and a network. No guided path, and profile quality depends on the user knowing what to write. Employers rely on keyword search |
| **jobs.bg, zaplata.bg** | Largest general job boards in Bulgaria | Listings only; assumes you already have a CV and experience |
| **DEV.bg** | Niche board for IT jobs | IT only, mostly experienced roles |
| **Karieri.bg, xiro.bg, WorkTalent** | Student, internship and young-people listings | Listing boards; no path, no living record |
| **Headstarter (BG, 2019)** | Internships for high-school students | Small and older; current status unclear |
| **HiredBySkill, Fueler, TaTio (international)** | No-degree jobs, portfolio of proof, work simulations | Not in Bulgaria; Fueler is portfolio-only, no path or employer discovery in one product |
| **Global Mentorship Initiative, Wevise, Mentor Spaces (international)** | Volunteer career mentorship for underserved groups | Mentoring only, no profile, path or employer discovery |
| **Roadmap-style sites (e.g. learning roadmaps)** | Not researched yet | To check before the pitch: how they handle logging and employers |

**Gap:** we found no Bulgarian platform that combines **(1) a guided career path, (2) a living log of what you have done, and (3) direct employer discovery**, for both youth and experienced people. LinkedIn is the nearest comparison, and our difference is that **progress and proof drive discovery, not a self-written CV and a network.** The gap claim is based on our searches, so we phrase it as "we found no", not "nobody has".

## 5. Hackathon MVP: one hero flow

This is a two-sided product, so we build one flow end to end and seed the rest with demo data.

### Hero flow (fully built)
> **Youth picks a dream → AI generates the path → logs an achievement and attaches it to a step → progress and profile update → an employer searches, finds them with an explained match, and sends a message.**

### Built but simple
- Experienced-person profile with "open to" and skills (one example of finding the right senior)
- Endorse button on a logged achievement
- Employer account that can search and message

### Seeded / demo data (not built as full flows)
- About 10 youth profiles and 4–5 experienced profiles with paths and logged achievements
- 3–4 employers and 6–8 open roles

### Phase 2 (mention in the pitch, don't build)
- Verifying achievements (employer or institution confirms)
- Learning-resource and course integrations in each step
- AI mock interviews and CV polishing
- School, university and Employment Agency partnerships
- Mobile app
- Team and company pages

## 6. Demo script (about 3 minutes)

1. **Hook (20s):** "Every 7th young person in Bulgaria neither works nor studies. And employers say they can't find the right people. Meet Maria, 18, and Petar, a senior engineer."
2. **Dream and path (40s):** Maria types "I want to be a graphic designer". AI builds a 6-step path.
3. **Log (40s):** She logs "designed a logo for my school club" with a link, and attaches it to step 2. Progress moves and her profile fills in.
4. **Opt in (10s):** She switches on “discoverable to employers”. It is off by default.
5. **AI CV (20s):** One click generates her CV from the log, each line tied to something she really did, and she exports it as a PDF.
6. **Endorse (20s):** A senior designer opens “Discover youth”, finds Maria and endorses that logged item.
7. **Employer finds her (50s):** (second browser window) An employer types "junior designer in Sofia, can start part-time". The results rank Maria with a clear reason. The employer sends her a message.
8. **Seniors (20s):** The same search with "experienced" shows Petar, with his achievements and availability, so the right senior is easy to spot.
9. **Close (10s):** "All for one: your progress is your CV."

## 7. Pages (MVP)

| Page | Purpose |
|---|---|
| `/` | Landing: problem, how it works, call to action for youth, experienced people and employers |
| `/onboarding` | Pick role (youth / experienced / employer) and, for youth, the dream |
| `/path` | The career path with steps and progress (hero flow) |
| `/log` | Add and view achievements, attach to steps |
| `/profile/[id]` | Public profile: path progress, achievements, skills, endorsements |
| `/discover` | Employer search with plain-language input and explained matches |
| `/messages` | Simple conversations between employers and candidates |
| `/jobs` and `/post` | Light job board and employer post form |

## 8. Tech approach (decided when we start building)

- **Next.js (App Router) + TypeScript + Tailwind**, deployed on **Vercel**
- **AI** (path generation, skill extraction from the log, match explanations) through the AI SDK and Vercel AI Gateway
- **Database:** Supabase (Postgres with Row Level Security), provisioned through the Vercel Marketplace
- **Auth and email verification:** Supabase Auth, with Resend sending the verification emails
- **AI CV builder:** generates a CV from the profile and logged achievements, every bullet tied to a real logged item. See [PLAN.md](PLAN.md) for the full task breakdown.
- **UI language:** to be decided (Bulgarian, English, or both)

## 9. Open questions for the team

- What is the hackathon's theme, and what are the judging criteria (impact, innovation, tech, design, demo)?
- How much time do we have, and when is the deadline?
- How many people are on the team, and who knows which stack (frontend, backend, design)?
- UI in Bulgarian, English, or both?
- Should we research roadmap-style competitors more before the pitch?

## Sources

- [Eurostat: Fewer young people not in work or education in 2025](https://ec.europa.eu/eurostat/web/products-eurostat-news/w/ddn-20260528-2)
- [BTA: Bulgaria has EU's second largest share of young people neither in work or education](https://www.bta.bg/en/news/1135253-bulgaria-has-eu-s-second-largest-share-of-young-people-neither-in-work-or-educat)
- [Trading Economics: Bulgaria youth unemployment rate](https://tradingeconomics.com/bulgaria/youth-unemployment-rate)
- [Workello: Job boards in Bulgaria](https://workello.com/job-board-bulgaria)
- [Qureos: Top job posting platforms in Bulgaria](https://www.qureos.com/hiring-guide/top-job-posting-platforms-for-recruiters-in-bulgaria)
- [European Youth Portal: Traineeships in Bulgaria](https://youth.europa.eu/go-abroad/traineeships/bg/in-the-country_en)
- [Novinite: An online platform helps Bulgarian students to find internships (Headstarter)](https://www.novinite.com/articles/199511/An+Online+Platform+Helps+Bulgarian+Students+to+Find+Internships)
- [Product Hunt: HiredBySkill](https://www.producthunt.com/products/hiredbyskill/launches)
- [TechCrunch: TaTio / work simulations](https://techcrunch.com/?p=2424057)
- [Fueler: Best platforms for skills-based hiring in 2026](https://fueler.io/blog/best-platforms-for-skills-based-hiring)
- [Global Mentorship Initiative](https://globalmentorship.org/about/)
- [Idealist: Wevise](https://www.idealist.org/en/nonprofit/94db30e337414c999ea28675f4b861cd-wevise-na)
- [MIT Solve: Mentor Spaces](https://solve.mit.edu/solutions/34317)
