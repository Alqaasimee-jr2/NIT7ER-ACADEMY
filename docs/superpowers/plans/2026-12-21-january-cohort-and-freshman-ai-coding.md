# January Cohort Launch, Auto-Expiring Registration & SWE-100 Freshman Trial Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the one-off Freshman trial course `SWE-100: AI-Optimized Programming & Coding` (8 weeks, Beginner, ₦20,000 / $15 USD launch bonus) under Faculty 01 and implement an automatic time-aware registration lifecycle across NIT7ER Academy so all cohorts announce **registration open through January 28, 2027 (classes start January 20, 2027)** and automatically flip to **Registration Closed / Waitlist** — with `SWE-100` disappearing ("poofing") from public catalogs while remaining accessible internally for vetted ongoing students — immediately after `2027-01-28T23:59:59+01:00`.

**Architecture:** Store `COHORT_SCHEDULE`, program-level `tuitionOverride`/`trialOnly`/`publicUntil` metadata, and pure deterministic lifecycle helpers (`isRegistrationOpen`, `isProgramPubliclyVisible`, `getPublicFaculties`, `getPublicProgramCount`, `getCohortSnapshot`) in `src/data/academyData.ts` (zero runtime imports so Node v24 test/build scripts import them directly). Wrap server-side live clock reads in a Next.js 16 `'use cache'` helper (`src/lib/cohortServer.ts`) with a 5-minute `cacheLife`, pass the snapshot from Server Components into Client Components (eliminating SSR/hydration mismatches), enforce the deadline server-side in `/api/apply`, and sync all SEO/GEO/LLM discovery endpoints.

**Tech Stack:** Next.js 16.4.1 (App Router, `cacheComponents: true`, `'use cache'`, `cacheLife`), React 19.3, TypeScript 5, Tailwind CSS v4, Node v24 native ESM `.mjs` verification scripts.

---

## File Structure & Responsibilities

- **Modify `src/data/academyData.ts`**: Add `ProgramTuition`, optional `tuitionOverride`/`trialOnly`/`publicUntil` on `Program`, `COHORT_SCHEDULE`, `SWE-100` Freshman Trial track as first entry in Faculty 01, Faculty 01 metadata updates, and pure time-aware lifecycle helpers (`getRegistrationDeadlineIso`, `isRegistrationOpen`, `isProgramPubliclyVisible`, `getPublicFaculties`, `getPublicProgramCount`, `getCohortSnapshot`).
- **Create `src/lib/cohortServer.ts`**: Next.js 16 `'use cache'` server helper (`getLiveCohortSnapshot()`) with `cacheLife({ stale: 300, revalidate: 300, expire: 3600 })`.
- **Create `scripts/test-cohort-lifecycle.mjs`**: Deterministic test suite verifying pre-launch, in-window, post-deadline, and env-override behaviors.
- **Modify `src/app/layout.tsx`**: Await `getLiveCohortSnapshot()` and pass `faculties`, `totalPublicPrograms`, and `registrationOpen` into `MarqueeTicker`, `Footer`, `CommandPalette`, and `JsonLd`.
- **Modify `src/components/layout/MarqueeTicker.tsx`**: Accept `faculties?: Faculty[]` prop instead of hardcoding `FACULTIES`.
- **Modify `src/components/ui/CommandPalette.tsx`**: Accept `faculties?: Faculty[]` and `registrationOpen?: boolean` props; compute track count dynamically.
- **Modify `src/components/layout/Footer.tsx`**: Accept `totalPublicPrograms?: number` and `registrationOpen?: boolean` props.
- **Modify `src/components/seo/JsonLd.tsx`**: Accept `faculties?: Faculty[]` and `registrationOpen?: boolean` props; emit price/availability offers and time-aware admissions FAQ text.
- **Modify `src/app/page.tsx`**: Await `getLiveCohortSnapshot()`, pass `programCount` to `StatCounter`, `faculties` to `FacultyTabs`, `registrationOpen` to `FAQAccordion`, and render time-aware Studio Cohort & Admissions banners.
- **Modify `src/components/ui/StatCounter.tsx`**: Accept optional `programCount?: number` to dynamically render `13` (while open) or `12` (after Jan 28).
- **Modify `src/components/ui/FacultyTabs.tsx`**: Accept `faculties?: Faculty[]` and `registrationOpen?: boolean`; adapt grid columns evenly for 2, 3, or 4 tracks; render dynamic total track count and compact `₦20,000 Trial Bonus` badge on `SWE-100`.
- **Modify `src/components/ui/FacultyOverviewGrid.tsx`**: Accept `faculties?: Faculty[]` and compute dynamic total count.
- **Modify `src/components/ui/FAQAccordion.tsx`**: Accept `registrationOpen?: boolean` and update the Admissions FAQ answer with time-aware Jan 20 / Jan 28 copy.
- **Modify `src/app/programs/page.tsx`**: Await `getLiveCohortSnapshot()`, render `publicFaculties`, dynamic total counts, and time-aware Admissions CTA.
- **Modify `src/app/programs/[facultyId]/page.tsx`**: Await `getLiveCohortSnapshot()` and pass the filtered public faculty to `FacultyHubView`.
- **Modify `src/components/ui/FacultyHubView.tsx`**: Accept `allFaculties?: Faculty[]` and `registrationOpen?: boolean`; show compact `tuitionOverride` badge on trial tracks and adapt CTA labels when registration closes.
- **Modify `src/app/programs/[facultyId]/[programId]/page.tsx`**: Await `getLiveCohortSnapshot()`. If `program.trialOnly` and `!isProgramPubliclyVisible(program)`, render the **"Freshman Trial Cohort Closed — Registered & Vetted Students Only"** gate. Otherwise render `program.tuitionOverride ?? FACULTY_TUITION[faculty.id]` with bonus badge, strikethrough standard rate, and time-aware cohort telemetry.
- **Modify `src/app/not-found.tsx`**: Await `getLiveCohortSnapshot()` and display dynamic public program count.
- **Modify `src/app/sitemap.ts`**: Use `getPublicFaculties(new Date())` so expired trial tracks are omitted from XML sitemap automatically.
- **Create `src/components/apply/ApplicationPortalClient.tsx`**: Extracted client form accepting `faculties`, `registrationOpen`, and `trialProgramIds`; displays `₦20,000 Trial Bonus` pill on `SWE-100` while open, flips cleanly to **Next Cohort Waitlist** mode after Jan 28, and alerts deep-link visitors if `SWE-100` has closed.
- **Modify `src/app/apply/page.tsx`**: Convert to thin Server Component awaiting `getLiveCohortSnapshot()` and rendering `<Suspense><ApplicationPortalClient ... /></Suspense>`.
- **Modify `src/app/api/apply/route.ts`**: Enforce `isRegistrationOpen(new Date())`; reject closed trial-only (`SWE-100` / `ai-optimized-programming`) POSTs with HTTP `410 Gone`; mark post-deadline core track submissions with `intakeType: 'waitlist'`.
- **Create `src/components/contact/ContactDeskClient.tsx`** and **Modify `src/app/contact/page.tsx`**: Pass server-evaluated `registrationOpen` into the contact desk so cohort availability copy is time-aware with zero hydration mismatch.
- **Modify `src/app/api/geo-context/route.ts`** & **`src/app/api/curriculum/route.ts`**: Evaluate `getCohortSnapshot(new Date())`, return filtered public faculties + `cohortSchedule` + `registrationOpen`, and set `Cache-Control: public, s-maxage=300, stale-while-revalidate=600`.
- **Modify `public/llms.txt`**, **`scripts/generate-llms-full.mjs`**, regenerate **`public/llms-full.txt`**, and update **`scripts/test-geo-apis.mjs`**.

