import { NextResponse } from 'next/server';
import { requirePortalAdmin } from '@/lib/portal/auth';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePortalAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: { pinned?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const { data: announcement, error } = await auth.db
    .from('portal_announcements')
    .update({ pinned: Boolean(body.pinned) })
    .eq('id', id)
    .select('*')
    .single();

  if (error || !announcement) {
    return NextResponse.json(
      { error: error?.message || 'Could not update announcement.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ announcement });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePortalAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { error } = await auth.db
    .from('portal_announcements')
    .delete()
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
