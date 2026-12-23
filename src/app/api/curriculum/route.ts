import { NextResponse } from 'next/server';
import { getCohortSnapshot } from '@/data/academyData';

export async function GET() {
  const snapshot = getCohortSnapshot(new Date());

  const curriculumData = {
    institution: 'NIT7ER Academy',
    version: '2026.2',
    registrationOpen: snapshot.registrationOpen,
    cohortSchedule: {
      ...snapshot.schedule,
      deadlineIso: snapshot.deadlineIso,
    },
    totalFaculties: snapshot.publicFaculties.length,
    totalPrograms: snapshot.totalPublicPrograms,
    faculties: snapshot.publicFaculties.map((faculty) => ({
      id: faculty.id,
      number: faculty.number,
      title: faculty.title,
      subtitle: faculty.subtitle,
      tagline: faculty.tagline,
      duration: faculty.duration,
      format: faculty.format,
      programs: faculty.programs.map((prog) => ({
        id: prog.id,
        code: prog.code,
        title: prog.title,
        tagline: prog.tagline,
        duration: prog.duration,
        level: prog.level,
        format: prog.format,
        targetAudience: prog.targetAudience,
        description: prog.description,
        trialOnly: Boolean(prog.trialOnly),
        tuitionOverride: prog.tuitionOverride ?? null,
        learningOutcomes: prog.learningOutcomes,
        modulesCount: prog.modules.length,
        modules: prog.modules.map((m, idx) => ({
          moduleNumber: idx + 1,
          title: m.title,
          description: m.desc,
          topics: m.topics,
        })),
        capstoneProject: {
          title: prog.capstoneProject.title,
          description: prog.capstoneProject.description,
          deliverable: prog.capstoneProject.deliverable,
        },
        weeklyPhases: prog.weeklyPhases || [],
      })),
    })),
  };

  return NextResponse.json(curriculumData, {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
