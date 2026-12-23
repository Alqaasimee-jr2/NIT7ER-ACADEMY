import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isOwnerAdminEmail, isSupabaseConfigured } from '@/lib/supabase/config';
import type { PortalEnrollment, PortalProfile } from '@/lib/portal/types';

export interface PortalAuthContext {
  configured: boolean;
  user: User | null;
  profile: PortalProfile | null;
  enrollments: PortalEnrollment[];
  isAdmin: boolean;
  isVetted: boolean;
}

export async function getPortalAuthContext(): Promise<PortalAuthContext> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      user: null,
      profile: null,
      enrollments: [],
      isAdmin: false,
      isVetted: false,
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      configured: true,
      user: null,
      profile: null,
      enrollments: [],
      isAdmin: false,
      isVetted: false,
    };
  }

  const adminClient = createSupabaseAdminClient();
  const reader = adminClient ?? supabase;

  const { data: profileData } = await reader
    .from('portal_profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  let profile = (profileData as PortalProfile | null) ?? null;

  // Bootstrap owner admin elevation ONLY for the locked owner email when service-role key is present
  if (
    adminClient &&
    user.email &&
    isOwnerAdminEmail(user.email) &&
    (!profile || profile.role !== 'admin' || !profile.vetted)
  ) {
    const normalizedEmail = user.email.trim().toLowerCase();
    const { data: upserted } = await adminClient
      .from('portal_profiles')
      .upsert(
        {
          id: user.id,
          email: normalizedEmail,
          full_name:
            profile?.full_name ||
            (typeof user.user_metadata?.full_name === 'string'
              ? user.user_metadata.full_name
              : normalizedEmail.split('@')[0]),
          role: 'admin',
          vetted: true,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (upserted) {
      profile = upserted as PortalProfile;
    }
  }

  const isAdmin = Boolean(
    profile?.role === 'admin' && isOwnerAdminEmail(user.email)
  );
  const isVetted = Boolean(isAdmin || profile?.vetted);

  // Owner Admin is strictly admin-only and never enrolled as a student
  let enrollments: PortalEnrollment[] = [];
  if (!isAdmin) {
    const { data: enrollmentRows } = await reader
      .from('portal_enrollments')
      .select('*')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .order('enrolled_at', { ascending: true });
    enrollments = (enrollmentRows as PortalEnrollment[] | null) ?? [];
  }

  return {
    configured: true,
    user,
    profile,
    enrollments,
    isAdmin,
    isVetted,
  };
}

export async function requirePortalAdmin() {
  if (!isSupabaseConfigured()) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Supabase portal environment is not configured.' },
        { status: 503 }
      ),
    };
  }

  const ctx = await getPortalAuthContext();
  if (!ctx.user) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Authentication required.' },
        { status: 401 }
      ),
    };
  }

  if (!ctx.isAdmin || !ctx.profile || !isOwnerAdminEmail(ctx.user.email)) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Owner Admin privileges required.' },
        { status: 403 }
      ),
    };
  }

  const supabase = await createSupabaseServerClient();
  const db = createSupabaseAdminClient() ?? supabase;

  return {
    ok: true as const,
    user: ctx.user,
    profile: ctx.profile,
    db,
    supabase,
  };
}
