import React, { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getPortalAuthContext } from '@/lib/portal/auth';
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

  if (!ctx.isAdmin || !ctx.profile) {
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

  return (
    <AdminConsoleClient
      adminProfile={ctx.profile}
      applications={(appsRes.data as PortalApplication[] | null) ?? []}
      profiles={(profilesRes.data as PortalProfile[] | null) ?? []}
      enrollments={(enrollRes.data as PortalEnrollment[] | null) ?? []}
      preapproved={(preRes.data as PortalPreapprovedEmail[] | null) ?? []}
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
        <div className="py-20 text-center font-mono text-xs text-[#64748B]">
          LOADING DIRECTOR ADMIN CONSOLE...
        </div>
      }
    >
      <AdminConsoleGate />
    </Suspense>
  );
}
