# Design Specification: January Cohort Launch & Freshman AI-Optimized Programming Track (Phase 1)

**Date**: 2026-12-21  
**Status**: Validated Design Spec  
**Target Project**: NIT7ER Academy (`nit7er-academy`)  
**Approach**: Approach B — Minimal Catalog Addition & Cohort Date Update

---

## 1. Executive Summary & Goals

NIT7ER Academy is opening registration across all cohorts through **January 28**, with classes commencing **January 20**, and introducing a new Freshman-level entry track under Faculty 01: **`SWE-100: AI-Optimized Programming & Coding`** (8 weeks, Beginner/Freshman level, promotional launch tuition of **₦20,000** / **$15 USD**).

This specification covers **Phase 1** (public catalog, admissions dates, and machine-readable SEO/GEO sync) with a deliberately minimal UI footprint — no new homepage promotional sections — keeping the site focused so we can proceed directly to **Phase 2** (Student Sign-In & Learning Portal).

### Success Criteria
- `SWE-100: AI-Optimized Programming & Coding` is fully integrated into Faculty 01 (`creative-tech`) with a complete 4-module syllabus, 4 two-week sprint phases, capstone deliverable, and **₦20,000** (`$15 USD`) Freshman Launch Bonus tuition display.
- All cohort registration and start-date copy across the site, APIs, JSON-LD, and `llms*.txt` consistently states: **all cohorts open for registration now through January 28; classes begin January 20**.
- All hardcoded program counts (`12`) are updated to `13` (or computed dynamically from `FACULTIES`) with zero mismatches.
- `npm run lint`, `npm run build`, and all verification scripts in `scripts/` pass cleanly.

---

## 2. Architecture & Data Model (`src/data/academyData.ts`)

### 2.1 Centralized `COHORT_SCHEDULE` Constant
Introduce a single source of truth exported from `src/data/academyData.ts` so future cohort updates require changing one object:

```ts
export const COHORT_SCHEDULE = {
  cohortLabel: '2026/2027 Cohort',
  classesStart: 'January 20',
  registrationCloses: 'January 28',
  shortBadge: 'Starts Jan 20 · Register by Jan 28',
  statusSummary:
    'All cohorts are open for registration now through January 28. Classes begin January 20.',
} as const;
```

