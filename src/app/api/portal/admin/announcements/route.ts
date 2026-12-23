import { NextResponse } from 'next/server';
import { FACULTIES } from '@/data/academyData';
import { requirePortalAdmin } from '@/lib/portal/auth';
import { PORTAL_LIMITS, validateTextLength } from '@/lib/portal/limits';

const VALID_CODES = new Set(FACULTIES.flatMap((f) => f.programs.map((p) => p.code)));

export async function POST(request: Request) {
  const auth = await requirePortalAdmin();
  if (!auth.ok) return auth.response;

  let body: {
    programCode?: string | null;
    title?: string;
    body?: string;
    pinned?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const rawCode = (body.programCode || '').trim().toUpperCase();
  const programCode = rawCode && rawCode !== 'ALL' ? rawCode : null;
  if (programCode && !VALID_CODES.has(programCode)) {
    return NextResponse.json({ error: 'Invalid program track code.' }, { status: 400 });
  }

  const titleCheck = validateTextLength(
    body.title,
    PORTAL_LIMITS.MAX_TITLE_LENGTH,
    'Announcement title',
    { required: true }
  );
  if (!titleCheck.ok) {
    return NextResponse.json({ error: titleCheck.error }, { status: 400 });
  }

  const bodyCheck = validateTextLength(
    body.body,
    PORTAL_LIMITS.MAX_BODY_LENGTH,
    'Announcement body',
    { required: true }
  );
  if (!bodyCheck.ok) {
    return NextResponse.json({ error: bodyCheck.error }, { status: 400 });
  }

  const { data: announcement, error } = await auth.db
    .from('portal_announcements')
    .insert({
      program_code: programCode,
      title: titleCheck.value,
      body: bodyCheck.value,
      pinned: Boolean(body.pinned),
      created_by: auth.user.id,
    })
    .select('*')
    .single();

  if (error || !announcement) {
    return NextResponse.json(
      { error: error?.message || 'Failed to publish announcement.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ announcement });
}
