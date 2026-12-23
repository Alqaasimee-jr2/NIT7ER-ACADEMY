import { NextResponse } from 'next/server';
import { COHORT_SCHEDULE, FACULTIES } from '@/data/academyData';
import { requirePortalAdmin } from '@/lib/portal/auth';
import { validatePaymentInput } from '@/lib/portal/limits';
import { isOwnerAdminEmail } from '@/lib/supabase/config';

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
    programCodes?: string[];
    preapproveId?: string;
    userId?: string;
    vetted?: boolean;
    paymentStatus?: string;
    amountPaidNgn?: number | string;
    paymentNote?: string;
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
    if (isOwnerAdminEmail(email)) {
      return NextResponse.json(
        { error: 'The Owner Admin account is managed separately and cannot be enrolled as a student.' },
        { status: 400 }
      );
    }

    const codes = sanitizeCodes(body.programCodes);
    if (codes.length === 0) {
      return NextResponse.json(
        { error: 'Please select at least one program track for this student.' },
        { status: 400 }
      );
    }

    const payment = validatePaymentInput({
      paymentStatus: body.paymentStatus,
      amountPaidNgn: body.amountPaidNgn,
      paymentNote: body.paymentNote,
    });
    if (!payment.ok) {
      return NextResponse.json({ error: payment.error }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const paidAt =
      payment.paymentStatus === 'paid' ||
      payment.paymentStatus === 'partial' ||
      payment.paymentStatus === 'scholarship'
        ? nowIso
        : null;

    const { data: preRow, error: preErr } = await auth.db
      .from('portal_preapproved_emails')
      .upsert(
        {
          email,
          full_name: body.fullName ? String(body.fullName).trim() : null,
          program_codes: codes,
          role: 'student',
          cohort_label: COHORT_SCHEDULE.cohortLabel,
          payment_status: payment.paymentStatus,
          amount_paid_ngn: payment.amountPaidNgn,
          payment_note: payment.paymentNote,
          created_by: auth.user.id,
        },
        { onConflict: 'email' }
      )
      .select('*')
      .single();

    if (preErr) {
      return NextResponse.json({ error: preErr.message }, { status: 500 });
    }

    // If student already signed up, auto-vet & assign enrollments + payment status immediately
    const { data: existingProfile } = await auth.db
      .from('portal_profiles')
      .select('id, role')
      .eq('email', email)
      .maybeSingle();

    if (existingProfile?.id && existingProfile.role !== 'admin') {
      await auth.db
        .from('portal_profiles')
        .update({ vetted: true, role: 'student', updated_at: nowIso })
        .eq('id', existingProfile.id);

      for (const code of codes) {
        await auth.db.from('portal_enrollments').upsert(
          {
            user_id: existingProfile.id,
            program_code: code,
            cohort_label: COHORT_SCHEDULE.cohortLabel,
            status: 'active',
            payment_status: payment.paymentStatus,
            amount_paid_ngn: payment.amountPaidNgn,
            payment_note: payment.paymentNote,
            paid_at: paidAt,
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

    const { data: existingPre } = await auth.db
      .from('portal_preapproved_emails')
      .select('email')
      .eq('id', preapproveId)
      .maybeSingle();

    if (existingPre && isOwnerAdminEmail(existingPre.email)) {
      return NextResponse.json(
        { error: 'The Owner Admin bootstrap entry cannot be removed here.' },
        { status: 400 }
      );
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

    // Protect owner admin account from student roster edits
    const { data: targetProfile } = await auth.db
      .from('portal_profiles')
      .select('id, email, role')
      .eq('id', userId)
      .maybeSingle();

    if (!targetProfile) {
      return NextResponse.json({ error: 'Student profile not found.' }, { status: 404 });
    }

    if (
      userId === auth.user.id ||
      targetProfile.role === 'admin' ||
      isOwnerAdminEmail(targetProfile.email)
    ) {
      return NextResponse.json(
        { error: 'The Owner Admin account is locked and cannot be edited as a student.' },
        { status: 400 }
      );
    }

    const vetted = Boolean(body.vetted);
    const codes = sanitizeCodes(body.programCodes);

    const payment = validatePaymentInput({
      paymentStatus: body.paymentStatus,
      amountPaidNgn: body.amountPaidNgn,
      paymentNote: body.paymentNote,
    });
    if (!payment.ok) {
      return NextResponse.json({ error: payment.error }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const { error: profErr } = await auth.db
      .from('portal_profiles')
      .update({
        vetted,
        role: 'student',
        updated_at: nowIso,
      })
      .eq('id', userId);

    if (profErr) {
      return NextResponse.json({ error: profErr.message }, { status: 500 });
    }

    const { data: currentEnrollments } = await auth.db
      .from('portal_enrollments')
      .select('program_code, paid_at')
      .eq('user_id', userId);

    const existingPaidAtByCode = new Map<string, string | null>(
      (currentEnrollments || []).map(
        (e: { program_code: string; paid_at: string | null }) => [e.program_code, e.paid_at]
      )
    );
    const targetSet = new Set(codes);

    const isPaidLike =
      payment.paymentStatus === 'paid' ||
      payment.paymentStatus === 'partial' ||
      payment.paymentStatus === 'scholarship';

    for (const code of codes) {
      const existingPaidAt = existingPaidAtByCode.get(code) ?? null;
      await auth.db.from('portal_enrollments').upsert(
        {
          user_id: userId,
          program_code: code,
          cohort_label: COHORT_SCHEDULE.cohortLabel,
          status: 'active',
          payment_status: payment.paymentStatus,
          amount_paid_ngn: payment.amountPaidNgn,
          payment_note: payment.paymentNote,
          paid_at: isPaidLike ? existingPaidAt || nowIso : null,
        },
        { onConflict: 'user_id,program_code' }
      );
    }

    for (const oldCode of existingPaidAtByCode.keys()) {
      if (!targetSet.has(oldCode)) {
        await auth.db
          .from('portal_enrollments')
          .update({ status: 'revoked' })
          .eq('user_id', userId)
          .eq('program_code', oldCode);
      }
    }

    const { data: updatedEnrollments } = await auth.db
      .from('portal_enrollments')
      .select('*')
      .eq('user_id', userId);

    return NextResponse.json({
      ok: true,
      vetted,
      role: 'student',
      programCodes: codes,
      enrollments: updatedEnrollments ?? [],
    });
  }

  return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
}