---

### Task 1: TDD Cohort Lifecycle Test & Data Model (`academyData.ts` + `cohortServer.ts`)

**Files:**
- Create: `scripts/test-cohort-lifecycle.mjs`
- Modify: `src/data/academyData.ts:23-125` and end of file
- Create: `src/lib/cohortServer.ts`

- [ ] **Step 1: Write the failing lifecycle test (`scripts/test-cohort-lifecycle.mjs`)**

```js
import assert from 'node:assert/strict';
import {
  COHORT_SCHEDULE,
  FACULTIES,
  isRegistrationOpen,
  isProgramPubliclyVisible,
  getPublicFaculties,
  getPublicProgramCount,
  getCohortSnapshot,
} from '../src/data/academyData.ts';

console.log('Running cohort lifecycle & SWE-100 trial sunset tests...');

const preLaunch = new Date('2026-12-21T08:00:00+01:00');
const midRegistration = new Date('2027-01-25T12:00:00+01:00');
const exactDeadline = new Date('2027-01-28T23:59:59+01:00');
const afterDeadline = new Date('2027-01-29T00:00:01+01:00');

// 1. Schedule constants present
assert.equal(COHORT_SCHEDULE.classesStart, 'January 20');
assert.equal(COHORT_SCHEDULE.registrationCloses, 'January 28');
assert.equal(COHORT_SCHEDULE.registrationDeadlineIso, '2027-01-28T23:59:59+01:00');

// 2. SWE-100 exists in internal FACULTIES under Faculty 01 with ₦20,000 bonus & trial flags
const faculty01 = FACULTIES.find((f) => f.id === 'creative-tech');
assert.ok(faculty01, 'Faculty 01 (creative-tech) must exist');
const swe100 = faculty01.programs.find((p) => p.code === 'SWE-100');
assert.ok(swe100, 'SWE-100 Freshman trial track must exist in Faculty 01');
assert.equal(swe100.id, 'ai-optimized-programming');
assert.equal(swe100.duration, '8 Weeks');
assert.equal(swe100.level, 'Beginner');
assert.equal(swe100.trialOnly, true);
assert.equal(swe100.tuitionOverride?.ngn, '₦20,000');
assert.equal(swe100.modules.length, 4);
assert.equal(swe100.weeklyPhases?.length, 4);

// 3. Before & during registration window (through Jan 28 23:59:59 WAT)
for (const date of [preLaunch, midRegistration, exactDeadline]) {
  assert.equal(isRegistrationOpen(date), true, `Expected registration open at ${date.toISOString()}`);
  assert.equal(isProgramPubliclyVisible(swe100, date), true, `Expected SWE-100 visible at ${date.toISOString()}`);
  assert.equal(getPublicProgramCount(date), 13, `Expected 13 public programs at ${date.toISOString()}`);
  const pubFac01 = getPublicFaculties(date).find((f) => f.id === 'creative-tech');
  assert.equal(pubFac01?.programs.length, 4);
}

// 4. Immediately after deadline (Jan 29 00:00:01 WAT): registration closes & SWE-100 poofs publicly
assert.equal(isRegistrationOpen(afterDeadline), false);
assert.equal(isProgramPubliclyVisible(swe100, afterDeadline), false);
assert.equal(getPublicProgramCount(afterDeadline), 12);

const expiredSnapshot = getCohortSnapshot(afterDeadline);
assert.equal(expiredSnapshot.registrationOpen, false);
assert.equal(expiredSnapshot.totalPublicPrograms, 12);
const expiredFac01 = expiredSnapshot.publicFaculties.find((f) => f.id === 'creative-tech');
assert.equal(expiredFac01?.programs.length, 3);
assert.equal(
  expiredFac01?.programs.some((p) => p.code === 'SWE-100'),
  false,
  'SWE-100 must not appear in public faculties after deadline'
);

// 5. Internal FACULTIES still retains SWE-100 for registered/vetted ongoing students
assert.equal(
  FACULTIES[0].programs.some((p) => p.code === 'SWE-100'),
  true,
  'Internal FACULTIES must preserve SWE-100 for enrolled students'
);

console.log('PASS: Cohort lifecycle, 13 -> 12 auto-sunset, and SWE-100 trial gating verified.');
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `nit7er-academy/`): `node scripts/test-cohort-lifecycle.mjs`  
Expected: FAIL with `SyntaxError: The requested module '../src/data/academyData.ts' does not provide an export named 'COHORT_SCHEDULE'`

- [ ] **Step 3: Update `src/data/academyData.ts` with `ProgramTuition`, `COHORT_SCHEDULE`, `SWE-100`, and pure lifecycle helpers**

Add `ProgramTuition` interface and optional fields to `Program`:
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
  id: string;
  code: string;
  title: string;
  tagline: string;
  duration: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced' | 'All Levels';
  format: string;
  targetAudience: string;
  description: string;
  modules: CourseModule[];
  learningOutcomes: string[];
  capstoneProject: CapstoneProject;
  totalProjects?: string;
  weeklyHours?: string;
  weeklyPhases?: WeeklyPhase[];
  tuitionOverride?: ProgramTuition;
  trialOnly?: boolean;
  publicUntil?: string;
}
```

Add `COHORT_SCHEDULE` immediately above `ACADEMY_METRICS` (and update `ACADEMY_METRICS` `Specialized Programs` value to `'13'`):
```ts
export const COHORT_SCHEDULE = {
  cohortLabel: '2026/2027 Cohort',
  classesStart: 'January 20',
  classesStartIso: '2027-01-20T00:00:00+01:00',
  registrationCloses: 'January 28',
  registrationDeadlineIso: '2027-01-28T23:59:59+01:00',
  openBadge: 'INTAKE OPEN UNTIL JAN 28 // CLASSES START JAN 20',
  openShortBadge: 'Starts Jan 20 · Reg. Closes Jan 28',
  openSummary:
    'All cohorts are open for registration now through January 28. Classes begin January 20.',
  closedBadge: 'JAN 20 COHORT REGISTRATION CLOSED // WAITLIST OPEN',
  closedShortBadge: 'Cohort In Session · Waitlist Open',
  closedSummary:
    'Registration for the January 20 cohort closed on January 28. Ongoing classes are in session — join the waitlist for the next intake.',
} as const;
```

