# ALUMNI ONE

One network for the students, faculty and alumni of a college. Each college gets its own name, logo, colours and private data, and can choose to connect with other colleges.

What is built, checked against the product blueprint: [docs/BLUEPRINT.md](docs/BLUEPRINT.md)

## Try it on your computer

```bash
npm install
npm run build
npm start          # http://localhost:3001
```

`npm run dev` reloads as you edit. `npm test` runs the tests. Sample data (3 colleges, made-up people) is added on first start. `RESET=1 npm start` starts over.

Sample accounts, password `alumni123`: `student@`, `alumni@`, `faculty@` or `admin@`, followed by `aurora.edu`, `meridian.edu` or `northgate.edu`.

## Publish it for real

The site needs a server and a PostgreSQL database. **GitHub Pages cannot run either**, so the Pages address is only a demo: each visitor sees sample data saved in their own browser.

**Render (simplest).** Open [this link](https://render.com/deploy?repo=https://github.com/Kashviigupta/ALUMNI), sign in, and approve. `render.yaml` creates the server and the database. Both are paid plans.

**Any other host.** Use the `Dockerfile`, and set the values in [.env.example](.env.example).

Then:

1. Copy `ONBOARD_CODE` from the host's environment settings.
2. Open the site, choose "Set up a college", and enter the code. This makes the first Alumni Cell account.
3. Set `APP_URL` to the public address, and `SMTP_URL` and `MAIL_FROM` from an email provider. Without these, people can still join and an admin approves them, but no confirmation or password emails are sent.
4. Add your members in Admin > Members > Import, from a CSV.
5. Have a lawyer review the Privacy and Terms pages.

With `NODE_ENV=production` the site starts empty and the sample accounts do not exist. Set `DEMO=1` only for a public demo.

**Keep one server running.** The app holds data in memory and saves every change to PostgreSQL. A second copy waits until the first stops, so updates are safe, but two cannot share the load. One server is fine for a pilot of several thousand members.

**Backups.** Turn on daily backups in your database host. To make one yourself:

```bash
pg_dump "$DATABASE_URL" > backup.sql
```

## GitHub Pages demo

Every push to `main` is tested and published by `.github/workflows/pages.yml`, using `npm run build:static`. It runs the same API code inside the browser. Do not enter real personal details there.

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

## How the suggestions work

There is no language model in this project. Search, matching, the roadmap and the assistant use rules and word matching, and always show why something was suggested. The assistant quotes posts from the college's own alumni and says so when it has no answer. `server/ai.js` is the place to connect a model later.

## Layout

```
server/   API, database, sign-in, email, matching, tests
web/      the site: main.js (navigation), pages/, three/ (3D), styles.css
```

## Not included

Payments, SMS codes, single sign-on, app store apps, video hosting. Chat checks for new messages every few seconds.
