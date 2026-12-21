# Design Specification: January Cohort Launch, Auto-Expiring Registration & One-Off Freshman AI-Coding Trial Track (Phase 1)

**Date**: 2026-12-21  
**Status**: Validated Design Spec (Rev 2 — Auto-Expiry & Trial Course Sunset)  
**Target Project**: NIT7ER Academy (`nit7er-academy`)  
**Approach**: Approach B — Minimal Catalog Addition & Time-Aware Cohort Lifecycle

---

## 1. Executive Summary & Goals

NIT7ER Academy is opening registration across all cohorts through **January 28, 2027** (23:59:59 WAT / `UTC+1`), with classes beginning **January 20, 2027**. Alongside the 12 core programs, the Academy is running a **one-off Freshman trial course** under Faculty 01: **`SWE-100: AI-Optimized Programming & Coding`** (8 weeks, Beginner/Freshman level, promotional tuition **₦20,000** / **$15 USD**).

Crucially, the site must **never misguide visitors once registration closes**:
1. **Automatic Registration-Window Expiry**: The moment **January 28, 2027 23:59:59 WAT** passes, all cohort registration banners, `/apply`, `/programs`, APIs, and JSON-LD automatically switch from **"Registration Open"** to **"Registration Closed — Next Cohort Waitlist"** with zero manual code edits or redeployment required.
2. **One-Off Freshman Trial Sunset ("Poof")**: Because `SWE-100` is a one-off trial run, once registration closes after January 28, it **automatically disappears from every public catalog, marquee, search palette, faculty page, `/apply` form, and API**. Visiting its direct URL after expiry renders a clean **"Trial Cohort Closed — Registered & Vetted Ongoing Students Only"** notice (preserving its internal record in `academyData.ts` so vetted ongoing `SWE-100` students keep full access inside the **Phase 2 Student Portal**).

### Success Criteria
- Before/on **Jan 28, 2027 (23:59:59 WAT)**:
  - All 13 tracks (12 core + `SWE-100`) are publicly listed and selectable on `/apply`.
  - Site-wide cohort copy states: **All cohorts open for registration now through January 28 · Classes begin January 20**.
  - `SWE-100` displays its **₦20,000** (`$15 USD`) **Freshman Trial Launch Bonus** pricing (strikethrough standard ₦250,000), 8-week syllabus, and Freshman Trial badge.
- After **Jan 28, 2027 (23:59:59 WAT)**:
  - Site-wide status automatically flips to **January Cohort Registration Closed · Ongoing Cohort in Session · Join Next Cohort Waitlist** (with `/apply` clearly marked as Waitlist for the next intake, and `/api/apply` tagging submissions with `intakeType: 'waitlist'`).
  - `SWE-100` automatically disappears from `FacultyTabs`, `MarqueeTicker`, `CommandPalette`, `FacultyOverviewGrid`, `/programs`, `/programs/creative-tech`, `/apply`, `/api/curriculum`, `/api/geo-context`, and `JsonLd`. Public track counts dynamically revert from **13 → 12**.
  - Direct visits to `/programs/creative-tech/ai-optimized-programming` show a **"Freshman Trial Cohort Closed — Registered & Vetted Students Only"** screen instead of an open signup offer; `/api/apply` rejects any direct POST for `SWE-100` after the deadline with HTTP `410`.
- Automated unit tests prove both **open** (`<= Jan 28`) and **expired** (`> Jan 28`) states deterministically; `npm run lint`, `npm run build`, and all verification scripts pass cleanly.

---

## 2. Architecture & Data Flow

### 2.1 Centralized Schedule & Program Metadata (`src/data/academyData.ts`)
Add a single source of truth for cohort timing and trial metadata:

