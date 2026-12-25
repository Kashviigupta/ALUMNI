# Blueprint coverage

Every section of the ALUMNI ONE blueprint, and where it lives in the site.
**Yes** means built and working. **Partly** means a piece is missing, and the note says which.

## Core (section 4)

| Blueprint | Status | Where |
|---|---|---|
| 4.1 Public pages: home, about, how it works, benefits for each group, institutions, features, contact, sign in | Yes | Links in the header and footer |
| 4.1 Responsive, accessible, search friendly | Partly | Works on phone, tablet and desktop. Only the home page can be indexed by search engines, because inner pages use `#/` addresses |
| 4.2 Registration for each role, college onboarding, password reset, roles, more than one role per person | Yes | Join, Admin > Members |
| 4.2 Email and mobile verification | Partly | Email links work once SMTP is set. SMS codes need a paid provider and are not built |
| 4.3 Verification by email or record, manual approval, history, badges | Yes | Admin > Verification |
| 4.4 Student, faculty and alumni profiles with "I can offer / I am looking for" | Yes | My profile |
| 4.5 Directory search and filters | Yes | Network > Find people |
| 4.6 College administration: import, approve, announce, roles, reports | Yes | Admin |
| 4.7 Database, storage, backups, logs, tests, deployment | Yes | PostgreSQL, daily backups by the host, `npm test`, Dockerfile, render.yaml |

## Pilot features (section 5) and measurement (section 13)

| Blueprint | Status | Where |
|---|---|---|
| Introduction and mentoring requests with consent | Yes | Network > Requests |
| Announcements for a chosen audience | Yes | Admin > Announcements |
| Pilot numbers: cohort, activity for each group, acceptance rate, feedback | Yes | Admin > Usage |

## Extensions (section 6)

| Blueprint | Status | Where |
|---|---|---|
| 6.1 Jobs, internships, referrals, consulting, live projects, application tracking | Yes | Discover > Jobs and projects |
| 6.1 Employer profiles | Partly | A company can list itself in the Business Exchange. There is no separate employer account |
| 6.2 Mentor matching, availability, scheduling, reverse mentoring, feedback, history | Yes | Network > Mentoring |
| 6.3 Events, registration, calendar file, reminders | Yes | Insights > Events |
| 6.4 Business profiles, services, requirements, enquiries | Yes | Discover > Business |
| 6.5 Courses, lessons, progress, certificates, knowledge bank | Yes | Insights > Courses, Knowledge bank. Videos are links, not uploads |
| 6.6 Career roadmap, skill gaps, interview and resume help, executive roles | Yes | Discover |
| 6.7 Badges, endorsements, reviews, contribution history, reporting | Yes | Member pages. There is no single score for a person, as the blueprint advises |

## Advanced (section 7)

| Blueprint | Status | Where |
|---|---|---|
| 7.1 Startups, founders, pitches, introductions | Yes | Discovery only. No investments are handled |
| 7.2 Membership card, offers, redemption codes | Yes | Privilege Club. The college approves every offer |
| Extra: Alumni Passport | Yes | Profile menu > Alumni Passport. Verified identity with a QR code, earned stamps, journey, private by default. Hosts check people in from Insights > Events |
| 7.3 Problem statements, research, challenges, proposals | Yes | Innovation Exchange |
| 7.4 City communities, relocation advice, local contacts | Yes | Global Concierge |
| 7.5 Quotes, milestones, reviews, disputes | Yes | Requirements |
| 7.5 Payments | No | Needs a payment company account and a business decision |

## Long term (section 8)

| Blueprint | Status | Where |
|---|---|---|
| 8.1 Cross-college network | Yes | Each college chooses to join in Admin |
| 8.2 Relationship graph | Yes | Network map, "how you are connected" on member pages |
| 8.3 Assistant | Yes | Answers from the college's own posts and cites them. It is a search tool, not a language model |
| 8.4 One app for everything | Partly | Installs from the browser on phones. No app store version and no payments |
| 8.5 Career, skills, engagement and benchmark analytics | Yes | Admin > Analytics. College comparison needs at least three colleges |
| 8.6 API keys, webhooks, access controls | Yes | Admin > Developers. Ready-made ERP or LMS connectors are not included |

## AI (section 9)

| Blueprint | Status | Where |
|---|---|---|
| 9.1 Search in plain words, with reasons | Yes | Find people. Uses rules and word matching, not embeddings |
| 9.2 Mentor matching with reasons | Yes | Mentoring |
| 9.3 Job matching with reasons | Yes | Jobs |
| 9.4 Skill suggestions, spam checks, knowledge search | Yes | Profile, posts, assistant |
| 9.4 Summaries, webinar transcription | No | Needs a paid AI service |
| 9.5 Dismiss suggestions, no invented data, same permissions as the site | Yes | Everywhere suggestions appear |

## Privacy and security (section 12)

| Blueprint | Status | Where |
|---|---|---|
| Consent, private fields, blocking, reporting, download and delete my data | Yes | Settings |
| Hashed passwords, two-step sign-in, sign-in limits, audit log | Yes | Settings, Admin > Audit |
| Administrators cannot read private messages | Yes | |
| Administrators should not see contact details by default (4.6) | Differs | The college spreadsheets include email and phone, because the college asked for them. Each download is written to the audit log |

## Read before launch

Section 15 of the blueprint advises against launching everything at once. A pilot with one college, looking at Admin > Usage after a few weeks, is the lower-risk start. The privacy policy and terms are drafts and need a lawyer's review.
