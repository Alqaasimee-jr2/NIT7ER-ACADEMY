import { NextResponse } from 'next/server';
import { requirePortalAdmin } from '@/lib/portal/auth';
import {
  PORTAL_LIMITS,
  validateGradeScore,
  validateTextLength,
} from '@/lib/portal/limits';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePortalAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: {
    score?: number | null;
    status?: 'reviewed' | 'needs_revision' | 'submitted';
    feedback?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const { data: existing, error: fetchErr } = await auth.db
    .from('portal_submissions')
    .select('id, assignment_id')
    .eq('id', id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
  }

  const { data: assignment } = await auth.db
    .from('portal_assignments')
    .select('max_score')
    .eq('id', existing.assignment_id)
    .maybeSingle();

  const maxScore = assignment?.max_score ?? 100;

  let normalizedScore: number | null = null;
  if (body.score !== null && body.score !== undefined && String(body.score) !== '') {
    const numScore = Number(body.score);
    const scoreCheck = validateGradeScore(numScore, maxScore);
    if (!scoreCheck.ok) {
      return NextResponse.json({ error: scoreCheck.error }, { status: 400 });
    }
    normalizedScore = numScore;
  }

  const feedbackCheck = validateTextLength(
    body.feedback,
    PORTAL_LIMITS.MAX_FEEDBACK_LENGTH,
    'Director feedback',
    { required: false }
  );
  if (!feedbackCheck.ok) {
    return NextResponse.json({ error: feedbackCheck.error }, { status: 400 });
  }

  const status =
    body.status === 'needs_revision'
      ? 'needs_revision'
      : body.status === 'submitted'
        ? 'submitted'
        : 'reviewed';

  const { data: updated, error: updErr } = await auth.db
    .from('portal_submissions')
    .update({
      score: normalizedScore,
      status,
      feedback: feedbackCheck.value || null,
      graded_at: new Date().toISOString(),
      graded_by: auth.user.id,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (updErr || !updated) {
    return NextResponse.json(
      { error: updErr?.message || 'Failed to save grade.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ submission: updated });
}