### 2.2 Program-Level Tuition Override
Extend the `Program` interface with an optional `tuitionOverride` object:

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
```

Add `tuitionOverride?: ProgramTuition;` to `Program`. On the program detail page (`src/app/programs/[facultyId]/[programId]/page.tsx`), resolve tuition via `program.tuitionOverride ?? FACULTY_TUITION[faculty.id]`. Existing tracks inherit `FACULTY_TUITION` unchanged; `SWE-100` displays its promotional Freshman bonus cleanly without hardcoded `if (program.id === ...)` branches.

### 2.3 New Freshman Course: `SWE-100`
Insert as the **first** item in `FACULTIES[0].programs` (`id: 'creative-tech'`, Faculty 01: Creative Technology & Software Engineering):

- **`id`**: `'ai-optimized-programming'`
- **`code`**: `'SWE-100'`
- **`title`**: `'AI-Optimized Programming & Coding'`
- **`tagline`**: `'Freshman launchpad for writing, debugging, and shipping real software with modern AI coding workflows.'`
- **`duration`**: `'8 Weeks'`
- **`level`**: `'Beginner'`
- **`format`**: `'Freshman Studio Sprints & Guided AI Coding Labs'`
- **`targetAudience`**: `'Complete beginners, freshmen, and career switchers who want to learn core programming fundamentals alongside modern AI-assisted coding workflows.'`
- **`totalProjects`**: `'4 Hands-On Builds (3 Guided Sprints + 1 Deployed Freshman Capstone)'`
- **`weeklyHours`**: `'8–10 Hours / Week (Live Weekend Labs + Guided Practice)'`
- **`tuitionOverride`**:
  - `ngn`: `'₦20,000'`
  - `usd`: `'$15 USD'`
  - `originalNgn`: `'₦250,000'`
  - `badge`: `'Freshman Launch Bonus'`
  - `plan`: `'One-Time Freshman Launch Bonus (Full 8-Week Access)'`
  - `schedule`: `'Live Freshman Coding Labs (Sat & Sun) + Guided Weekly Clinics'`
  - `prerequisites`: `'Working laptop & basic computer use — zero prior coding experience required'`
- **Modules (4) & Weekly Phases (4 × 2 Weeks)**:
  1. **Module 01 / Phase 01 (Weeks 01–02)**: *Programming First Principles & AI-Native Workstations* — Variables, control flow, functions, data structures, terminal basics, Git setup, and configuring AI coding editors responsibly.
  2. **Module 02 / Phase 02 (Weeks 03–04)**: *Prompt-to-Code Engineering, Reading & Debugging AI Output* — Breaking problems into clean specs, auditing generated code line-by-line, spotting hallucinations, and systematic debugging.
  3. **Module 03 / Phase 03 (Weeks 05–06)**: *Interactive Web Utilities, APIs & Everyday Automations* — Building responsive interfaces with HTML/CSS/JavaScript/TypeScript, fetching live APIs, and automating workflows with AI copilots.
  4. **Module 04 / Phase 04 (Weeks 07–08)**: *Verification, Git Workflows, Deployment & Freshman Capstone Defense* — Writing sanity tests, clean GitHub pull requests, deploying live to the web, and defending architecture decisions.
- **Capstone Project**: *Deployed Personal AI-Assisted Web Application* — Live deployed web utility solving a real personal or community problem, backed by a clean GitHub repo, README, and live Freshman Capstone walkthrough.

### 2.4 Faculty & Metrics Adjustments in `academyData.ts`
- `ACADEMY_METRICS`: Update `Specialized Programs` value from `'12'` to `'13'`.
- Faculty 01 (`creative-tech`): Update `duration` from `'12–16 Weeks per Track'` to `'8–16 Weeks per Track'`, and update `subtitle` to include Freshman AI-Optimized Coding (`'Freshman AI-Optimized Coding, Full-Stack Web, Mobile & Applied AI'`).

---

## 3. Minimal UI & Copy Updates

No new homepage sections are added. Only existing components and pages are updated to reflect the new track and cohort dates:

1. **Program Detail Page** (`src/app/programs/[facultyId]/[programId]/page.tsx`):
   - Resolve `tuition = program.tuitionOverride ?? FACULTY_TUITION[faculty.id]`.
   - Render optional `tuition.badge` (e.g., `Freshman Launch Bonus`) and muted strikethrough `tuition.originalNgn` (`₦250,000`) when present.
   - Display `COHORT_SCHEDULE.classesStart` (`Starts Jan 20`) and `COHORT_SCHEDULE.registrationCloses` (`Register by Jan 28`) inside the admissions telemetry card.
   - Include `offers` price metadata in the page-level `Course` JSON-LD block.

2. **Home Page** (`src/app/page.tsx`):
   - Studio Cohort card footer: show `Starts Jan 20 · Reg. Closes Jan 28` alongside `2026/2027 Cohort`.
   - Bottom Admissions Intake Active banner: update pill/body copy to state all cohorts are open for registration now through **January 28**, with classes beginning **January 20**.

3. **Application Portal** (`src/app/apply/page.tsx`):
   - Update header badge (`INTAKE OPEN UNTIL JAN 28 // CLASSES START JAN 20`) and subtitle (`Apply for one of our 13 specialized program tracks...`).
   - In Step 1 program cards, render a compact gold pill showing `tuitionOverride.badge` + `tuitionOverride.ngn` (e.g., `Freshman Launch Bonus · ₦20,000`) when a track defines `tuitionOverride`.

