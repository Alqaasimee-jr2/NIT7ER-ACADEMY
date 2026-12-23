import { NextResponse } from 'next/server';
import { getPortalAuthContext } from '@/lib/portal/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { PORTAL_LIMITS } from '@/lib/portal/limits';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getPortalAuthContext();
  if (!ctx.configured) {
    return NextResponse.json(
      { error: 'Supabase portal environment is not configured.' },
      { status: 503 }
    );
  }
  if (!ctx.user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!ctx.isVetted) {
    return NextResponse.json({ error: 'Vetted portal access required.' }, { status: 403 });
  }

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const db = createSupabaseAdminClient() ?? supabase;

  const { data: submission, error } = await db
    .from('portal_submissions')
    .select('id, user_id, file_path, file_name')
    .eq('id', id)
    .maybeSingle();

  if (error || !submission || !submission.file_path) {
    return NextResponse.json({ error: 'Attachment not found.' }, { status: 404 });
  }

  if (!ctx.isAdmin && submission.user_id !== ctx.user.id) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  const { data: signed, error: signError } = await db.storage
    .from(PORTAL_LIMITS.STORAGE_BUCKET)
    .createSignedUrl(submission.file_path, 60, {
      download: submission.file_name || true,
    });

  if (signError || !signed?.signedUrl) {
    return NextResponse.json(
      { error: signError?.message || 'Unable to generate signed download link.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    url: signed.signedUrl,
    fileName: submission.file_name,
  });
}