```ts
export const COHORT_SCHEDULE = {
  cohortLabel: '2026/2027 Cohort',
  classesStart: 'January 20',
  classesStartIso: '2027-01-20T00:00:00+01:00',
  registrationCloses: 'January 28',
  registrationDeadlineIso: '2027-01-28T23:59:59+01:00',
  openBadge: 'INTAKE OPEN UNTIL JAN 28 // CLASSES START JAN 20',
  openSummary:
    'All cohorts are open for registration now through January 28. Classes begin January 20.',
  closedBadge: 'JAN 20 COHORT REGISTRATION CLOSED // WAITLIST OPEN',
  closedSummary:
    'Registration for the January 20 cohort closed on January 28. Ongoing classes are in session — join the waitlist for the next intake.',
} as const;
```

Extend `Program` with optional tuition override & trial-expiry fields:

```ts
export interface ProgramTuition {
  ngn: string;
  usd: string;
  originalNgn?: string;
  badge?: string;
  plan: string;
  schedule: string;
  prerequisites: string;
}

export interface Program {
  // ...existing fields
  tuitionOverride?: ProgramTuition;
  trialOnly?: boolean;
  /** ISO-8601 timestamp with timezone after which this course is hidden from public catalogs */
  publicUntil?: string;
}
```

### 2.2 Pure Time-Aware Logic (`src/lib/cohort.ts`)
Create a pure, side-effect-free module that accepts an injectable `now: Date = new Date()` (making it 100% deterministic in tests and safe to import in both server and client modules):

- `getRegistrationDeadlineIso(): string` — returns `process.env.NEXT_PUBLIC_COHORT_DEADLINE_ISO || COHORT_SCHEDULE.registrationDeadlineIso` (allows instant deadline override/testing via Vercel env var without code changes).
- `isRegistrationOpen(now = new Date()): boolean` — returns `now.getTime() <= Date.parse(getRegistrationDeadlineIso())`.
- `isProgramPubliclyVisible(program: Program, now = new Date()): boolean` — if `!program.trialOnly && !program.publicUntil`, returns `true`; otherwise compares `now.getTime() <= Date.parse(program.publicUntil ?? getRegistrationDeadlineIso())`.
- `getPublicFaculties(now = new Date()): Faculty[]` — returns `FACULTIES` with each faculty's `programs` filtered through `isProgramPubliclyVisible(p, now)`. (Internal `FACULTIES` remains untouched so Phase 2 Student Portal can always resolve `SWE-100` for enrolled, vetted students.)
- `getPublicProgramCount(now = new Date()): number` — sums `programs.length` across `getPublicFaculties(now)` (`13` while open, `12` after Jan 28).
- `getCohortSnapshot(now = new Date())` — returns `{ registrationOpen, publicFaculties, totalPublicPrograms, schedule: COHORT_SCHEDULE, deadlineIso }`.

### 2.3 Next.js 16 `cacheComponents`-Safe Live Evaluation (`src/lib/cohortServer.ts`)
Because `next.config.ts` enables `cacheComponents: true` & `partialPrefetching: true`, calling `new Date()` in an uncached Server Component would break static shell prerendering.

Create a cached server helper using Next.js 16's `'use cache'` directive and `cacheLife`:

```ts
import { cacheLife } from 'next/cache';
import { getCohortSnapshot } from '@/lib/cohort';

export async function getLiveCohortSnapshot() {
  'use cache';
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  return getCohortSnapshot(new Date());
}
```

**Why this works cleanly on Vercel:**
- Next.js prerenders a fast static HTML shell during `next build` AND automatically revalidates the cached snapshot on the server every **5 minutes** (`revalidate: 300`).
- Within 5 minutes after `2027-01-28T23:59:59+01:00` (Lagos WAT), all Server Components, route pages, and JSON-LD flip automatically with **zero manual redeployment**.
- Client components (`FacultyTabs`, `MarqueeTicker`, `CommandPalette`, `ApplyPage`, `FacultyHubView`) receive the server-evaluated snapshot (or `initialRegistrationOpen`) as props so SSR and initial hydration match with zero flicker, plus a lightweight `useEffect` check against `Date.now()` in `useCohortStatus(initialOpen)` so even a tab left open across midnight flips seamlessly.
- API routes (`/api/apply`, `/api/curriculum`, `/api/geo-context`) are dynamic server handlers that evaluate `new Date()` directly on each request (with short `s-maxage=300` cache headers on read endpoints so they flip right after deadline too).