Update Faculty 01 (`creative-tech`) `subtitle` to `'Freshman AI-Optimized Coding, Full-Stack Web, Mobile & Applied AI'`, `duration` to `'8–16 Weeks per Track'`, and prepend `SWE-100` to `FACULTIES[0].programs`:
```ts
      {
        id: 'ai-optimized-programming',
        code: 'SWE-100',
        title: 'AI-Optimized Programming & Coding',
        tagline:
          'One-off Freshman trial run for writing, debugging, and shipping real software with modern AI coding workflows.',
        duration: '8 Weeks',
        level: 'Beginner',
        format: 'Freshman Studio Sprints & Guided AI Coding Labs',
        targetAudience:
          'Complete beginners, freshmen, and career switchers joining this one-off 8-week trial cohort to master core programming fundamentals with modern AI-assisted coding workflows.',
        description:
          'Designed specifically for freshmen entering software engineering in the AI era. Rather than blindly copy-pasting generated snippets or getting stuck in syntax memorization, you learn programming first principles alongside disciplined AI-assisted coding workflows — reading, verifying, debugging, and deploying real web software from day one.',
        trialOnly: true,
        publicUntil: COHORT_SCHEDULE.registrationDeadlineIso,
        tuitionOverride: {
          ngn: '₦20,000',
          usd: '$15 USD',
          originalNgn: '₦250,000',
          badge: 'One-Off Freshman Trial Bonus',
          plan: 'One-Time Freshman Launch Bonus Tuition (Full 8-Week Access)',
          schedule: 'Live Freshman Coding Labs (Sat & Sun) + Guided Weekly Clinics',
          prerequisites: 'Working laptop & basic computer use — zero prior coding experience required',
        },
        modules: [
          {
            number: '01',
            title: 'Programming First Principles & AI-Native Workstations',
            desc: 'Building rock-solid mental models of code alongside modern AI development editors, terminals, and Git.',
            topics: [
              'Variables, Control Flow & Functions',
              'Data Structures & Problem Decomposition',
              'Terminal & Git Fundamentals',
              'Configuring Modern AI Coding Editors',
            ],
          },
          {
            number: '02',
            title: 'Prompt-to-Code Engineering, Reading & Debugging AI Output',
            desc: 'Turning crisp specifications into working code while auditing, testing, and fixing AI-generated bugs.',
            topics: [
              'Spec-First Prompt Architecture',
              'Line-by-Line Code Reading & Audits',
              'Catching Hallucinations & Edge Cases',
              'Systematic Debugging Loops',
            ],
          },
          {
            number: '03',
            title: 'Interactive Web Utilities, APIs & Everyday Automations',
            desc: 'Shipping functional web interfaces, connecting live APIs, and automating workflows with AI copilots.',
            topics: [
              'HTML, Modern CSS & Responsive Layouts',
              'JavaScript & TypeScript Essentials',
              'Consuming REST APIs & JSON State',
              'Rapid AI-Assisted Prototyping',
            ],
          },
          {
            number: '04',
            title: 'Verification, GitHub Workflows, Deployment & Capstone Defense',
            desc: 'Hardening code with sanity checks, publishing clean GitHub repositories, and deploying live to production.',
            topics: [
              'Automated Sanity Checks & Code Quality',
              'Clean Commits, Branches & README Docs',
              'Live Cloud Deployment (Vercel / GitHub Pages)',
              'Freshman Capstone Live Walkthrough',
            ],
          },
        ],
        learningOutcomes: [
          'Read, reason about, and debug real JavaScript/TypeScript code without relying on blind AI copy-paste',
          'Translate plain-English ideas into clear technical specs that produce reliable AI-assisted code',
          'Build and style responsive interactive web tools connected to real APIs',
          'Ship a verified live web application with clean Git version control and public documentation',
        ],
        capstoneProject: {
          title: 'Deployed Personal AI-Assisted Web Application',
          description:
            'A working, live-deployed web application or productivity utility solving a real personal or community problem — engineered from specification to deployment using disciplined AI-assisted coding and verified line-by-line.',
          deliverable:
            'Live Deployed URL, clean public GitHub repository with README, and 5-minute Freshman Capstone walkthrough',
        },
        totalProjects: '4 Hands-On Builds (3 Guided Sprints + 1 Deployed Freshman Capstone)',
        weeklyHours: '8–10 Hours / Week (Live Weekend Labs + Guided Practice)',
        weeklyPhases: [
          {
            phase: 'Phase 01',
            weeks: 'Weeks 01–02',
            title: 'Coding First Principles & AI-Native Dev Setup',
            description:
              'Core logic, variables, loops, functions, terminal navigation, Git setup, and configuring an AI coding workstation cleanly.',
            sprintProject: 'Interactive CLI & Browser Logic Toolkit committed to GitHub',
            tools: ['VS Code / AI IDE', 'Git & GitHub', 'JavaScript', 'Node.js'],
          },
          {
            phase: 'Phase 02',
            weeks: 'Weeks 03–04',
            title: 'Spec-First Prompting, Code Reading & Debugging',
            description:
              'Decomposing user stories into modular specs, tracing execution flow, catching AI hallucinations, and fixing broken codebases.',
            sprintProject: 'Bug-Hunt & Refactor Challenge: Auditing and Repairing an AI-Generated App',
            tools: ['Browser DevTools', 'TypeScript Basics', 'AI Code Review Loops'],
          },
          {
            phase: 'Phase 03',
            weeks: 'Weeks 05–06',
            title: 'Interactive Web Utilities & Live API Integration',
            description:
              'Building responsive multi-view web interfaces, handling state and forms cleanly, and fetching live public API data.',
            sprintProject: 'Live API-Powered Dashboard Utility with Responsive Mobile Layout',
            tools: ['HTML5 / Tailwind CSS', 'TypeScript', 'Fetch API', 'AI Copilots'],
          },
          {
            phase: 'Phase 04',
            weeks: 'Weeks 07–08',
            title: 'Verification, Live Deployment & Freshman Defense',
            description:
              'Writing practical checks, polishing UX edge cases, deploying to live edge hosting, and defending your Freshman Capstone.',
            sprintProject: 'Deployed Personal AI-Assisted Web Application on Live URL',
            tools: ['Vercel Deployment', 'GitHub Pull Requests', 'Documentation README'],
          },
        ],
      },
```

