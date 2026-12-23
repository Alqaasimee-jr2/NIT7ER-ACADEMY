import { NextResponse } from 'next/server';
import { requirePortalAdmin } from '@/lib/portal/auth';
import { validateHttpUrl } from '@/lib/portal/limits';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePortalAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: { isLive?: boolean; recordingUrl?: string | null };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.isLive === 'boolean') {
    updates.is_live = body.isLive;
  }
  if (body.recordingUrl !== undefined) {
    const recCheck = validateHttpUrl(body.recordingUrl, {
      required: false,
      label: 'Recording URL',
    });
    if (!recCheck.ok) {
      return NextResponse.json({ error: recCheck.error }, { status: 400 });
    }
    updates.recording_url = recCheck.value || null;
  }

  const { data: session, error } = await auth.db
    .from('portal_class_sessions')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !session) {
    return NextResponse.json(
      { error: error?.message || 'Could not update session.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ session });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePortalAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { error } = await auth.db
    .from('portal_class_sessions')
    .delete()
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
