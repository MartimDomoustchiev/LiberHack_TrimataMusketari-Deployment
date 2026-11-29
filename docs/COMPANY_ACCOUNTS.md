# Company accounts (no employer account type)

Everybody signs up the same way, as an ordinary person. A person who has a company adds it later; there is no separate
"employer" account and no admin approval.

## The rule
"Has a company" means `profiles.company_name` is not empty. The role of a person is not changed (the role lock in the
database stays). `hasCompany(profile)` in `src/lib/types.ts` is the check on the website and in the phone app;
`employer_ok(uid)` is the same check in the database.

## What a person with a company gets
- **My company** (`/company`, in Работа): the company's listings, with post, edit, close, reopen and delete.
- **Company settings** (`/company/settings`): the company name, what the company does (about, up to 1000 characters) and its
  website (a plain http(s) link). An empty name removes the company, with its about and website. Settings only links there.
- The listing page shows the company's about and website (`company_card`).

## Candidates write instead of applying
"Write to the company" on a listing sends a message about that listing (`sendMessage`). Messages are only about jobs:
the first message goes to the owner of a live listing and names that listing; either side may answer a conversation that
already exists. There are no new applications (`applications_insert` is gone).

## Database (migrations 73 and 74)
- `20261129000073_company_accounts.sql`: sign-up always creates a person (`handle_new_user` ignores the role in the sign-up
  data), `employer_ok` means "has a company", `messages_insert` for listings, no `applications_insert`.
- `20261129000074_company_about.sql`: `profiles.company_about`, `profiles.company_website`, `company_card(uid)`.
- `scripts/delete-employers.mjs` removes the old employer accounts and their listings (dry run unless `--apply`).

## Phone app
Company in Settings leads to Company settings; "My company" (list, new and edit listing) and Messages are in the app; the
bridge has `changeCompany`, `saveListing`, `setListingStatus` and `deleteListing`.

## Menu
Sections are Начало, Моят път, Работа and CV. The profile has no tab: the avatar at the top right opens Settings (public
profile, language, theme, sign out). Admins get an Admin icon next to the avatar.

## Deploying
Production deploys only from `main`. On the Hobby plan a deployment whose head commit is not the owner's is blocked, so
changes go in a branch and a pull request that is merged with "Create a merge commit" (see `execution.md`).
