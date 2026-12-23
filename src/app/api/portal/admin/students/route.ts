import { NextResponse } from 'next/server';
import { COHORT_SCHEDULE, FACULTIES } from '@/data/academyData';
import { requirePortalAdmin } from '@/lib/portal/auth';

const VALID_PROGRAM_CODES = new Set(
  FACULTIES.flatMap((f) => f.programs.map((p) => p.code))
);

function sanitizeCodes(codes: unknown): string[] {
  if (!Array.isArray(codes)) return [];
  return Array.from(
    new Set(
      codes
        .map((c) => String(c || '').trim().toUpperCase())
        .filter((c) => VALID_PROGRAM_CODES.has(c))
    )
  );
}

export async function POST(request: Request) {
  const auth = await requirePortalAdmin();
  if (!auth.ok) return auth.response;

  let body: {
    action?: 'preapprove' | 'delete_preapprove' | 'update_student';
    email?: string;
    fullName?: string;
    role?: 'student' | 'admin';
    programCodes?: string[];
    preapproveId?: string;
    userId?: string;
    vetted?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  if (body.action === 'preapprove') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }
    const codes = sanitizeCodes(body.programCodes);
    const role = body.role === 'admin' ? 'admin' : 'student';

    const { data: preRow, error: preErr } = await auth.db
      .from('portal_preapproved_emails')
      .upsert(
        {
          email,
          full_name: body.fullName ? String(body.fullName).trim() : null,
          program_codes: codes,
          role,
          cohort_label: COHORT_SCHEDULE.cohortLabel,
          created_by: auth.user.id,
        },
        { onConflict: 'email' }
      )
      .select('*')
      .single();

    if (preErr) {
      return NextResponse.json({ error: preErr.message }, { status: 500 });
    }

    // If user already exists, auto-vet & assign enrollments immediately
    const { data: existingProfile } = await auth.db
      .from('portal_profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existingProfile?.id) {
      await auth.db
        .from('portal_profiles')
        .update({ vetted: true, role, updated_at: new Date().toISOString() })
        .eq('id', existingProfile.id);

      for (const code of codes) {
        await auth.db.from('portal_enrollments').upsert(
          {
            user_id: existingProfile.id,
            program_code: code,
            cohort_label: COHORT_SCHEDULE.cohortLabel,
            status: 'active',
          },
          { onConflict: 'user_id,program_code' }
        );
      }
    }

    return NextResponse.json({
      ok: true,
      preapproved: preRow,
      autoActivatedAccount: Boolean(existingProfile?.id),
    });
  }

  if (body.action === 'delete_preapprove') {
    const preapproveId = String(body.preapproveId || '').trim();
    if (!preapproveId) {
      return NextResponse.json({ error: 'Missing preapproveId.' }, { status: 400 });
    }
    const { error } = await auth.db
      .from('portal_preapproved_emails')
      .delete()
      .eq('id', preapproveId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'update_student') {
    const userId = String(body.userId || '').trim();
    if (!userId) {
      return NextResponse.json({ error: 'Missing userId.' }, { status: 400 });
    }

    const role = body.role === 'admin' ? 'admin' : 'student';
    const vetted = role === 'admin' ? true : Boolean(body.vetted);
    const codes = sanitizeCodes(body.programCodes);

    // Guard against removing your own admin access accidentally
    if (userId === auth.user.id && role !== 'admin') {
      return NextResponse.json(
        { error: 'You cannot revoke your own Director Admin role.' },
        { status: 400 }
      );
    }

    const { error: profErr } = await auth.db
      .from('portal_profiles')
      .update({
        vetted,
        role,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (profErr) {
      return NextResponse.json({ error: profErr.message }, { status: 500 });
    }

    // Sync active enrollments
    const { data: currentEnrollments } = await auth.db
      .from('portal_enrollments')
      .select('program_code')
      .eq('user_id', userId);

    const existingSet = new Set(
      (currentEnrollments || []).map((e: { program_code: string }) => e.program_code)
    );
    const targetSet = new Set(codes);

    for (const code of codes) {
      await auth.db.from('portal_enrollments').upsert(
        {
          user_id: userId,
          program_code: code,
          cohort_label: COHORT_SCHEDULE.cohortLabel,
          status: 'active',
        },
        { onConflict: 'user_id,program_code' }
      );
    }

    for (const oldCode of existingSet) {
      if (!targetSet.has(oldCode)) {
        await auth.db
          .from('portal_enrollments')
          .update({ status: 'revoked' })
          .eq('user_id', userId)
          .eq('program_code', oldCode);
      }
    }

    return NextResponse.json({ ok: true, vetted, role, programCodes: codes });
  }

  return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
}