---

## 3. New Freshman Trial Course: `SWE-100`

Inserted as the **first** item in `FACULTIES[0].programs` (`id: 'creative-tech'`, Faculty 01: Creative Technology & Software Engineering):

- **`id`**: `'ai-optimized-programming'`
- **`code`**: `'SWE-100'`
- **`title`**: `'AI-Optimized Programming & Coding'`
- **`tagline`**: `'One-off Freshman trial run for writing, debugging, and shipping real software with modern AI coding workflows.'`
- **`duration`**: `'8 Weeks'`
- **`level`**: `'Beginner'`
- **`format`**: `'Freshman Studio Sprints & Guided AI Coding Labs'`
- **`trialOnly`**: `true`
- **`publicUntil`**: `COHORT_SCHEDULE.registrationDeadlineIso` (`'2027-01-28T23:59:59+01:00'`)
- **`targetAudience`**: `'Complete beginners, freshmen, and career switchers joining this one-off 8-week trial cohort to build core coding fundamentals with AI-assisted workflows.'`
- **`totalProjects`**: `'4 Hands-On Builds (3 Guided Sprints + 1 Deployed Freshman Capstone)'`
- **`weeklyHours`**: `'8–10 Hours / Week (Live Weekend Labs + Guided Practice)'`
- **`tuitionOverride`**:
  - `ngn`: `'₦20,000'`
  - `usd`: `'$15 USD'`
  - `originalNgn`: `'₦250,000'`
  - `badge`: `'One-Off Freshman Trial Bonus'`
  - `plan`: `'One-Time Freshman Trial Launch Tuition (Full 8-Week Access)'`
  - `schedule`: `'Live Freshman Coding Labs (Sat & Sun) + Guided Weekly Clinics'`
  - `prerequisites`: `'Working laptop & basic computer use — zero prior coding experience required'`
- **Modules (4) & Weekly Phases (4 × 2 Weeks)**:
  1. **Module 01 / Phase 01 (Weeks 01–02)**: *Programming First Principles & AI-Native Workstations* — Variables, control flow, functions, data structures, terminal basics, Git setup, and configuring AI coding editors responsibly.
  2. **Module 02 / Phase 02 (Weeks 03–04)**: *Prompt-to-Code Engineering, Reading & Debugging AI Output* — Breaking problems into clear specs, auditing generated code line-by-line, spotting hallucinations, and systematic debugging.
  3. **Module 03 / Phase 03 (Weeks 05–06)**: *Interactive Web Utilities, APIs & Everyday Automations* — Building responsive interfaces with HTML/CSS/JavaScript/TypeScript, calling live APIs, and automating workflows with AI copilots.
  4. **Module 04 / Phase 04 (Weeks 07–08)**: *Verification, Git Workflows, Deployment & Freshman Capstone Defense* — Writing sanity checks, clean GitHub commits, live web deployment, and Freshman Capstone walkthrough.
- **Capstone Project**: *Deployed Personal AI-Assisted Web Application* — Live deployed web utility solving a real personal or community problem, backed by a clean GitHub repo, README, and live Freshman Capstone walkthrough.

Faculty 01 (`creative-tech`) duration updates to `'8–16 Weeks per Track'` and `subtitle` updates to `'Freshman AI-Optimized Coding, Full-Stack Web, Mobile & Applied AI'`.

---

## 4. Minimal UI, Route & API Updates

No new homepage promotional sections are added. Only existing surfaces become time-aware:

1. **Root Layout (`src/app/layout.tsx`)**:
   - Awaits `getLiveCohortSnapshot()` and passes `faculties={snapshot.publicFaculties}` and `registrationOpen={snapshot.registrationOpen}` to `MarqueeTicker`, `Navbar`, `Footer`, `CommandPalette`, and `JsonLd`.