Append pure lifecycle helpers at the bottom of `src/data/academyData.ts`:
```ts
export function getRegistrationDeadlineIso(): string {
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_COHORT_DEADLINE_ISO) {
    return process.env.NEXT_PUBLIC_COHORT_DEADLINE_ISO;
  }
  return COHORT_SCHEDULE.registrationDeadlineIso;
}

export function isRegistrationOpen(now: Date = new Date()): boolean {
  const deadlineMs = Date.parse(getRegistrationDeadlineIso());
  if (Number.isNaN(deadlineMs)) return false;
  return now.getTime() <= deadlineMs;
}

export function isProgramPubliclyVisible(program: Program, now: Date = new Date()): boolean {
  if (!program.trialOnly && !program.publicUntil) {
    return true;
  }
  const cutoffIso =
    typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_COHORT_DEADLINE_ISO
      ? process.env.NEXT_PUBLIC_COHORT_DEADLINE_ISO
      : program.publicUntil || COHORT_SCHEDULE.registrationDeadlineIso;
  const cutoffMs = Date.parse(cutoffIso);
  if (Number.isNaN(cutoffMs)) return false;
  return now.getTime() <= cutoffMs;
}

export function getPublicFaculties(now: Date = new Date()): Faculty[] {
  return FACULTIES.map((faculty) => ({
    ...faculty,
    programs: faculty.programs.filter((program) => isProgramPubliclyVisible(program, now)),
  }));
}

export function getPublicProgramCount(now: Date = new Date()): number {
  return getPublicFaculties(now).reduce((acc, faculty) => acc + faculty.programs.length, 0);
}

export interface CohortSnapshot {
  registrationOpen: boolean;
  publicFaculties: Faculty[];
  totalPublicPrograms: number;
  deadlineIso: string;
  schedule: typeof COHORT_SCHEDULE;
}

export function getCohortSnapshot(now: Date = new Date()): CohortSnapshot {
  const publicFaculties = getPublicFaculties(now);
  return {
    registrationOpen: isRegistrationOpen(now),
    publicFaculties,
    totalPublicPrograms: publicFaculties.reduce((acc, f) => acc + f.programs.length, 0),
    deadlineIso: getRegistrationDeadlineIso(),
    schedule: COHORT_SCHEDULE,
  };
}
```

- [ ] **Step 4: Create `src/lib/cohortServer.ts`**

```ts
import { cacheLife } from 'next/cache';
import { getCohortSnapshot, type CohortSnapshot } from '@/data/academyData';

export async function getLiveCohortSnapshot(): Promise<CohortSnapshot> {
  'use cache';
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  return getCohortSnapshot(new Date());
}
```

- [ ] **Step 5: Run lifecycle test to verify it passes**

Run (from `nit7er-academy/`): `node scripts/test-cohort-lifecycle.mjs`  
Expected: `PASS: Cohort lifecycle, 13 -> 12 auto-sunset, and SWE-100 trial gating verified.`

- [ ] **Step 6: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/data/academyData.ts src/lib/cohortServer.ts scripts/test-cohort-lifecycle.mjs; if ($LASTEXITCODE -eq 0) { git commit -m "feat(catalog): add SWE-100 Freshman trial track and auto-expiring cohort lifecycle helpers" }
```

---

### Task 2: Layout Shell, Marquee, Search Palette, Footer & JSON-LD Time-Aware Sync

**Files:**
- Modify: `src/app/layout.tsx:101-129`
- Modify: `src/components/layout/MarqueeTicker.tsx:1-44`
- Modify: `src/components/ui/CommandPalette.tsx:1-85`
- Modify: `src/components/layout/Footer.tsx:1-150`
- Modify: `src/components/seo/JsonLd.tsx:1-190`

- [ ] **Step 1: Update `src/components/layout/MarqueeTicker.tsx` to consume dynamic `faculties` prop**

```tsx
'use client';

import React from 'react';
import Link from 'next/link';
import { FACULTIES, type Faculty } from '@/data/academyData';

interface MarqueeTickerProps {
  faculties?: Faculty[];
}

