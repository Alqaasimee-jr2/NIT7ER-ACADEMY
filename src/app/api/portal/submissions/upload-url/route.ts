import { NextResponse } from 'next/server';
import { getPortalAuthContext } from '@/lib/portal/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { PORTAL_LIMITS, validateUploadFile } from '@/lib/portal/limits';

export async function POST(request: Request) {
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
  if (ctx.isAdmin) {
    return NextResponse.json(
      { error: 'Admin accounts cannot upload student coursework.' },
      { status: 403 }
    );
  }
  if (!ctx.isVetted) {
    return NextResponse.json(
      { error: 'Your account must be vetted by a Studio Director before submitting work.' },
      { status: 403 }
    );
  }

  let body: { assignmentId?: string; fileName?: string; fileSize?: number; fileType?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const assignmentId = String(body.assignmentId || '').trim();
  if (!assignmentId) {
    return NextResponse.json({ error: 'Missing assignmentId.' }, { status: 400 });
  }

  const fileCheck = validateUploadFile({
    name: String(body.fileName || ''),
    size: Number(body.fileSize),
    type: String(body.fileType || ''),
  });

  if (!fileCheck.ok || !fileCheck.sanitizedName) {
    return NextResponse.json(
      { error: fileCheck.error || 'Invalid attachment file.' },
      { status: 400 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const db = createSupabaseAdminClient() ?? supabase;

  const { data: assignment, error: assignmentError } = await db
    .from('portal_assignments')
    .select('id, program_code')
    .eq('id', assignmentId)
    .maybeSingle();

  if (assignmentError || !assignment) {
    return NextResponse.json({ error: 'Assignment not found.' }, { status: 404 });
  }

  const enrolledCodes = new Set(ctx.enrollments.map((e) => e.program_code));
  if (!enrolledCodes.has(assignment.program_code)) {
    return NextResponse.json(
      { error: 'You are not actively enrolled in this track.' },
      { status: 403 }
    );
  }

  const objectPath = `${ctx.user.id}/${assignment.id}/${Date.now()}-${fileCheck.sanitizedName}`;
  const { data: signed, error: signError } = await db.storage
    .from(PORTAL_LIMITS.STORAGE_BUCKET)
    .createSignedUploadUrl(objectPath);

  if (signError || !signed) {
    return NextResponse.json(
      { error: signError?.message || 'Failed to generate upload URL.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    path: objectPath,
    token: signed.token,
    signedUrl: signed.signedUrl,
    sanitizedName: fileCheck.sanitizedName,
    normalizedMime: fileCheck.normalizedMime,
  });
}
