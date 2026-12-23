import React, { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getPortalAuthContext } from '@/lib/portal/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { PortalSetupGuide } from '@/components/portal/PortalSetupGuide';
import { StudentPortalClient } from '@/components/portal/StudentPortalClient';
import type {
  PortalAnnouncement,
  PortalAssignment,
  PortalClassSession,
  PortalProfile,
  PortalSubmission,
} from '@/lib/portal/types';

async function StudentPortalGate() {
  const ctx = await getPortalAuthContext();

  if (!ctx.configured) {
    return <PortalSetupGuide />;
  }

  if (!ctx.user) {
    redirect('/portal/login');
  }

  const fallbackProfile: PortalProfile = ctx.profile ?? {
    id: ctx.user.id,
    email: ctx.user.email || '',
    full_name:
      typeof ctx.user.user_metadata?.full_name === 'string'
        ? ctx.user.user_metadata.full_name
        : ctx.user.email?.split('@')[0] || 'Student',
    phone: null,
    role: 'student',
    vetted: false,
    cohort_label: '2026/2027 Cohort',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  // Unvetted students strictly see locked verification state with zero LMS data queried
  if (!ctx.isVetted) {
    return (
      <StudentPortalClient
        profile={fallbackProfile}
        isAdmin={false}
        isVetted={false}
        enrollments={[]}
        sessions={[]}
        assignments={[]}
        submissions={[]}
        announcements={[]}
      />
    );
  }

  const supabase = await createSupabaseServerClient();
  const db = createSupabaseAdminClient() ?? supabase;
  const enrolledCodes = ctx.enrollments.map((e) => e.program_code);

  let sessions: PortalClassSession[] = [];
  let assignments: PortalAssignment[] = [];
  let submissions: PortalSubmission[] = [];
  let announcements: PortalAnnouncement[] = [];

  if (ctx.isAdmin) {
    const [sessRes, assignRes, subRes, annRes] = await Promise.all([
      db.from('portal_class_sessions').select('*').order('scheduled_at', { ascending: false }),
      db.from('portal_assignments').select('*').order('due_at', { ascending: true }),
      db.from('portal_submissions').select('*').eq('user_id', ctx.user.id),
      db
        .from('portal_announcements')
        .select('*')
        .order('pinned', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

    sessions = (sessRes.data as PortalClassSession[] | null) ?? [];
    assignments = (assignRes.data as PortalAssignment[] | null) ?? [];
    submissions = (subRes.data as PortalSubmission[] | null) ?? [];
    announcements = (annRes.data as PortalAnnouncement[] | null) ?? [];
  } else if (enrolledCodes.length > 0) {
    const [sessRes, assignRes, subRes, annRes] = await Promise.all([
      db
        .from('portal_class_sessions')
        .select('*')
        .in('program_code', enrolledCodes)
        .order('scheduled_at', { ascending: false }),
      db
        .from('portal_assignments')
        .select('*')
        .in('program_code', enrolledCodes)
        .order('due_at', { ascending: true }),
      db.from('portal_submissions').select('*').eq('user_id', ctx.user.id),
      db
        .from('portal_announcements')
        .select('*')
        .or(`program_code.is.null,program_code.in.(${enrolledCodes.join(',')})`)
        .order('pinned', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

    sessions = (sessRes.data as PortalClassSession[] | null) ?? [];
    assignments = (assignRes.data as PortalAssignment[] | null) ?? [];
    submissions = (subRes.data as PortalSubmission[] | null) ?? [];
    announcements = (annRes.data as PortalAnnouncement[] | null) ?? [];
  } else {
    const annRes = await db
      .from('portal_announcements')
      .select('*')
      .is('program_code', null)
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: false });
    announcements = (annRes.data as PortalAnnouncement[] | null) ?? [];
  }

  return (
    <StudentPortalClient
      profile={fallbackProfile}
      isAdmin={ctx.isAdmin}
      isVetted={ctx.isVetted}
      enrollments={ctx.enrollments}
      sessions={sessions}
      assignments={assignments}
      submissions={submissions}
      announcements={announcements}
    />
  );
}

export default function StudentPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center font-mono text-xs text-[#64748B]">
          LOADING STUDENT PORTAL WORKSPACE...
        </div>
      }
    >
      <StudentPortalGate />
    </Suspense>
  );
}