export function MarqueeTicker({ faculties = FACULTIES }: MarqueeTickerProps) {
  const tickerItems = faculties.flatMap((faculty) =>
    faculty.programs.map((program) => ({
      code: program.code,
      title: program.title,
      href: `/programs/${faculty.id}/${program.id}`,
    }))
  );

  return (
    <div
      className="relative w-full bg-[#EEF7FC] border-y border-[#D9E6F0] py-2.5 overflow-hidden select-none"
      aria-label="Academic Curriculum Tracks"
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 sm:w-16 bg-gradient-to-r from-[#EEF7FC] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 sm:w-16 bg-gradient-to-l from-[#EEF7FC] to-transparent" />

      <div className="marquee-track flex items-center gap-8 sm:gap-10">
        {[...tickerItems, ...tickerItems].map((item, idx) => (
          <Link
            key={`${item.code}-${idx}`}
            href={item.href}
            className="group flex items-center gap-2.5 shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 transition-colors hover:bg-[#D9E6F0]/60"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#E6AD3C] group-hover:scale-125 transition-transform" />
            <span className="font-mono text-[11px] font-bold tracking-wider text-[#1769AA] group-hover:text-[#12345B] transition-colors">
              {item.code}:
            </span>
            <span className="font-mono text-[11px] sm:text-xs font-bold tracking-wider text-[#12345B] group-hover:text-[#1769AA] transition-colors">
              {item.title}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Update `src/components/ui/CommandPalette.tsx` to accept `faculties` and `registrationOpen`**

Update component signature and `allItems` memo:
```tsx
interface CommandPaletteProps {
  faculties?: Faculty[];
  registrationOpen?: boolean;
}

export function CommandPalette({
  faculties = FACULTIES,
  registrationOpen = true,
}: CommandPaletteProps) {
```
Inside `allItems = useMemo(...)`:
- Compute `const totalPrograms = faculties.reduce((acc, f) => acc + f.programs.length, 0);`
- Set `page-programs` `sub: \`4 Core Faculties & ${totalPrograms} Specialized Tracks\``
- Set `page-apply` `title: registrationOpen ? 'Start Cohort Intake (Closes Jan 28)' : 'Join Next Cohort Waitlist'` and `sub: registrationOpen ? 'Classes Start Jan 20 • Diagnostic Application Portal' : 'Jan 20 Cohort Closed • Next Cohort Waitlist Portal'`
- Build `faculties` and `programs` items from the `faculties` prop instead of static `FACULTIES`, and include `[faculties, registrationOpen]` in `useMemo` dependencies.

- [ ] **Step 3: Update `src/components/layout/Footer.tsx` to accept `totalPublicPrograms` and `registrationOpen`**

```tsx
interface FooterProps {
  totalPublicPrograms?: number;
  registrationOpen?: boolean;
}

export function Footer({
  totalPublicPrograms = 13,
  registrationOpen = true,
}: FooterProps) {
```
- Line 98: `View All {totalPublicPrograms} Program Tracks →`
- Line 141: `{registrationOpen ? 'Apply for Jan 20 Cohort (Closes Jan 28)' : 'Join Next Cohort Waitlist'}`

- [ ] **Step 4: Update `src/components/seo/JsonLd.tsx` to accept `faculties` and `registrationOpen`**

- Add `JsonLdProps`: `{ faculties?: Faculty[]; registrationOpen?: boolean }`.
- Derive `courseSchemas` from `faculties` (so `SWE-100` is omitted automatically after Jan 28).
- For each course offer:
  - `availability`: `registrationOpen ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder'`
  - If `prog.tuitionOverride`, include `price: prog.tuitionOverride.ngn.replace(/[^0-9]/g, '')`, `priceCurrency: 'NGN'`, and `validThrough: COHORT_SCHEDULE.registrationDeadlineIso`.
- Update the Admissions FAQ entry in `faqSchema` so its text reflects `registrationOpen ? COHORT_SCHEDULE.openSummary : COHORT_SCHEDULE.closedSummary` alongside the 3-step diagnostic intake URL.

- [ ] **Step 5: Update `src/app/layout.tsx` to await `getLiveCohortSnapshot()` and pass props**

```tsx
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const snapshot = await getLiveCohortSnapshot();

  return (
    <html
      lang="en"
      className={`${fontDisplay.variable} ${fontSans.variable} ${fontMono.variable}`}
    >
      <head>
        <JsonLd
          faculties={snapshot.publicFaculties}
          registrationOpen={snapshot.registrationOpen}
        />
      </head>
      <body className="min-h-screen bg-[#FAFCFE] text-[#1F2937] font-sans antialiased flex flex-col selection:bg-[#EEF7FC] selection:text-[#12345B]">
        <NavigationScrollReset />
        <Navbar />
        <MarqueeTicker faculties={snapshot.publicFaculties} />
        <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-10 xl:px-12 py-8 sm:py-12 lg:py-16 space-y-14 sm:space-y-20">
          {children}
        </main>
        <Footer
          totalPublicPrograms={snapshot.totalPublicPrograms}
          registrationOpen={snapshot.registrationOpen}
        />
        <CommandPalette
          faculties={snapshot.publicFaculties}
          registrationOpen={snapshot.registrationOpen}
        />
        <ScrollToTop />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
```

- [ ] **Step 6: Verify JSON-LD script**

Run (from `nit7er-academy/`): `node scripts/test-schema-graph.js`  
Expected: `PASS: JsonLd knowledge graph contains all required entity schemas.`

- [ ] **Step 7: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/app/layout.tsx src/components/layout/MarqueeTicker.tsx src/components/ui/CommandPalette.tsx src/components/layout/Footer.tsx src/components/seo/JsonLd.tsx; if ($LASTEXITCODE -eq 0) { git commit -m "feat(layout): wire time-aware cohort snapshot into layout, marquee, search, footer, and JSON-LD" }
```

---

### Task 3: Home Page, StatCounter, FacultyTabs, FacultyOverviewGrid & FAQ Time-Aware Sync

**Files:**
- Modify: `src/app/page.tsx:1-162`
- Modify: `src/components/ui/StatCounter.tsx:1-32`
- Modify: `src/components/ui/FacultyTabs.tsx:1-245`
- Modify: `src/components/ui/FacultyOverviewGrid.tsx:1-60`
- Modify: `src/components/ui/FAQAccordion.tsx:1-75`

- [ ] **Step 1: Update `src/components/ui/StatCounter.tsx` to accept `programCount`**

```tsx
interface StatCounterProps {
  programCount?: number;
}

export function StatCounter({ programCount }: StatCounterProps) {
  const metrics = ACADEMY_METRICS.map((metric) =>
    metric.label === 'Specialized Programs' && typeof programCount === 'number'
      ? { ...metric, value: String(programCount) }
      : metric
  );
```
Render `metrics.map(...)`.

- [ ] **Step 2: Update `src/components/ui/FacultyTabs.tsx` to consume dynamic `faculties` and balanced 4-track grid**

- Add props `interface FacultyTabsProps { faculties?: Faculty[]; registrationOpen?: boolean; }` defaulting to `FACULTIES` and `true`.
- Compute `const totalPrograms = faculties.reduce((acc, f) => acc + f.programs.length, 0);`.
- Replace hardcoded `12` with `{totalPrograms}` in heading (`4 Faculties & {totalPrograms} Specialized Programs`) and CTA (`VIEW FULL CATALOG ({totalPrograms} TRACKS)`).
- Update program pills grid class dynamically:
```tsx
<div
  className={`grid grid-cols-1 gap-4 ${
    currentFaculty.programs.length === 4
      ? 'md:grid-cols-2 xl:grid-cols-4'
      : currentFaculty.programs.length === 2
        ? 'md:grid-cols-2'
        : 'md:grid-cols-3'
  }`}
>
```
- Inside each program pill card, if `prog.tuitionOverride` exists, render a compact badge in the metadata row:
```tsx
{prog.tuitionOverride && (
  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 bg-[#E6AD3C]/20 border border-[#E6AD3C]/50 text-[#12345B] font-mono font-bold rounded-full w-fit">
    {prog.tuitionOverride.ngn} · Trial Bonus
  </span>
)}
```
- Update Apply CTA label to `{registrationOpen ? \`APPLY FOR ${activeProgram.code}\` : \`WAITLIST ${activeProgram.code}\`}`.

- [ ] **Step 3: Update `src/components/ui/FacultyOverviewGrid.tsx` to accept `faculties?: Faculty[]`**

- Compute `const totalPrograms = faculties.reduce((acc, f) => acc + f.programs.length, 0);`.
- Replace `12 specialized tracks` with `{totalPrograms} specialized tracks`.
- Map `faculties` instead of `FACULTIES`.

- [ ] **Step 4: Update `src/components/ui/FAQAccordion.tsx` to accept `registrationOpen?: boolean`**

- Import `COHORT_SCHEDULE` from `@/data/academyData`.
- Update the `ADMISSIONS // PREREQUISITES` FAQ answer to include `registrationOpen ? COHORT_SCHEDULE.openSummary : COHORT_SCHEDULE.closedSummary` and note that foundational & freshman entry tracks welcome ambitious beginners.
- Update its link label to `registrationOpen ? 'Start Diagnostic Intake (Closes Jan 28) ↗' : 'Join Next Cohort Waitlist ↗'`.

- [ ] **Step 5: Update `src/app/page.tsx` to await `getLiveCohortSnapshot()`**

- Convert `HomePage` to `export default async function HomePage()`.
- Call `const snapshot = await getLiveCohortSnapshot();` (`const { registrationOpen, publicFaculties, totalPublicPrograms, schedule } = snapshot;`).
- Update Hero Studio Cohort right-column card:
  - Status pill: `{registrationOpen ? 'Intake Open · Jan 20' : 'Cohort In Session'}`
  - Footer right text: `{registrationOpen ? schedule.openShortBadge : schedule.closedShortBadge}`
- Pass `<StatCounter programCount={totalPublicPrograms} />`, `<FacultyTabs faculties={publicFaculties} registrationOpen={registrationOpen} />`, `<FAQAccordion registrationOpen={registrationOpen} />`.
- Update Section 8 (Admissions Intake Banner):
  - Pill: `{registrationOpen ? \`ADMISSIONS OPEN UNTIL ${schedule.registrationCloses.toUpperCase()} · CLASSES START ${schedule.classesStart.toUpperCase()}\` : 'JAN 20 COHORT REGISTRATION CLOSED · WAITLIST ACTIVE'}`
  - Paragraph: `{registrationOpen ? schedule.openSummary : schedule.closedSummary}`
  - CTA Button: `{registrationOpen ? 'START DIAGNOSTIC INTAKE' : 'JOIN NEXT COHORT WAITLIST'}`

- [ ] **Step 6: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/app/page.tsx src/components/ui/StatCounter.tsx src/components/ui/FacultyTabs.tsx src/components/ui/FacultyOverviewGrid.tsx src/components/ui/FAQAccordion.tsx; if ($LASTEXITCODE -eq 0) { git commit -m "feat(home): connect homepage, metrics, faculty tabs, and FAQ to live cohort status" }
```

---

### Task 4: Programs Catalog, Faculty Hub, Program Detail Trial-Sunset Gate, Not-Found & Sitemap

**Files:**
- Modify: `src/app/programs/page.tsx:25-150,205-240,370-409`
- Modify: `src/app/programs/[facultyId]/page.tsx:35-57`
- Modify: `src/components/ui/FacultyHubView.tsx:25-115,285-355`
- Modify: `src/app/programs/[facultyId]/[programId]/page.tsx:90-275,420-445`
- Modify: `src/app/not-found.tsx:1-60`
- Modify: `src/app/sitemap.ts:1-87`

- [ ] **Step 1: Update `src/app/programs/page.tsx`**

- Update `metadata.title` to `'Academic Catalog // 4 Disciplines & Specialized Tracks'` and `metadata.description` to avoid hardcoding `12` (`'Explore the 4 foundational faculties and specialized programs of NIT7ER Academy...'`).
- Make `ProgramsPage` `async`, await `getLiveCohortSnapshot()`, and use `publicFaculties`, `totalPublicPrograms`, `registrationOpen`, `schedule` throughout.
- Update header badge to `ACADEMIC CATALOG // 4 FACULTIES • {totalPublicPrograms} TRACKS`.
- In the track cards inside each faculty, show a compact gold `₦20,000 Trial Bonus` pill when `prog.tuitionOverride` exists, and use a balanced grid (`faculty.programs.length === 4 ? 'sm:grid-cols-2 xl:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-3'`).
- Pass `registrationOpen` to `<FAQAccordion registrationOpen={registrationOpen} />`.
- Update Section 5 CTA banner to reflect `registrationOpen ? schedule.openSummary : schedule.closedSummary` and button label `{registrationOpen ? 'START DIAGNOSTIC INTAKE' : 'JOIN NEXT COHORT WAITLIST'}`.

- [ ] **Step 2: Update `src/app/programs/[facultyId]/page.tsx` and `src/components/ui/FacultyHubView.tsx`**

- In `src/app/programs/[facultyId]/page.tsx`, await `getLiveCohortSnapshot()`, find `faculty` inside `snapshot.publicFaculties`, and pass `faculty`, `allFaculties={snapshot.publicFaculties}`, and `registrationOpen={snapshot.registrationOpen}` to `FacultyHubView`.
- In `src/components/ui/FacultyHubView.tsx`:
  - Accept optional `allFaculties?: Faculty[]` (defaults to `FACULTIES`) and `registrationOpen?: boolean` (defaults to `true`).
  - Compute `otherFaculties = allFaculties.filter((f) => f.id !== faculty.id)`.
  - Display a compact gold pill `{program.tuitionOverride.badge} · {program.tuitionOverride.ngn}` in the program card metadata row when present.
  - Adapt apply button labels when `!registrationOpen` (`JOIN WAITLIST`).

- [ ] **Step 3: Update `src/app/programs/[facultyId]/[programId]/page.tsx` with Trial-Sunset Gate & Program-Level Tuition**

- Await `getLiveCohortSnapshot()`.
- Check if `program` is an expired trial-only track:
```tsx
const isExpiredTrial =
  Boolean(program.trialOnly) && !snapshot.publicFaculties.some(
    (f) => f.id === faculty.id && f.programs.some((p) => p.id === program.id)
  );
```
- **When `isExpiredTrial === true`**, render a clean closed-trial gate (no ₦20,000 signup CTA, no `InStock` JSON-LD):
```tsx
  if (isExpiredTrial) {
    return (
      <div className="max-w-3xl mx-auto space-y-8 py-6 sm:py-10">
        <Breadcrumbs
          items={[
            { label: 'Faculties & Programs', href: '/programs' },
            { label: `${faculty.badge}: ${faculty.title}`, href: `/programs/${faculty.id}` },
            { label: `${program.code}: Trial Cohort Closed` },
          ]}
        />
        <section className="technical-border curve-asymmetric p-6 sm:p-10 bg-white border border-[#D9E6F0] shadow-sm space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] px-3.5 py-1.5 font-mono text-xs font-bold text-[#12345B]">
            <span className="w-2 h-2 rounded-full bg-[#E6AD3C]" />
            <span>{program.code} // ONE-OFF TRIAL RUN CLOSED</span>
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#12345B] tracking-tight">
            {program.title} — Registered &amp; Vetted Students Only
          </h1>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
            This one-off 8-week Freshman trial cohort closed registration on{' '}
            <strong className="text-[#12345B]">{snapshot.schedule.registrationCloses}</strong> and is no longer listed in the public catalog. Ongoing access to assignments, projects, and live class links is restricted exclusively to registered, vetted students in the active cohort.
          </p>
          <div className="p-4 sm:p-5 rounded-2xl bg-[#EEF7FC]/70 border border-[#D9E6F0] space-y-2 text-xs sm:text-sm text-[#475569]">
            <p className="font-mono font-bold text-[#12345B]">
              ALREADY REGISTERED &amp; VETTED FOR {program.code}?
            </p>
            <p>
              Use the NIT7ER Student Portal or confirm your ongoing cohort access directly with the Admissions Desk.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-2">
            <Link
              href="/programs"
              className="btn-press inline-flex items-center justify-center gap-2 rounded-full bg-[#12345B] hover:bg-[#1769AA] px-6 py-3.5 font-mono text-xs font-bold uppercase tracking-wider text-white transition-colors"
            >
              Explore {snapshot.totalPublicPrograms} Core Academy Tracks →
            </Link>
            <Link
              href="/contact"
              className="btn-press inline-flex items-center justify-center gap-2 rounded-full border border-[#D9E6F0] bg-[#EEF7FC] hover:border-[#1769AA] px-6 py-3.5 font-mono text-xs font-bold uppercase tracking-wider text-[#12345B] transition-colors"
            >
              Enrolled Student Verification Desk
            </Link>
          </div>
        </section>
      </div>
    );
  }
```
- **When visible (`!isExpiredTrial`)**:
  - Resolve tuition: `const tuition = program.tuitionOverride ?? FACULTY_TUITION[faculty.id] ?? FACULTY_TUITION['creative-tech'];`
  - Compute `siblingPrograms` from the public faculty (`snapshot.publicFaculties.find((f) => f.id === faculty.id)?.programs ?? faculty.programs`) excluding `program.id`.
  - Render `tuition.badge` (if present) as a gold pill above/beside tuition, plus strikethrough `tuition.originalNgn` next to `tuition.ngn` when present.
  - Render cohort window inside the right-column Admissions Card:
    - Status badge: `{snapshot.registrationOpen ? 'Intake Open · Closes Jan 28' : 'Closed · Waitlist Only'}`
    - Dedicated `<dl>` row showing `Cohort Schedule`: `{snapshot.registrationOpen ? \`Classes Start ${snapshot.schedule.classesStart} · Register by ${snapshot.schedule.registrationCloses}\` : \`Jan 20 Cohort Closed · Next Intake Waitlist\`}`.
  - Adapt primary & capstone CTA button labels to `Apply for ${program.code} Cohort` (open) vs `Join ${program.code} Waitlist` (closed).

- [ ] **Step 4: Update `src/app/not-found.tsx` and `src/app/sitemap.ts`**

- `src/app/not-found.tsx`: Make `async`, call `const snapshot = await getLiveCohortSnapshot();`, replace `<span>12 Programs</span>` with `<span>{snapshot.totalPublicPrograms} Programs</span>`.
- `src/app/sitemap.ts`: Replace `FACULTIES.flatMap(...)` with `getPublicFaculties(new Date()).flatMap(...)` and update the comment (`// Dedicated routes for all currently public specialized programs`).

- [ ] **Step 5: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/app/programs/page.tsx "src/app/programs/[facultyId]/page.tsx" src/components/ui/FacultyHubView.tsx "src/app/programs/[facultyId]/[programId]/page.tsx" src/app/not-found.tsx src/app/sitemap.ts; if ($LASTEXITCODE -eq 0) { git commit -m "feat(programs): add SWE-100 tuition display, trial sunset gate, and dynamic public catalog counts" }
```

---

### Task 5: Application Portal Waitlist Mode, `/api/apply` Guard & Contact Desk

**Files:**
- Create: `src/components/apply/ApplicationPortalClient.tsx`
- Modify: `src/app/apply/page.tsx`
- Modify: `src/app/api/apply/route.ts`
- Create: `src/components/contact/ContactDeskClient.tsx`
- Modify: `src/app/contact/page.tsx`

- [ ] **Step 1: Create `src/components/apply/ApplicationPortalClient.tsx`**

Move the interactive form from `src/app/apply/page.tsx` into `src/components/apply/ApplicationPortalClient.tsx` accepting:
```tsx
interface ApplicationPortalClientProps {
  faculties: Faculty[];
  registrationOpen: boolean;
  closedTrialIds: string[];
}
```
Key updates inside `ApplicationPortalClient`:
- Replace all `FACULTIES` references with `faculties` prop (`totalPrograms = faculties.reduce((acc, f) => acc + f.programs.length, 0)`).
- Detect if `programParam` matches a closed trial ID (`const requestedClosedTrial = Boolean(programParam && closedTrialIds.includes(programParam));`) and show a clear amber notice banner above Step 1 explaining that the one-off Freshman Trial Run closed registration on January 28 and is restricted to registered, vetted ongoing students, inviting them to pick one of the 12 core tracks for the next cohort waitlist instead.
- Update header pill:
  - Open: `COHORT_SCHEDULE.openBadge` (`INTAKE OPEN UNTIL JAN 28 // CLASSES START JAN 20`)
  - Closed: `COHORT_SCHEDULE.closedBadge` (`JAN 20 COHORT REGISTRATION CLOSED // WAITLIST OPEN`)
- Update header title & subtitle:
  - Open: `Cohort Application & Diagnostic Intake` — `Apply for one of our {totalPrograms} specialized program tracks. Registration is open through January 28; classes begin January 20.`
  - Closed: `Next Cohort Waitlist & Diagnostic Intake` — `Registration for the January 20 cohort closed on January 28. Select any of our {totalPrograms} core tracks below to join the priority waitlist for the next intake.`
- In Step 1 program cards, render a gold badge when `prog.tuitionOverride` exists:
```tsx
{prog.tuitionOverride && (
  <span className="px-2 py-0.5 bg-[#E6AD3C]/20 border border-[#E6AD3C]/50 text-[#12345B] rounded-md font-bold text-[10px]">
    {prog.tuitionOverride.ngn} · {prog.tuitionOverride.badge}
  </span>
)}
```
- Pass `programId: selectedProgramObj?.id` alongside `program` in the POST payload to `/api/apply`.
- Update submit button label: `registrationOpen ? 'SUBMIT APPLICATION' : 'JOIN NEXT COHORT WAITLIST'`.

- [ ] **Step 2: Replace `src/app/apply/page.tsx` with thin Server Component wrapper**

```tsx
import React, { Suspense } from 'react';
import { FACULTIES } from '@/data/academyData';
import { getLiveCohortSnapshot } from '@/lib/cohortServer';
import { ApplicationPortalClient } from '@/components/apply/ApplicationPortalClient';

export default async function ApplyPage() {
  const snapshot = await getLiveCohortSnapshot();
  const publicIds = new Set(
    snapshot.publicFaculties.flatMap((f) => f.programs.map((p) => p.id))
  );
  const closedTrialIds = FACULTIES.flatMap((f) =>
    f.programs.filter((p) => p.trialOnly && !publicIds.has(p.id)).map((p) => p.id)
  );

  return (
    <Suspense
      fallback={
        <div className="text-center py-20 font-mono text-xs text-[#64748B]">
          LOADING PORTAL...
        </div>
      }
    >
      <ApplicationPortalClient
        faculties={snapshot.publicFaculties}
        registrationOpen={snapshot.registrationOpen}
        closedTrialIds={closedTrialIds}
      />
    </Suspense>
  );
}
```

- [ ] **Step 3: Harden `src/app/api/apply/route.ts` with server-side deadline & trial-sunset guard**

Import `FACULTIES, isRegistrationOpen, isProgramPubliclyVisible, COHORT_SCHEDULE` from `@/data/academyData`.
Inside `POST(request)`:
```ts
    const now = new Date();
    const registrationOpen = isRegistrationOpen(now);
    const { fullName, email, phone, faculty, program, programId, experience, goals, portfolioUrl } =
      body || {};

    if (!fullName || !email || !faculty) {
      return NextResponse.json(
        { error: 'Missing required application fields (Full Name, Email, Faculty Track).' },
        { status: 400 }
      );
    }

    const matchedProgram = FACULTIES.flatMap((f) => f.programs).find(
      (p) =>
        (programId && p.id === programId) ||
        (typeof program === 'string' &&
          (program.includes(p.code) || program.toLowerCase().includes(p.title.toLowerCase())))
    );

    if (matchedProgram && !isProgramPubliclyVisible(matchedProgram, now)) {
      return NextResponse.json(
        {
          error: `Registration for the one-off ${matchedProgram.code} trial run closed on ${COHORT_SCHEDULE.registrationCloses}. Access is now restricted to registered, vetted ongoing students.`,
        },
        { status: 410 }
      );
    }

    const intakeType = registrationOpen ? 'january-cohort' : 'next-cohort-waitlist';
```
Return `{ success: true, refCode, intakeType, message: registrationOpen ? 'Application successfully registered in NIT7ER January cohort intake queue.' : 'Registration for the January 20 cohort has closed. You have been added to the NIT7ER next-cohort priority waitlist.' }`.

- [ ] **Step 4: Extract `src/components/contact/ContactDeskClient.tsx` and update `src/app/contact/page.tsx`**

Move the existing client component body of `src/app/contact/page.tsx` into `src/components/contact/ContactDeskClient.tsx` accepting `{ registrationOpen }: { registrationOpen: boolean }`.
- Show a crisp status badge pill in the header (`[CLASSES START JAN 20 · REG. CLOSES JAN 28]` when open; `[JAN 20 COHORT CLOSED · WAITLIST OPEN]` when closed).
- Update the WhatsApp helper copy to mention the live cohort status (`COHORT_SCHEDULE.openSummary` / `COHORT_SCHEDULE.closedSummary`).
- Update `src/app/contact/page.tsx` to await `getLiveCohortSnapshot()` and render `<ContactDeskClient registrationOpen={snapshot.registrationOpen} />`.

- [ ] **Step 5: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/components/apply/ApplicationPortalClient.tsx src/app/apply/page.tsx src/app/api/apply/route.ts src/components/contact/ContactDeskClient.tsx src/app/contact/page.tsx; if ($LASTEXITCODE -eq 0) { git commit -m "feat(admissions): enforce Jan 28 registration deadline, SWE-100 API sunset guard, and waitlist fallback" }
```

---

### Task 6: Headless APIs, LLM Discovery Files & Full Production Verification

**Files:**
- Modify: `src/app/api/geo-context/route.ts`
- Modify: `src/app/api/curriculum/route.ts`
- Modify: `public/llms.txt`
- Modify: `scripts/generate-llms-full.mjs`
- Regenerate: `public/llms-full.txt`
- Modify: `scripts/test-geo-apis.mjs`

- [ ] **Step 1: Update `src/app/api/geo-context/route.ts` and `src/app/api/curriculum/route.ts`**

- In `src/app/api/geo-context/route.ts`:
  - Call `const snapshot = getCohortSnapshot(new Date());`.
  - Add `cohortSchedule: { ...snapshot.schedule, registrationOpen: snapshot.registrationOpen, deadlineIso: snapshot.deadlineIso }` inside `institution`.
  - Map `faculties` from `snapshot.publicFaculties` (so `SWE-100` disappears after Jan 28 automatically).
  - Update the admissions FAQ answer to include `snapshot.registrationOpen ? snapshot.schedule.openSummary : snapshot.schedule.closedSummary`.
  - Update `Cache-Control` to `'public, s-maxage=300, stale-while-revalidate=600'`.
- In `src/app/api/curriculum/route.ts`:
  - Call `const snapshot = getCohortSnapshot(new Date());`.
  - Include `registrationOpen: snapshot.registrationOpen`, `cohortSchedule: snapshot.schedule`, `totalPrograms: snapshot.totalPublicPrograms`, and map `faculties` from `snapshot.publicFaculties`.
  - Include `tuitionOverride: prog.tuitionOverride ?? null` and `trialOnly: Boolean(prog.trialOnly)` on serialized programs.
  - Update `Cache-Control` to `'public, s-maxage=300, stale-while-revalidate=600'`.

- [ ] **Step 2: Update `public/llms.txt` and `scripts/generate-llms-full.mjs`, then regenerate `public/llms-full.txt`**

- In `public/llms.txt`:
  - Add `- SWE-100: AI-Optimized Programming & Coding — One-Off Freshman Trial Run, 8 Weeks, ₦20,000 Launch Bonus, registration open through January 28 only (/programs/creative-tech/ai-optimized-programming)` under Faculty 01.
  - Update `## Admissions & Sprints` to state: `All cohorts open for registration through January 28, 2027 (classes begin January 20, 2027); after January 28 registration automatically switches to Next Cohort Waitlist and the SWE-100 one-off trial track closes to enrolled, vetted ongoing students only.`
- In `scripts/generate-llms-full.mjs`:
  - Import `COHORT_SCHEDULE` alongside `FACULTIES, FOUNDER_INFO, STUDIO_TEAM`.
  - Compute `const totalPrograms = FACULTIES.reduce((acc, f) => acc + f.programs.length, 0);` and render `ACADEMIC CATALOG: 4 FACULTIES & ${totalPrograms} SPECIALIZED PROGRAMS`.
  - Print `Trial Status` & `Tuition Bonus` lines for programs with `trialOnly` / `tuitionOverride`.
  - Include `COHORT_SCHEDULE.openSummary` and the Jan 28 auto-expiry note in `ADMISSIONS & INTAKE PROCESS`.
- Run `node scripts/generate-llms-full.mjs` to regenerate `public/llms-full.txt`.

- [ ] **Step 3: Update `scripts/test-geo-apis.mjs`**

Update lines 20-26 of `scripts/test-geo-apis.mjs` to verify:
- Internal `FACULTIES` total === `13` (12 core + `SWE-100` one-off trial)
- `getPublicProgramCount(new Date('2027-01-25T12:00:00+01:00')) === 13`
- `getPublicProgramCount(new Date('2027-01-29T00:00:01+01:00')) === 12`

- [ ] **Step 4: Run full verification suite**

Run (from `nit7er-academy/`):
```powershell
Set-Location "nit7er-academy"; node scripts/test-cohort-lifecycle.mjs; if ($LASTEXITCODE -eq 0) { node scripts/test-geo-apis.mjs }; if ($LASTEXITCODE -eq 0) { node scripts/test-schema-graph.js }; if ($LASTEXITCODE -eq 0) { node scripts/test-llms-endpoints.js }; if ($LASTEXITCODE -eq 0) { node scripts/verify-links.js }; if ($LASTEXITCODE -eq 0) { npm run lint }; if ($LASTEXITCODE -eq 0) { npm run build }
```
Expected: ALL 5 Node verification scripts PASS, `npm run lint` exits 0 with zero errors, and `npm run build` compiles cleanly with Next.js 16 `cacheComponents: true` (including `/programs/creative-tech/ai-optimized-programming`).

- [ ] **Step 5: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/app/api/geo-context/route.ts src/app/api/curriculum/route.ts public/llms.txt public/llms-full.txt scripts/generate-llms-full.mjs scripts/test-geo-apis.mjs; if ($LASTEXITCODE -eq 0) { git commit -m "feat(geo): sync headless APIs, llms discovery specs, and verification scripts for Jan cohort & SWE-100" }
```
