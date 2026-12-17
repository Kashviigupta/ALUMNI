# Alumniverse

A premium, multi-institution alumni networking platform with an immersive 3D interface. Colleges launch their own branded alumni community (logo, colours, data); students, alumni, faculty and admins each get a tailored dashboard.

Built from the *Interactive College Alumni Networking Platform* concept note.

## Run it

```bash
npm install
npm run build      # builds the web app into dist/
npm start          # API + web app on http://localhost:3001
```

Development with hot reload: `npm run dev` (API on :3001, Vite on :5173). Tests: `npm test`.

Demo data is seeded on first start (3 institutions, 126 alumni). Reset it with `RESET=1 npm start`.
Data persists to `data/db.json` (git-ignored). Set `ALUMNIVERSE_SECRET` to fix the token-signing key.

### Demo accounts (password `alumni123`)

| Role | Aurora | Meridian | Northgate |
|---|---|---|---|
| Student | student@aurora.edu | student@meridian.edu | student@northgate.edu |
| Alumna | alumni@aurora.edu | alumni@meridian.edu | alumni@northgate.edu |
| Faculty | faculty@aurora.edu | faculty@meridian.edu | faculty@northgate.edu |
| Admin | admin@aurora.edu | admin@meridian.edu | admin@northgate.edu |

Demo personas can switch portals from the sidebar; the whole UI re-themes to the other institution.

## Live demo (GitHub Pages)

Every push to `main` is built and published by `.github/workflows/pages.yml`. Pages only hosts static files, so that build (`npm run build:static`) runs the same API code inside the browser on the sample data. Changes are saved in the visitor's own browser (localStorage) and are not shared between people, and demo sign-in there is not secure. For a real multi-user deployment run the Express server (`npm start`).

## What is in it

- **Landing**: interactive 3D Alumni Galaxy hero (scroll-driven camera), live institution cards, directory / career-pathway / global-network previews, 3D career journey.
- **Multi-institution**: onboarding wizard with live branded preview, per-portal theming, public portal pages, tenant-isolated data.
- **Dashboards**: student, alumni, faculty, institution admin.
- **Modules**: verified directory (cards + 3D galaxy), mentoring and office hours, *Seniors Who Were Like Me*, AI roadmap, Career Pathway Explorer (Sankey), Ask an Alum, Project Showcase (guide -> college -> published workflow, endorsements, pledges), Faculty-Industry Connect, jobs / referrals, events, chapters and circles, messaging, Wall of Impact, 3D global network, admin analytics with NAAC / NBA / NIRF CSV exports.
- **Privacy and safety**: consent flags, emails hidden by default, phone/email/abuse blocking in messages, report flow, data export and deletion, audit log, rate limits, security headers.

## Insights: blogs and live news

- **Blogs and quick takes** are written by verified alumni only. Students, faculty and admins can read, like, save and comment. Posts go through the same moderation as messages, and the author or an admin can remove one. Topics: fintech, technology, AI, cybersecurity, stock market, startups, careers.
- **Live news** is fetched on demand and cached for 15 minutes. With no key it uses Hacker News (no key needed, tech-leaning). With a free [GNews](https://gnews.io) key it covers all topics.
  - Server: set `GNEWS_API_KEY` in the environment before `npm start`. Never commit the key.
  - GitHub Pages build: each visitor can paste their own free key under Live news, "Add a free news key". It stays in that browser only. Do not bake a key into the Pages build, since anything in a static site is public.

## Profiles, resumes and college spreadsheets

- **LinkedIn link, phone and resume** can be added in Settings by every role. LinkedIn links are validated (https linkedin.com only). Phone numbers stay hidden from other members unless the person opts in. Resumes are PDF only (max 400 KB) and visible to alumni, faculty and admins of the same college, never to other students. Alumni open a student's profile and resume from Requests.
- **Spreadsheets for the college** (admin, Data exports tab): alumni, students and faculty as CSV, rebuilt from live data on every download. They include emails and phone numbers, so treat them as confidential. Cells that could run as spreadsheet formulas are neutralised.
- **Always-current files:** the server also keeps `data/exports/<college>/alumni.csv`, `students.csv` and `faculty.csv` on disk, rewritten within seconds of any change (only when content changed).
- **Auto-refreshing link:** admins can create a private key and get a URL per sheet that Excel (Data, Get Data, From Web) or Google Sheets (`IMPORTDATA`) can refresh on a schedule. Rotate the key to cut off old links. Not available in the GitHub Pages demo, which has no server.

## How the "AI" works (honestly)

This build ships **no LLM and no ML model**. The assistant, matching and roadmap are transparent, dependency-free logic that follows the concept note's cold-start path:

- **Assistant**: TF-IDF-style retrieval over Ask an Alum answers. It cites the alumni posts it used and declines when nothing relevant exists (never guesses).
- **Matching / Seniors Like Me**: rule-based scoring on branch, background tags, career path, skills, availability, rating and a fairness boost for less-loaded alumni.
- **Roadmap**: a per-path blueprint where each step links to the alumni whose career events include that milestone; re-plans when steps are behind.
- **Drafted first message**: a template filled from both profiles.

`server/ai.js` is the single seam to swap in embeddings, a ranker or an LLM gateway later.

## Layout

```
server/   Express API (routes.js), seed data, auth (scrypt + signed tokens), AI logic, tests
web/      Vite app: router + shell (main.js), pages/, three/ (galaxy, globe, journey), styles.css
```

## Known limits

Single-process JSON store (swap for PostgreSQL per the concept note), polling instead of WebSockets for chat, no real email/WhatsApp/payments/video integrations (links and pledges are recorded only), no SSO/MFA.
