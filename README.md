# ClassPal learn app - full system

## Run
```bash
npm install
npm run dev      # API :3001 + web (Vite URL)
npm start        # production: builds, then serves everything on :3001
```
First start creates the administrator and prints it: `admin@quizsnap.local` / `ChangeMe123!` (override with `ADMIN_EMAIL`, `ADMIN_PASSWORD` before first run). **Change it in Staff -> Account.**

## Features
**Staff:** quizzes with 4 question types (single choice, multiple correct, true/false, short answer), time limit, open/close schedule, optional webcam, violation limit; student enrolment (with optional email); learning materials per class or for all; lessons, scheduled online classes, assignments and grading, announcements, student messages, registration approvals and progress reports; results table, CSV export, and proctoring review (event log + webcam photos); password change; admin can add lecturers.

**Student:** registration requests (staff approval required), index + 4-digit login; weekly materials and lessons with completion tracking; scheduled online classes; assignments with written or file submissions and grades/feedback; announcements and staff messaging; learning progress; Upcoming panel and Calendar from scheduled quizzes; Scores/Results; code reset by emailed link; proctored quiz (full screen, tab-switch / copy-paste detection, auto-submit after N violations, webcam photos every 45s, server-enforced timer, one attempt).

## E-learning
Staff use **Staff -> Learning** to publish video-linked lessons, schedule Zoom/Meet/Teams sessions, create assignments, review and grade submissions, post announcements, reply to student messages, and approve or reject registration requests. Students use **Learning** to mark lessons complete, join scheduled sessions, submit written answers or supported files (up to 10 MB), read announcements, message staff, and view their progress. Learning content can be limited to a class name; leave it blank to share with all students. A registration request does not create an active account until staff approve it; students can sign in afterward using the index number and 4-digit code they chose when registering.

## Profile, groups and courses
Staff create **class groups** (Staff -> Groups) with institution, faculty, department, academic year, level, qualification, semester and a course list, then assign students to one or more groups (Staff -> Students, which also holds each student's phone). Students see this read-only in Profile, plus their groups and courses. Students can change only their display name and upload a profile photo (JPG/PNG/WebP, max 4 MB, file type verified on the server). Exams require a profile photo unless the quiz is marked **Testing mode**. Lecturers see the profile photo beside webcam snapshots when reviewing an attempt.

## My quizzes, review and PDF
Students get a **My quizzes** tab: active quizzes (with Start) and completed quizzes with percentage, "x of y correct", a PDF result slip and a Review page. Marks and the PDF slip are kept forever. Question-by-question review (and its section in the PDF) is available for 21 days after submission, and, if the quiz has a closing time, only after it closes, so correct answers aren't passed to classmates still sitting it. Staff can switch review off per quiz when creating it. Quizzes submitted before this version have no saved answers, so they show marks only.

## Course materials (weekly)
Staff add materials under Staff -> Materials: pick the **week**, the **course**, and the type: an uploaded **file** (PDF, Word, PowerPoint, Excel, TXT, PNG, JPG; up to 15 MB; content is checked against the file type), a **link**, or a written **note**. Optionally limit to one class group. Students open **Materials** to see week cards ("Week 1 - Click to view"), then each week's items grouped by course. Files are only served to logged-in students in the right group. Materials added before this version have no week and appear under "General".

## Configuration (environment variables)
| Variable | Purpose |
|---|---|
| `SESSION_SECRET` | **Required when `NODE_ENV=production`.** Signs login tokens. Use a long random value. |
| `SMTP_URL`, `SMTP_FROM` | e.g. `smtps://user:pass@smtp.example.com`. Without it, reset links are printed in the server console. |
| `BASE_URL` | Public site address used in reset emails, e.g. `https://quiz.myschool.edu.gh` |
| `TLS_KEY`, `TLS_CERT` | Paths to certificate files to serve HTTPS directly. Otherwise put it behind a reverse proxy (Caddy/nginx) and set `TRUST_PROXY=1`. |
| `DB_FILE`, `SNAP_DIR`, `PHOTO_DIR`, `MATERIAL_DIR`, `SUBMISSION_DIR` | SQLite file, webcam snapshots, student photos, uploaded course files and assignment submissions. Back up the database and all storage directories. |
| `PORT` | default 3001 |

## Honest limits
- Browser proctoring is a deterrent plus evidence, not a guarantee (a second device defeats it). Treat flags as something for a lecturer to review.
- Webcam photos are personal data. Tell students and follow your institution's data-protection rules.
- Storage is SQLite (one file, built into Node 22.5+). Fine for one school server; for several servers move to Postgres/Supabase.
