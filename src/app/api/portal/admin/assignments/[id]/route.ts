import { NextResponse } from 'next/server';
import { requirePortalAdmin } from '@/lib/portal/auth';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePortalAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { error } = await auth.db
    .from('portal_assignments')
    .delete()
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
