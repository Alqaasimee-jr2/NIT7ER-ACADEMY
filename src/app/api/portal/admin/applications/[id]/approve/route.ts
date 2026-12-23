import { NextResponse } from 'next/server';
import { COHORT_SCHEDULE, FACULTIES } from '@/data/academyData';
import { requirePortalAdmin } from '@/lib/portal/auth';

const VALID_PROGRAM_CODES = new Set(
  FACULTIES.flatMap((f) => f.programs.map((p) => p.code))
);

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePortalAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  let body: { action?: 'approve' | 'reject'; programCode?: string } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const { data: app, error: fetchErr } = await auth.db
    .from('portal_applications')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (fetchErr || !app) {
    return NextResponse.json({ error: 'Application not found.' }, { status: 404 });
  }

  if (body.action === 'reject') {
    const { error: rejErr } = await auth.db
      .from('portal_applications')
      .update({ status: 'rejected' })
      .eq('id', id);

    if (rejErr) {
      return NextResponse.json({ error: rejErr.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, status: 'rejected' });
  }

  const chosenCode = (body.programCode || app.program_code || '').trim().toUpperCase();
  if (!chosenCode || !VALID_PROGRAM_CODES.has(chosenCode)) {
    return NextResponse.json(
      { error: 'Please select a valid program track code before approving.' },
      { status: 400 }
    );
  }

  const normalizedEmail = String(app.email || '').trim().toLowerCase();

  // Merge programCode into portal_preapproved_emails
  const { data: existingPre } = await auth.db
    .from('portal_preapproved_emails')
    .select('*')
    .eq('email', normalizedEmail)
    .maybeSingle();

  const mergedCodes = Array.from(
    new Set([...(existingPre?.program_codes || []), chosenCode])
  );

  const { error: preErr } = await auth.db
    .from('portal_preapproved_emails')
    .upsert(
      {
        email: normalizedEmail,
        full_name: app.full_name,
        program_codes: mergedCodes,
        role: existingPre?.role || 'student',
        cohort_label: COHORT_SCHEDULE.cohortLabel,
        created_by: auth.user.id,
      },
      { onConflict: 'email' }
    );

  if (preErr) {
    return NextResponse.json({ error: preErr.message }, { status: 500 });
  }

  // If the student already signed up for a portal account, vet & enroll them immediately
  const { data: existingProfile } = await auth.db
    .from('portal_profiles')
    .select('id')
    .eq('email', normalizedEmail)
    .maybeSingle();

  if (existingProfile?.id) {
    await auth.db
      .from('portal_profiles')
      .update({ vetted: true, updated_at: new Date().toISOString() })
      .eq('id', existingProfile.id);

    await auth.db.from('portal_enrollments').upsert(
      {
        user_id: existingProfile.id,
        program_code: chosenCode,
        cohort_label: COHORT_SCHEDULE.cohortLabel,
        status: 'active',
      },
      { onConflict: 'user_id,program_code' }
    );
  }

  const { error: statusErr } = await auth.db
    .from('portal_applications')
    .update({ status: 'approved', program_code: chosenCode })
    .eq('id', id);

  if (statusErr) {
    return NextResponse.json({ error: statusErr.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    status: 'approved',
    programCode: chosenCode,
    autoActivatedAccount: Boolean(existingProfile?.id),
  });
}