4. **Contact & Admissions Desk & FAQ** (`src/app/contact/page.tsx`, `src/components/ui/FAQAccordion.tsx`):
   - Update existing cohort inquiry helper copy and the Admissions FAQ item to mention **registration open through January 28**, **classes starting January 20**, and the Beginner-friendly Freshman entry track (`SWE-100`).

5. **Faculty Tabs & Catalog Count Sync**:
   - `src/components/ui/FacultyTabs.tsx`:
     - Update heading `4 Faculties & 13 Specialized Programs` and CTA `VIEW FULL CATALOG (13 TRACKS)`.
     - Use a balanced responsive grid for program pills (`currentFaculty.programs.length === 4 ? 'md:grid-cols-2 xl:grid-cols-4' : currentFaculty.programs.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'`) so both 4-track faculties (Faculty 01 and Faculty 04) display evenly with no orphan row.
     - Show compact `tuitionOverride.ngn` pill on `SWE-100` card.
   - Update remaining hardcoded `12` → `13` (or dynamic `totalPrograms`) in:
     - `src/app/programs/page.tsx`
     - `src/components/layout/Footer.tsx`
     - `src/components/ui/CommandPalette.tsx`
     - `src/components/ui/FacultyOverviewGrid.tsx`
     - `src/app/not-found.tsx`
     - `src/app/sitemap.ts` (comment only; routes are already dynamically generated from `FACULTIES`)
   - Note: `MarqueeTicker.tsx` and `src/app/programs/[facultyId]/page.tsx` render dynamically from `FACULTIES` and automatically include `SWE-100`.

---

## 4. GEO/SEO, Headless APIs & Verification

1. **JSON-LD Knowledge Graph** (`src/components/seo/JsonLd.tsx`):
   - Add `COHORT_SCHEDULE` details to `CourseInstance` and the admissions FAQ answer (`All cohorts are open for registration through January 28, with classes beginning January 20`).
   - Emit `price` and `priceCurrency: 'NGN'` on each `Course` offer (e.g., `20000` for `SWE-100`).
2. **Headless Grounding APIs**:
   - `src/app/api/geo-context/route.ts`: Expose `cohortSchedule: COHORT_SCHEDULE` under `institution` and update the admissions FAQ answer. `faculties` already maps dynamically from `FACULTIES`.
   - `src/app/api/curriculum/route.ts`: Already maps dynamically from `FACULTIES`; include `cohortSchedule: COHORT_SCHEDULE` at the top level and `tuitionOverride` (when present) on each serialized program.
3. **LLM Discovery Files**:
   - `public/llms.txt`: Add `SWE-100: AI-Optimized Programming & Coding` under Faculty 01 and update Admissions section with Jan 20 start / Jan 28 registration close and the ₦20,000 Freshman Launch Bonus.
   - `scripts/generate-llms-full.mjs`: Compute total program count dynamically (`FACULTIES.reduce(...)`), include `COHORT_SCHEDULE` in the Admissions section, include `tuitionOverride` when present, and re-run `node scripts/generate-llms-full.mjs` to regenerate `public/llms-full.txt`.
4. **Verification Suite**:
   - Update `scripts/test-geo-apis.mjs` expected track count from `12` to `13` (and verify `SWE-100` & `COHORT_SCHEDULE`).
   - Run full verification before completion:
     - `node scripts/test-geo-apis.mjs`
     - `node scripts/test-schema-graph.js`
     - `node scripts/test-llms-endpoints.js`
     - `node scripts/verify-links.js`
     - `npm run lint`
     - `npm run build`

---

## 5. Out of Scope (Deferred to Phase 2)

- Student authentication, database setup, and Student Portal UI for homework, projects, and online class links (handled in its own Phase 2 spec → plan → implementation cycle immediately following Phase 1).
- New homepage promotional banners/sections or standalone `/freshman` campaign routes.
