import { NextResponse } from 'next/server';
import { getPortalAuthContext } from '@/lib/portal/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  PORTAL_LIMITS,
  validateHttpUrl,
  validateTextLength,
  validateUploadFile,
} from '@/lib/portal/limits';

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
      { error: 'Admin accounts cannot submit student coursework.' },
      { status: 403 }
    );
  }
  if (!ctx.isVetted) {
    return NextResponse.json(
      { error: 'Your account must be vetted before submitting homework or projects.' },
      { status: 403 }
    );
  }

  let body: {
    assignmentId?: string;
    submissionUrl?: string;
    notes?: string;
    filePath?: string | null;
    fileName?: string | null;
    fileSizeBytes?: number | null;
    fileMimeType?: string | null;
    clearFile?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const assignmentId = String(body.assignmentId || '').trim();
  if (!assignmentId) {
    return NextResponse.json({ error: 'Missing assignmentId.' }, { status: 400 });
  }

  const urlCheck = validateHttpUrl(body.submissionUrl, {
    required: false,
    label: 'Submission URL',
  });
  if (!urlCheck.ok) {
    return NextResponse.json({ error: urlCheck.error }, { status: 400 });
  }

  const notesCheck = validateTextLength(
    body.notes,
    PORTAL_LIMITS.MAX_NOTES_LENGTH,
    'Submission notes',
    { required: false }
  );
  if (!notesCheck.ok) {
    return NextResponse.json({ error: notesCheck.error }, { status: 400 });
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

  const { data: existing } = await db
    .from('portal_submissions')
    .select('*')
    .eq('assignment_id', assignmentId)
    .eq('user_id', ctx.user.id)
    .maybeSingle();

  let finalFilePath: string | null = existing?.file_path ?? null;
  let finalFileName: string | null = existing?.file_name ?? null;
  let finalFileSize: number | null = existing?.file_size_bytes ?? null;
  let finalFileMime: string | null = existing?.file_mime_type ?? null;
  let oldPathToDelete: string | null = null;

  if (body.clearFile) {
    if (existing?.file_path) {
      oldPathToDelete = existing.file_path;
    }
    finalFilePath = null;
    finalFileName = null;
    finalFileSize = null;
    finalFileMime = null;
  } else if (body.filePath) {
    const expectedPrefix = `${ctx.user.id}/${assignment.id}/`;
    if (!body.filePath.startsWith(expectedPrefix) || body.filePath.includes('..')) {
      return NextResponse.json(
        { error: 'Invalid storage path for this student and assignment.' },
        { status: 400 }
      );
    }

    const fileCheck = validateUploadFile({
      name: String(body.fileName || ''),
      size: Number(body.fileSizeBytes),
      type: String(body.fileMimeType || ''),
    });
    if (!fileCheck.ok) {
      return NextResponse.json({ error: fileCheck.error }, { status: 400 });
    }

    if (existing?.file_path && existing.file_path !== body.filePath) {
      oldPathToDelete = existing.file_path;
    }

    finalFilePath = body.filePath;
    finalFileName = fileCheck.sanitizedName || String(body.fileName);
    finalFileSize = Number(body.fileSizeBytes);
    finalFileMime = fileCheck.normalizedMime || String(body.fileMimeType || '');
  }

  if (!urlCheck.value && !notesCheck.value && !finalFilePath) {
    return NextResponse.json(
      { error: 'Please include a submission link, a 4 MB max attachment, or notes.' },
      { status: 400 }
    );
  }

  const { data: saved, error: upsertError } = await db
    .from('portal_submissions')
    .upsert(
      {
        assignment_id: assignment.id,
        user_id: ctx.user.id,
        submission_url: urlCheck.value || null,
        notes: notesCheck.value || null,
        file_path: finalFilePath,
        file_name: finalFileName,
        file_size_bytes: finalFileSize,
        file_mime_type: finalFileMime,
        status: 'submitted',
        submitted_at: new Date().toISOString(),
      },
      { onConflict: 'assignment_id,user_id' }
    )
    .select('*')
    .single();

  if (upsertError || !saved) {
    return NextResponse.json(
      { error: upsertError?.message || 'Could not save submission.' },
      { status: 500 }
    );
  }

  // Enforce 1-file-per-assignment storage hygiene by removing replaced attachment
  if (oldPathToDelete) {
    await db.storage
      .from(PORTAL_LIMITS.STORAGE_BUCKET)
      .remove([oldPathToDelete])
      .catch(() => {});
  }

  return NextResponse.json({ submission: saved });
}