2. **Home Page (`src/app/page.tsx`) & Shared Components**:
   - `page.tsx`: Awaits `getLiveCohortSnapshot()`.
     - Right-column Studio Cohort card shows `Starts Jan 20 · Reg. Closes Jan 28` when open, or `Cohort In Session · Waitlist Open` when closed.
     - Bottom Admissions Banner switches cleanly between **ADMISSIONS INTAKE OPEN (Ends Jan 28 · Classes Start Jan 20)** and **JAN 20 COHORT CLOSED — JOIN NEXT COHORT WAITLIST**.
   - `StatCounter.tsx`: Accepts optional `programCount` prop so `Specialized Programs` dynamically shows `13` while `SWE-100` is active and `12` once it poofs.
   - `FacultyTabs.tsx`: Receives `faculties` prop (defaults to `getPublicFaculties()`), dynamically renders `4 Faculties & {totalPrograms} Specialized Programs`, adapts grid columns cleanly for 2, 3, or 4 tracks (`md:grid-cols-2 xl:grid-cols-4` when 4 tracks), and displays a compact `₦20,000 Trial Bonus` badge on `SWE-100` while visible.
   - `FacultyOverviewGrid.tsx`: Uses `getPublicFaculties()` / dynamic count.
   - `MarqueeTicker.tsx` & `CommandPalette.tsx` & `Footer.tsx` & `Navbar.tsx`: Consume `faculties` / `totalPublicPrograms` so `SWE-100` and the `13 → 12` count flip automatically everywhere.
3. **Programs Catalog & Faculty Hub (`src/app/programs/page.tsx`, `src/app/programs/[facultyId]/page.tsx`, `src/components/ui/FacultyHubView.tsx`)**:
   - Read from `getLiveCohortSnapshot()` so `SWE-100` is listed while open and disappears after Jan 28 (with dynamic `totalPublicPrograms` count).
4. **Program Detail Page (`src/app/programs/[facultyId]/[programId]/page.tsx`)**:
   - `generateStaticParams()` continues generating routes for all `FACULTIES` programs (including `SWE-100`).
   - Renders `await getLiveCohortSnapshot()`.
   - **If `program.trialOnly` and `!isProgramPubliclyVisible(program)` (after Jan 28)**: Renders a dedicated **"Freshman Trial Cohort Closed — Enrolled Students Only"** gate explaining that registration for this one-off trial run ended on January 28 and access is restricted to registered, vetted ongoing students (with a link to the upcoming Student Portal / Admissions Verification Desk and a button back to the 12 core programs). Does **not** render the ₦20,000 signup CTA.
   - **Otherwise**: Resolves `tuition = program.tuitionOverride ?? FACULTY_TUITION[faculty.id]`. Displays optional `tuition.badge` and strikethrough `tuition.originalNgn` when present, and displays time-aware cohort telemetry (**Starts Jan 20 · Register by Jan 28** when open; **Registration Closed · Join Next Waitlist** when closed, with CTA text adapting from `Apply for {code} Cohort` to `Join {code} Waitlist`).
5. **Application Portal & API (`src/app/apply/page.tsx`, `src/app/api/apply/route.ts`)**:
   - Split `src/app/apply/page.tsx` into a Server Component wrapper (fetching `getLiveCohortSnapshot()`) passing `publicFaculties` and `registrationOpen` into `src/components/apply/ApplicationPortalClient.tsx`.
   - When open: displays `INTAKE OPEN UNTIL JAN 28 // CLASSES START JAN 20`, all 13 tracks (with a `₦20,000 Trial Bonus` pill on `SWE-100`).
   - When closed: displays `JAN 20 COHORT REGISTRATION CLOSED // WAITLIST OPEN`, lists only the 12 core tracks (`SWE-100` is gone), shows an info notice if someone followed an old `?program=ai-optimized-programming` link explaining the trial run has closed, and labels submissions as **Next Cohort Waitlist**.
   - `src/app/api/apply/route.ts`: Checks `isRegistrationOpen(new Date())`. Rejects any submission targeting `SWE-100` / `ai-optimized-programming` after deadline with HTTP `410 Gone` (`"The one-off SWE-100 Freshman Trial Run registration closed on January 28 and is now restricted to enrolled students."`). For core tracks after deadline, accepts the submission and marks `intakeType: 'waitlist'` in the response and log.
