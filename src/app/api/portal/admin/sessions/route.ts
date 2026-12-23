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
    title?: string;
    meetingUrl?: string;
    recordingUrl?: string;
    scheduledAt?: string;
    durationMinutes?: number;
    isLive?: boolean;
    notes?: string;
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

  const titleCheck = validateTextLength(
    body.title,
    PORTAL_LIMITS.MAX_TITLE_LENGTH,
    'Session title',
    { required: true }
  );
  if (!titleCheck.ok) {
    return NextResponse.json({ error: titleCheck.error }, { status: 400 });
  }

  const meetingCheck = validateHttpUrl(body.meetingUrl, {
    required: true,
    label: 'Online class link',
  });
  if (!meetingCheck.ok) {
    return NextResponse.json({ error: meetingCheck.error }, { status: 400 });
  }

  const recordingCheck = validateHttpUrl(body.recordingUrl, {
    required: false,
    label: 'Recording URL',
  });
  if (!recordingCheck.ok) {
    return NextResponse.json({ error: recordingCheck.error }, { status: 400 });
  }

  const notesCheck = validateTextLength(
    body.notes,
    PORTAL_LIMITS.MAX_NOTES_LENGTH,
    'Session notes',
    { required: false }
  );
  if (!notesCheck.ok) {
    return NextResponse.json({ error: notesCheck.error }, { status: 400 });
  }

  const parsedDate = body.scheduledAt ? new Date(body.scheduledAt) : new Date();
  if (Number.isNaN(parsedDate.getTime())) {
    return NextResponse.json({ error: 'Invalid scheduled date/time.' }, { status: 400 });
  }

  const duration = Math.min(480, Math.max(15, Number(body.durationMinutes) || 90));

  const { data: session, error } = await auth.db
    .from('portal_class_sessions')
    .insert({
      program_code: programCode,
      title: titleCheck.value,
      meeting_url: meetingCheck.value,
      recording_url: recordingCheck.value || null,
      scheduled_at: parsedDate.toISOString(),
      duration_minutes: Math.round(duration),
      is_live: Boolean(body.isLive),
      notes: notesCheck.value || null,
      created_by: auth.user.id,
    })
    .select('*')
    .single();

  if (error || !session) {
    return NextResponse.json(
      { error: error?.message || 'Failed to create online class session.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ session });
}
