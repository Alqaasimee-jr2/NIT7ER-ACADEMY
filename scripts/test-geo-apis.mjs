import {
  COHORT_SCHEDULE,
  FACULTIES,
  FOUNDER_INFO,
  STUDIO_TEAM,
  getPublicProgramCount,
} from '../src/data/academyData.ts';

console.log('Testing data structures for headless geo APIs...');

if (!FACULTIES || FACULTIES.length !== 4) {
  console.error('FAIL: Expected 4 faculties, found ' + (FACULTIES ? FACULTIES.length : 0));
  process.exit(1);
}

if (!FOUNDER_INFO || !FOUNDER_INFO.name || !FOUNDER_INFO.studioUrl) {
  console.error('FAIL: Founder info missing or incomplete');
  process.exit(1);
}

if (!STUDIO_TEAM || STUDIO_TEAM.length < 3) {
  console.error('FAIL: Studio team missing or incomplete');
  process.exit(1);
}

if (!COHORT_SCHEDULE || !COHORT_SCHEDULE.registrationDeadlineIso) {
  console.error('FAIL: COHORT_SCHEDULE missing or incomplete');
  process.exit(1);
}

const totalTracks = FACULTIES.reduce((acc, f) => acc + f.programs.length, 0);
if (totalTracks !== 13) {
  console.error('FAIL: Expected 13 internal tracks (12 core + SWE-100 trial), found ' + totalTracks);
  process.exit(1);
}

const openPublicTracks = getPublicProgramCount(new Date('2027-01-25T12:00:00+01:00'));
if (openPublicTracks !== 13) {
  console.error('FAIL: Expected 13 public tracks during Jan registration window, found ' + openPublicTracks);
  process.exit(1);
}

const closedPublicTracks = getPublicProgramCount(new Date('2027-01-29T00:00:01+01:00'));
if (closedPublicTracks !== 12) {
  console.error('FAIL: Expected 12 public tracks after Jan 28 sunset, found ' + closedPublicTracks);
  process.exit(1);
}

console.log(
  'PASS: All ' +
    totalTracks +
    ' tracks verified (13 public during window -> 12 core tracks after Jan 28 sunset).'
);