6. **Contact, FAQ & Not-Found (`src/app/contact/page.tsx`, `src/components/ui/FAQAccordion.tsx`, `src/app/not-found.tsx`)**:
   - Time-aware cohort schedule text on Contact & FAQ (`Registration open now through January 28 · Classes begin January 20`, flipping automatically to closed/waitlist notice after Jan 28).
   - `not-found.tsx` shows dynamic public program count.

---

## 5. SEO, Headless APIs & Verification

1. **JSON-LD (`src/components/seo/JsonLd.tsx`)**:
   - Accepts `faculties` and `registrationOpen` from `RootLayout` so after Jan 28, `SWE-100` is omitted from public `Course` JSON-LD and `Offer.availability` switches from `https://schema.org/InStock` to `https://schema.org/PreOrder` (Waitlist), with accurate `price` (`20000` NGN for `SWE-100`) and updated Admissions FAQ text.
2. **Headless APIs (`src/app/api/geo-context/route.ts`, `src/app/api/curriculum/route.ts`)**:
   - Evaluate `getCohortSnapshot(new Date())` dynamically on each request with `Cache-Control: public, s-maxage=300, stale-while-revalidate=600` (instead of 24h) so AI crawlers see expiry within 5 minutes of Jan 28 passing.
   - Include `cohortSchedule` + `registrationOpen` fields and filter `faculties` through `getPublicFaculties(new Date())`.
3. **LLM Discovery Files (`public/llms.txt`, `scripts/generate-llms-full.mjs`, `public/llms-full.txt`)**:
   - Document `SWE-100` explicitly as a **One-Off Freshman Trial Run (Open until January 28 · ₦20,000; closed & enrolled-students-only thereafter)** and state the Jan 20 start / Jan 28 registration close window.
   - Update `generate-llms-full.mjs` to compute program count dynamically and print trial-run & cohort schedule notes, then regenerate `public/llms-full.txt`.
4. **Automated Verification Suite**:
   - Add `scripts/test-cohort-lifecycle.mjs` testing `src/lib/cohort.ts` across 3 explicit timestamps:
     1. Pre-launch (`2026-12-21T08:00:00+01:00`): `registrationOpen === true`, `totalPublicPrograms === 13`, `SWE-100` visible.
     2. In-window after classes start (`2027-01-25T12:00:00+01:00`): `registrationOpen === true`, `totalPublicPrograms === 13`, `SWE-100` visible.
     3. Post-deadline (`2027-01-29T00:00:01+01:00`): `registrationOpen === false`, `totalPublicPrograms === 12`, `SWE-100` poofed from `getPublicFaculties()` while remaining in internal `FACULTIES` for enrolled students.
   - Update `scripts/test-geo-apis.mjs` to assert 12 core tracks + 1 trial track (`13` total in `FACULTIES`, `13` public before deadline, `12` public after deadline).
   - Run full verification:
     - `node scripts/test-cohort-lifecycle.mjs`
     - `node scripts/test-geo-apis.mjs`
     - `node scripts/test-schema-graph.js`
     - `node scripts/test-llms-endpoints.js`
     - `node scripts/verify-links.js`
     - `npm run lint`
     - `npm run build`

---

## 6. Out of Scope (Deferred to Phase 2)

- Student authentication, database persistence, and the authenticated **Student Portal** (`/portal`) where registered, vetted ongoing students (including ongoing `SWE-100` students after the course poofs publicly!) sign in to access homework, projects, and online class links.
- Admin/instructor dashboard for posting homework, projects, and class links.
