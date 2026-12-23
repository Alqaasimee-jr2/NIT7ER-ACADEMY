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
