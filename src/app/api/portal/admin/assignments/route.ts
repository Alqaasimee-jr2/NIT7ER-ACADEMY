import { NextResponse } from 'next/server';
import { FACULTIES } from '@/data/academyData';
import { requirePortalAdmin } from '@/lib/portal/auth';
import {
  PORTAL_LIMITS,
  validateHttpUrl,
  validateTextLength,
} from '@/lib/portal/limits';

const VALID_CODES = new Set(FACULTIES.flatMap((f) => f.programs.map((p) => p.code)));

export async function POST(request: Request) {
  const auth = await requirePortalAdmin();
  if (!auth.ok) return auth.response;

  let body: {
    programCode?: string;
    type?: 'homework' | 'project';
    title?: string;
    instructions?: string;
    resourceUrl?: string;
    dueAt?: string;
    maxScore?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const programCode = String(body.programCode || '').trim().toUpperCase();
  if (!VALID_CODES.has(programCode)) {
    return NextResponse.json({ error: 'Invalid program track code.' }, { status: 400 });
  }

  const type = body.type === 'project' ? 'project' : 'homework';

  const titleCheck = validateTextLength(
    body.title,
    PORTAL_LIMITS.MAX_TITLE_LENGTH,
    'Assignment title',
    { required: true }
  );
  if (!titleCheck.ok) {
    return NextResponse.json({ error: titleCheck.error }, { status: 400 });
  }

  const instructionsCheck = validateTextLength(
    body.instructions,
    PORTAL_LIMITS.MAX_BODY_LENGTH,
    'Instructions',
    { required: true }
  );
  if (!instructionsCheck.ok) {
    return NextResponse.json({ error: instructionsCheck.error }, { status: 400 });
  }

  const resourceCheck = validateHttpUrl(body.resourceUrl, {
    required: false,
    label: 'Resource URL',
  });
  if (!resourceCheck.ok) {
    return NextResponse.json({ error: resourceCheck.error }, { status: 400 });
  }

  let dueIso: string | null = null;
  if (body.dueAt) {
    const parsed = new Date(body.dueAt);
    if (Number.isNaN(parsed.getTime())) {
      return NextResponse.json({ error: 'Invalid due date/time.' }, { status: 400 });
    }
    dueIso = parsed.toISOString();
  }

  const maxScore = Math.min(1000, Math.max(1, Math.round(Number(body.maxScore) || 100)));

  const { data: assignment, error } = await auth.db
    .from('portal_assignments')
    .insert({
      program_code: programCode,
      type,
      title: titleCheck.value,
      instructions: instructionsCheck.value,
      resource_url: resourceCheck.value || null,
      due_at: dueIso,
      max_score: maxScore,
      created_by: auth.user.id,
    })
    .select('*')
    .single();

  if (error || !assignment) {
    return NextResponse.json(
      { error: error?.message || 'Failed to create assignment.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ assignment });
}
