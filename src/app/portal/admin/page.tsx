import React, { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getPortalAuthContext } from '@/lib/portal/auth';
import { isOwnerAdminEmail } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { PortalSetupGuide } from '@/components/portal/PortalSetupGuide';
import { AdminConsoleClient } from '@/components/portal/AdminConsoleClient';
import type {
  PortalAnnouncement,
  PortalApplication,
  PortalAssignment,
  PortalClassSession,
  PortalEnrollment,
  PortalPreapprovedEmail,
  PortalProfile,
  PortalSubmission,
} from '@/lib/portal/types';

async function AdminConsoleGate() {
  const ctx = await getPortalAuthContext();

  if (!ctx.configured) {
    return <PortalSetupGuide />;
  }

  if (!ctx.user) {
    redirect('/portal/login?next=/portal/admin');
  }

  if (!ctx.isAdmin || !ctx.profile || !isOwnerAdminEmail(ctx.user.email)) {
    redirect('/portal');
  }

  const supabase = await createSupabaseServerClient();
  const db = createSupabaseAdminClient() ?? supabase;

  const [
    appsRes,
    profilesRes,
    enrollRes,
    preRes,
    sessRes,
    assignRes,
    annRes,
    subRes,
  ] = await Promise.all([
    db.from('portal_applications').select('*').order('created_at', { ascending: false }),
    db.from('portal_profiles').select('*').order('created_at', { ascending: false }),
    db.from('portal_enrollments').select('*'),
    db
      .from('portal_preapproved_emails')
      .select('*')
      .order('created_at', { ascending: false }),
    db
      .from('portal_class_sessions')
      .select('*')
      .order('scheduled_at', { ascending: false }),
    db
      .from('portal_assignments')
      .select('*')
      .order('created_at', { ascending: false }),
    db
      .from('portal_announcements')
      .select('*')
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: false }),
    db
      .from('portal_submissions')
      .select('*')
      .order('submitted_at', { ascending: false }),
  ]);

  const allProfiles = (profilesRes.data as PortalProfile[] | null) ?? [];
  const allEnrollments = (enrollRes.data as PortalEnrollment[] | null) ?? [];
  const allPreapproved = (preRes.data as PortalPreapprovedEmail[] | null) ?? [];

  const adminUserIds = new Set(
    allProfiles
      .filter((p) => p.role === 'admin' || isOwnerAdminEmail(p.email))
      .map((p) => p.id)
  );

  const studentProfiles = allProfiles.filter((p) => !adminUserIds.has(p.id));
  const studentEnrollments = allEnrollments.filter((e) => !adminUserIds.has(e.user_id));
  const studentPreapproved = allPreapproved.filter(
    (pre) => pre.role !== 'admin' && !isOwnerAdminEmail(pre.email)
  );

  return (
    <AdminConsoleClient
      adminProfile={ctx.profile}
      applications={(appsRes.data as PortalApplication[] | null) ?? []}
      profiles={studentProfiles}
      enrollments={studentEnrollments}
      preapproved={studentPreapproved}
      sessions={(sessRes.data as PortalClassSession[] | null) ?? []}
      assignments={(assignRes.data as PortalAssignment[] | null) ?? []}
      announcements={(annRes.data as PortalAnnouncement[] | null) ?? []}
      submissions={(subRes.data as PortalSubmission[] | null) ?? []}
    />
  );
}

export default function PortalAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
          <div className="flex flex-col items-center gap-3">
            <div className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#12345B] animate-spin" />
            <span className="text-[13px] text-slate-400">Loading admin console...</span>
          </div>
        </div>
      }
    >
      <AdminConsoleGate />
    </Suspense>
  );
}
