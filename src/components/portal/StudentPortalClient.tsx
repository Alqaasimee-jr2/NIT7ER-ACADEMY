'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Video,
  BookOpen,
  FolderGit2,
  Megaphone,
  Upload,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertCircle,
  Download,
  LogOut,
  ShieldCheck,
  MessageCircle,
  Award,
  Pin,
  FileText,
  Trash2,
} from 'lucide-react';
import { FACULTIES, FOUNDER_INFO } from '@/data/academyData';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  PORTAL_LIMITS,
  formatFileSize,
  validateHttpUrl,
  validateTextLength,
  validateUploadFile,
} from '@/lib/portal/limits';
import type {
  PortalAnnouncement,
  PortalAssignment,
  PortalClassSession,
  PortalEnrollment,
  PortalProfile,
  PortalSubmission,
} from '@/lib/portal/types';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { N7BrandMark } from '@/components/N7BrandMark';

interface StudentPortalClientProps {
  profile: PortalProfile;
  isAdmin: boolean;
  isVetted: boolean;
  enrollments: PortalEnrollment[];
  sessions: PortalClassSession[];
  assignments: PortalAssignment[];
  submissions: PortalSubmission[];
  announcements: PortalAnnouncement[];
}

const ALL_PROGRAMS_BY_CODE = new Map(
  FACULTIES.flatMap((fac) =>
    fac.programs.map((prog) => [
      prog.code,
      {
        code: prog.code,
        title: prog.title,
        facultyTitle: fac.title,
        trialOnly: Boolean(prog.trialOnly),
      },
    ])
  )
);

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'No deadline';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBD';
  return d.toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function StudentPortalClient({
  profile,
  isAdmin,
  isVetted,
  enrollments,
  sessions,
  assignments,
  submissions: initialSubmissions,
  announcements,
}: StudentPortalClientProps) {
  const router = useRouter();
  const [submissions, setSubmissions] = useState<PortalSubmission[]>(initialSubmissions);
  const [activeTrackCode, setActiveTrackCode] = useState<string>('ALL');
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'homework' | 'project'>('all');
  const [openAssignmentId, setOpenAssignmentId] = useState<string | null>(null);

  // Submission draft form state for the currently opened assignment
  const [draftUrl, setDraftUrl] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftFile, setDraftFile] = useState<File | null>(null);
  const [clearExistingFile, setClearExistingFile] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [downloadBusyId, setDownloadBusyId] = useState<string | null>(null);

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push('/portal/login');
    router.refresh();
  };

  const submissionByAssignment = useMemo(() => {
    const map = new Map<string, PortalSubmission>();
    for (const sub of submissions) {
      map.set(sub.assignment_id, sub);
    }
    return map;
  }, [submissions]);

  const enrolledCodes = useMemo(
    () => enrollments.map((e) => e.program_code),
    [enrollments]
  );

  const visibleSessions = useMemo(() => {
    const list =
      activeTrackCode === 'ALL'
        ? sessions
        : sessions.filter((s) => s.program_code === activeTrackCode);
    return [...list].sort((a, b) => {
      if (a.is_live !== b.is_live) return a.is_live ? -1 : 1;
      return new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime();
    });
  }, [sessions, activeTrackCode]);

  const visibleAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (activeTrackCode !== 'ALL' && a.program_code !== activeTrackCode) return false;
      if (assignmentFilter !== 'all' && a.type !== assignmentFilter) return false;
      return true;
    });
  }, [assignments, activeTrackCode, assignmentFilter]);

  const visibleAnnouncements = useMemo(() => {
    return announcements.filter((ann) => {
      if (!ann.program_code) return true;
      if (activeTrackCode === 'ALL') return true;
      return ann.program_code === activeTrackCode;
    });
  }, [announcements, activeTrackCode]);

  const averageGradePct = useMemo(() => {
    const graded = assignments
      .map((a) => {
        const sub = submissionByAssignment.get(a.id);
        if (!sub || sub.score === null || sub.score === undefined) return null;
        return (sub.score / (a.max_score || 100)) * 100;
      })
      .filter((v): v is number => v !== null);
    if (graded.length === 0) return null;
    const avg = graded.reduce((sum, n) => sum + n, 0) / graded.length;
    return Math.round(avg);
  }, [assignments, submissionByAssignment]);

  const openSubmitDrawer = (assignment: PortalAssignment) => {
    const existing = submissionByAssignment.get(assignment.id);
    if (openAssignmentId === assignment.id) {
      setOpenAssignmentId(null);
      return;
    }
    setOpenAssignmentId(assignment.id);
    setDraftUrl(existing?.submission_url || '');
    setDraftNotes(existing?.notes || '');
    setDraftFile(null);
    setClearExistingFile(false);
    setSubmitError('');
    setSubmitSuccess('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSubmitError('');
    const picked = e.target.files?.[0] || null;
    if (!picked) {
      setDraftFile(null);
      return;
    }
    const check = validateUploadFile({
      name: picked.name,
      size: picked.size,
      type: picked.type,
    });
    if (!check.ok) {
      setDraftFile(null);
      setSubmitError(check.error || 'Invalid attachment file.');
      e.target.value = '';
      return;
    }
    setDraftFile(picked);
    setClearExistingFile(false);
  };

  const handleSubmissionSave = async (assignment: PortalAssignment) => {
    setSubmitError('');
    setSubmitSuccess('');

    const urlCheck = validateHttpUrl(draftUrl, {
      required: false,
      label: 'Submission URL',
    });
    if (!urlCheck.ok) {
      setSubmitError(urlCheck.error || 'Invalid URL.');
      return;
    }

    const notesCheck = validateTextLength(
      draftNotes,
      PORTAL_LIMITS.MAX_NOTES_LENGTH,
      'Submission notes',
      { required: false }
    );
    if (!notesCheck.ok) {
      setSubmitError(notesCheck.error || 'Notes are too long.');
      return;
    }

    setSubmitBusy(true);
    try {
      let uploadedMeta: {
        filePath: string;
        fileName: string;
        fileSizeBytes: number;
        fileMimeType: string;
      } | null = null;

      if (draftFile) {
        const fileCheck = validateUploadFile({
          name: draftFile.name,
          size: draftFile.size,
          type: draftFile.type,
        });
        if (!fileCheck.ok) {
          throw new Error(fileCheck.error || 'Invalid attachment.');
        }

        // Step 1: Request server-validated signed upload URL (enforces 4 MB & allowlist)
        const signRes = await fetch('/api/portal/submissions/upload-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            assignmentId: assignment.id,
            fileName: draftFile.name,
            fileSize: draftFile.size,
            fileType: draftFile.type,
          }),
        });
        const signData = await signRes.json();
        if (!signRes.ok) {
          throw new Error(signData.error || 'Could not authorize attachment upload.');
        }

        // Step 2: Upload directly to private Supabase Storage bucket
        const supabase = createSupabaseBrowserClient();
        const { error: uploadError } = await supabase.storage
          .from(PORTAL_LIMITS.STORAGE_BUCKET)
          .uploadToSignedUrl(signData.path, signData.token, draftFile, {
            contentType: signData.normalizedMime || draftFile.type || undefined,
          });

        if (uploadError) {
          throw new Error(uploadError.message || 'Attachment upload failed.');
        }

        uploadedMeta = {
          filePath: signData.path,
          fileName: signData.sanitizedName,
          fileSizeBytes: draftFile.size,
          fileMimeType: signData.normalizedMime || draftFile.type || 'application/octet-stream',
        };
      }

      // Step 3: Commit submission record (automatically removes replaced older attachment)
      const saveRes = await fetch('/api/portal/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignmentId: assignment.id,
          submissionUrl: urlCheck.value,
          notes: notesCheck.value,
          filePath: uploadedMeta?.filePath ?? null,
          fileName: uploadedMeta?.fileName ?? null,
          fileSizeBytes: uploadedMeta?.fileSizeBytes ?? null,
          fileMimeType: uploadedMeta?.fileMimeType ?? null,
          clearFile: clearExistingFile && !uploadedMeta,
        }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok) {
        throw new Error(saveData.error || 'Could not save submission.');
      }

      const savedSub = saveData.submission as PortalSubmission;
      setSubmissions((prev) => {
        const filtered = prev.filter((s) => s.assignment_id !== assignment.id);
        return [savedSub, ...filtered];
      });
      setDraftFile(null);
      setClearExistingFile(false);
      setSubmitSuccess('Submission saved and queued for Director review.');
    } catch (err: unknown) {
      if (err instanceof Error) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Failed to save submission. Please try again.');
      }
    } finally {
      setSubmitBusy(false);
    }
  };

  const handleDownloadAttachment = async (submissionId: string) => {
    setDownloadBusyId(submissionId);
    try {
      const res = await fetch(`/api/portal/submissions/${submissionId}/download`);
      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Could not generate download link.');
      }
      window.open(data.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      console.error('Download error:', err);
    } finally {
      setDownloadBusyId(null);
    }
  };

  // Locked Pending Verification view for unvetted sign-ups
  if (!isVetted) {
    const verifyText = encodeURIComponent(
      `Hello Director Abdullah! I just created my NIT7ER Student Portal account and need vetting approval.\n\n` +
        `• Name: ${profile.full_name}\n` +
        `• Portal Email: ${profile.email}\n` +
        `• Cohort: ${profile.cohort_label}\n\n` +
        `Please vet my account and assign my enrolled track(s).`
    );

    return (
      <div className="max-w-2xl mx-auto space-y-8 py-4">
        <Breadcrumbs items={[{ label: 'Student Portal' }, { label: 'Pending Verification' }]} />

        <section className="technical-border curve-asymmetric p-6 sm:p-10 bg-white border border-[#D9E6F0] shadow-sm text-center space-y-6">
          <N7BrandMark size="lg" variant="gold" className="mx-auto" />
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 font-mono text-xs font-bold text-amber-900">
            <Clock className="w-4 h-4 text-amber-600" />
            <span>ACCOUNT PENDING DIRECTOR VERIFICATION</span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#12345B]">
            Welcome, {profile.full_name || profile.email}
          </h1>

          <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-lg mx-auto">
            Your Student Portal account (<strong className="text-[#12345B] font-mono text-xs sm:text-sm">{profile.email}</strong>) is registered, but homework, projects, and live online class links stay locked until a Studio Director verifies your enrollment and assigns your cohort track.
          </p>

          <div className="p-5 rounded-2xl bg-[#EEF7FC]/75 border border-[#D9E6F0] text-left space-y-3">
            <p className="font-mono text-xs font-bold text-[#12345B]">
              FASTEST WAY TO UNLOCK YOUR PORTAL
            </p>
            <p className="text-xs sm:text-sm text-[#475569]">
              Tap below to send your portal email directly to Director {FOUNDER_INFO.name} on WhatsApp for 1-click verification:
            </p>
            <a
              href={`https://wa.me/2347070763135?text=${verifyText}`}
              target="_blank"
              rel="noreferrer"
              className="btn-press inline-flex items-center justify-center gap-2 w-full px-5 py-3.5 bg-[#12345B] hover:bg-[#1769AA] text-white font-mono text-xs sm:text-sm font-bold rounded-full transition-colors shadow-sm"
            >
              <MessageCircle className="w-4 h-4 text-[#E6AD3C]" />
              <span>VERIFY MY PORTAL ACCOUNT ON WHATSAPP</span>
            </a>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => router.refresh()}
              className="btn-press px-5 py-2.5 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] hover:border-[#1769AA] font-mono text-xs font-bold text-[#12345B]"
            >
              Refresh Status
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="btn-press inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border border-[#D9E6F0] text-[#64748B] hover:text-[#12345B] font-mono text-xs font-bold"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8 sm:space-y-10">
      <Breadcrumbs items={[{ label: 'Student Portal' }]} />

      {/* Portal Top Header */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-[#12345B] text-white p-6 sm:p-8 lg:p-10 shadow-lg border border-[#1769AA]/30">
        <div className="pointer-events-none absolute -top-20 -right-20 h-72 w-72 rounded-full bg-[#1769AA]/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-[#E6AD3C]/15 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6AD3C] text-[#12345B] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isAdmin ? 'DIRECTOR ADMIN' : 'VETTED STUDENT'}</span>
              </span>
              <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#7CC4FA]">
                {profile.cohort_label}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight">
              Welcome back, {profile.full_name || profile.email}
            </h1>
            <p className="text-xs sm:text-sm text-white/80 font-mono">
              {profile.email} • Active Cohort Workspace (Classes, Homework, Projects &amp; Grades)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isAdmin && (
              <Link
                href="/portal/admin"
                className="btn-press inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#E6AD3C] hover:bg-white text-[#12345B] font-mono text-xs font-bold transition-colors shadow-sm"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>DIRECTOR ADMIN CONSOLE →</span>
              </Link>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="btn-press inline-flex items-center gap-1.5 px-4 py-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-mono text-xs font-bold transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </section>

      {/* Summary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] block">
            Enrolled Tracks
          </span>
          <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#12345B] mt-1 block">
            {enrolledCodes.length}
          </span>
        </div>
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] block">
            Online Class Links
          </span>
          <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#1769AA] mt-1 block">
            {sessions.length}
          </span>
        </div>
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] block">
            Work Submitted
          </span>
          <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#12345B] mt-1 block">
            {submissions.length} / {assignments.length}
          </span>
        </div>
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] block">
            Average Grade
          </span>
          <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#E6AD3C] mt-1 block">
            {averageGradePct !== null ? `${averageGradePct}%` : '—'}
          </span>
        </div>
      </section>

      {/* Track Filter Pills */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="label-mono text-xs text-[#12345B] font-bold">
            YOUR ENROLLED COHORT TRACKS
          </span>
          {enrolledCodes.length === 0 && (
            <span className="text-xs font-mono text-amber-700">
              No active tracks assigned yet — contact Director Abdullah.
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTrackCode('ALL')}
            className={`btn-press px-4 py-2 rounded-full font-mono text-xs font-bold transition-all ${
              activeTrackCode === 'ALL'
                ? 'bg-[#12345B] text-white shadow-xs'
                : 'bg-white border border-[#D9E6F0] text-[#4A607A] hover:border-[#1769AA]'
            }`}
          >
            All My Tracks ({enrolledCodes.length})
          </button>
          {enrolledCodes.map((code) => {
            const meta = ALL_PROGRAMS_BY_CODE.get(code);
            const active = activeTrackCode === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => setActiveTrackCode(code)}
                className={`btn-press px-4 py-2 rounded-full font-mono text-xs font-bold transition-all flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#12345B] text-white shadow-xs'
                    : 'bg-white border border-[#D9E6F0] text-[#12345B] hover:border-[#1769AA]'
                }`}
              >
                <span className={active ? 'text-[#E6AD3C]' : 'text-[#1769AA]'}>{code}</span>
                {meta && <span className="hidden sm:inline">· {meta.title}</span>}
                {meta?.trialOnly && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#E6AD3C]/20 text-[10px]">
                    Freshman
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Announcements Board */}
      {visibleAnnouncements.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-[#D9E6F0] pb-3">
            <Megaphone className="w-5 h-5 text-[#1769AA]" />
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#12345B]">
              Studio &amp; Cohort Announcements
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleAnnouncements.map((ann) => (
              <article
                key={ann.id}
                className={`p-5 rounded-2xl border space-y-2 shadow-2xs ${
                  ann.pinned
                    ? 'bg-[#EEF7FC] border-[#1769AA]/40'
                    : 'bg-white border-[#D9E6F0]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                  <div className="flex items-center gap-1.5">
                    {ann.pinned && <Pin className="w-3.5 h-3.5 text-[#E6AD3C]" />}
                    <span className="px-2 py-0.5 rounded-md bg-[#12345B] text-white font-bold text-[10px]">
                      {ann.program_code || 'STUDIO-WIDE'}
                    </span>
                  </div>
                  <span className="text-[#64748B]">{formatDateTime(ann.created_at)}</span>
                </div>
                <h3 className="font-display text-base font-bold text-[#12345B]">
                  {ann.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed whitespace-pre-line">
                  {ann.body}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Online Class Links Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9E6F0] pb-3">
          <div className="flex items-center gap-2">
            <Video className="w-5 h-5 text-[#1769AA]" />
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#12345B]">
              Online Class Links &amp; Live Sessions
            </h2>
          </div>
          <span className="font-mono text-xs text-[#64748B]">
            {visibleSessions.length} scheduled session(s)
          </span>
        </div>

        {visibleSessions.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white border border-[#D9E6F0] text-center text-sm text-[#64748B]">
            No online class links posted for this track yet. Check back before your next session!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleSessions.map((session) => (
              <div
                key={session.id}
                className={`p-5 sm:p-6 rounded-2xl border flex flex-col justify-between gap-4 shadow-2xs ${
                  session.is_live
                    ? 'bg-gradient-to-br from-[#EEF7FC] to-white border-[#1769AA] ring-1 ring-[#1769AA]/30'
                    : 'bg-white border-[#D9E6F0]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                    <span className="px-2.5 py-0.5 rounded-md bg-[#12345B] text-white font-bold text-[10px]">
                      {session.program_code}
                    </span>
                    {session.is_live ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 font-bold text-[10px]">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 pulse-ring" />
                        <span>LIVE NOW</span>
                      </span>
                    ) : (
                      <span className="text-[#64748B] text-[11px]">
                        {session.duration_minutes} mins
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-lg font-bold text-[#12345B]">
                    {session.title}
                  </h3>

                  <p className="font-mono text-xs text-[#1769AA] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>{formatDateTime(session.scheduled_at)}</span>
                  </p>

                  {session.notes && (
                    <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                      {session.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2.5 pt-2 border-t border-[#D9E6F0]/70">
                  <a
                    href={session.meeting_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-press inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white font-mono text-xs font-bold transition-colors"
                  >
                    <Video className="w-3.5 h-3.5 text-[#E6AD3C]" />
                    <span>{session.is_live ? 'JOIN LIVE CLASS' : 'OPEN CLASS LINK'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  {session.recording_url && (
                    <a
                      href={session.recording_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] hover:border-[#1769AA] text-[#12345B] font-mono text-xs font-bold transition-colors"
                    >
                      <span>Watch Recording</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#1769AA]" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Homework & Projects Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D9E6F0] pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#1769AA]" />
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#12345B]">
              Homework, Projects &amp; Grades
            </h2>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-xs">
            {(['all', 'homework', 'project'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setAssignmentFilter(tab)}
                className={`px-3.5 py-1.5 rounded-full font-bold capitalize transition-colors ${
                  assignmentFilter === tab
                    ? 'bg-[#12345B] text-white'
                    : 'bg-white border border-[#D9E6F0] text-[#4A607A] hover:border-[#1769AA]'
                }`}
              >
                {tab === 'all' ? 'All' : tab === 'homework' ? 'Homework' : 'Projects'}
              </button>
            ))}
          </div>
        </div>

        {visibleAssignments.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white border border-[#D9E6F0] text-center text-sm text-[#64748B]">
            No homework or projects published for this selection yet.
          </div>
        ) : (
          <div className="space-y-4">
            {visibleAssignments.map((assignment) => {
              const sub = submissionByAssignment.get(assignment.id);
              const isOpen = openAssignmentId === assignment.id;

              return (
                <article
                  key={assignment.id}
                  className="p-5 sm:p-6 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <span className="px-2.5 py-0.5 rounded-md bg-[#12345B] text-white font-bold">
                          {assignment.program_code}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold uppercase ${
                            assignment.type === 'project'
                              ? 'bg-[#E6AD3C]/20 border border-[#E6AD3C]/50 text-[#12345B]'
                              : 'bg-[#EEF7FC] border border-[#D9E6F0] text-[#1769AA]'
                          }`}
                        >
                          {assignment.type === 'project' ? (
                            <FolderGit2 className="w-3 h-3" />
                          ) : (
                            <FileText className="w-3 h-3" />
                          )}
                          <span>{assignment.type}</span>
                        </span>
                        <span className="text-[#64748B]">
                          Due: <strong className="text-[#12345B]">{formatDateTime(assignment.due_at)}</strong>
                        </span>
                        <span className="text-[#64748B]">• Max {assignment.max_score} pts</span>
                      </div>

                      <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#12345B]">
                        {assignment.title}
                      </h3>

                      <p className="text-xs sm:text-sm text-[#475569] leading-relaxed whitespace-pre-line">
                        {assignment.instructions}
                      </p>

                      {assignment.resource_url && (
                        <a
                          href={assignment.resource_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#1769AA] hover:text-[#12345B] underline underline-offset-4 pt-1"
                        >
                          <span>Open Brief / Starter Resource</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    {/* Right Status & Score Column */}
                    <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-2.5 shrink-0">
                      {sub ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-3 py-1 rounded-full font-mono text-[11px] font-bold uppercase border ${
                              sub.status === 'reviewed'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : sub.status === 'needs_revision'
                                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                                  : 'bg-[#EEF7FC] border-[#D9E6F0] text-[#1769AA]'
                            }`}
                          >
                            {sub.status.replace('_', ' ')}
                          </span>
                          {sub.score !== null && sub.score !== undefined && (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#12345B] text-[#E6AD3C] font-mono text-xs font-bold">
                              <Award className="w-3.5 h-3.5" />
                              <span>
                                {sub.score} / {assignment.max_score}
                              </span>
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="px-3 py-1 rounded-full bg-[#FAFCFE] border border-[#D9E6F0] font-mono text-[11px] font-bold text-[#64748B]">
                          NOT SUBMITTED YET
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => openSubmitDrawer(assignment)}
                        className="btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white font-mono text-xs font-bold transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#E6AD3C]" />
                        <span>{isOpen ? 'Close Form' : sub ? 'Update Submission' : 'Submit Work'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Existing Submission Summary & Director Feedback */}
                  {sub && (
                    <div className="p-4 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#64748B]">
                        <span className="font-bold text-[#12345B]">YOUR SUBMITTED ARTIFACT</span>
                        <span>Submitted {formatDateTime(sub.submitted_at)}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {sub.submission_url && (
                          <a
                            href={sub.submission_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono font-bold text-[#1769AA] hover:underline break-all"
                          >
                            <span>{sub.submission_url}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        )}
                        {sub.file_path && sub.file_name && (
                          <button
                            type="button"
                            disabled={downloadBusyId === sub.id}
                            onClick={() => handleDownloadAttachment(sub.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#D9E6F0] hover:border-[#1769AA] font-mono text-[11px] font-bold text-[#12345B]"
                          >
                            <Download className="w-3.5 h-3.5 text-[#1769AA]" />
                            <span>
                              {downloadBusyId === sub.id
                                ? 'Preparing link...'
                                : `${sub.file_name} (${formatFileSize(sub.file_size_bytes || 0)})`}
                            </span>
                          </button>
                        )}
                      </div>

                      {sub.notes && (
                        <p className="text-[#475569] leading-relaxed">{sub.notes}</p>
                      )}

                      {sub.feedback && (
                        <div className="p-3 rounded-lg bg-[#EEF7FC] border border-[#1769AA]/25 space-y-1">
                          <span className="font-mono text-[10px] font-bold uppercase text-[#1769AA] block">
                            Director Feedback
                          </span>
                          <p className="text-[#12345B] leading-relaxed">{sub.feedback}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Inline Bounded 4 MB Submission Form */}
                  {isOpen && (
                    <div className="p-5 rounded-2xl bg-[#EEF7FC]/60 border border-[#1769AA]/30 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#12345B]">
                          SUBMIT DELIVERABLE ({assignment.program_code})
                        </span>
                        <span className="font-mono text-[11px] text-[#4A607A]">
                          Max attachment: {PORTAL_LIMITS.MAX_FILE_SIZE_LABEL} ({PORTAL_LIMITS.ALLOWED_EXTENSIONS.join(', ')})
                        </span>
                      </div>

                      {submitError && (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs font-mono text-red-700">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{submitError}</span>
                        </div>
                      )}

                      {submitSuccess && (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-xs font-mono text-emerald-800">
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{submitSuccess}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
                        <div>
                          <label className="block font-bold text-[#12345B] mb-1">
                            GITHUB / LIVE APP / DOC URL
                          </label>
                          <input
                            type="url"
                            value={draftUrl}
                            onChange={(e) => setDraftUrl(e.target.value)}
                            placeholder="https://github.com/yourhandle/project"
                            maxLength={PORTAL_LIMITS.MAX_URL_LENGTH}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D9E6F0] text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-[#12345B] mb-1">
                            OPTIONAL FILE ATTACHMENT (MAX {PORTAL_LIMITS.MAX_FILE_SIZE_LABEL})
                          </label>
                          <input
                            type="file"
                            accept={PORTAL_LIMITS.ALLOWED_EXTENSIONS.join(',')}
                            onChange={handleFileChange}
                            className="w-full px-3 py-2 rounded-xl bg-white border border-[#D9E6F0] text-[#1F2937] file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-[#EEF7FC] file:text-[#12345B] file:font-bold"
                          />
                          {draftFile && (
                            <p className="text-[11px] text-emerald-700 mt-1">
                              Ready to upload: {draftFile.name} ({formatFileSize(draftFile.size)})
                            </p>
                          )}
                          {sub?.file_name && !draftFile && !clearExistingFile && (
                            <div className="flex items-center justify-between gap-2 text-[11px] text-[#4A607A] mt-1">
                              <span>Current: {sub.file_name} (uploading a new file replaces it)</span>
                              <button
                                type="button"
                                onClick={() => setClearExistingFile(true)}
                                className="inline-flex items-center gap-1 text-red-600 hover:underline font-bold"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Remove</span>
                              </button>
                            </div>
                          )}
                          {clearExistingFile && (
                            <p className="text-[11px] text-amber-700 mt-1">
                              Existing file will be removed when you save.
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="font-mono text-xs">
                        <label className="block font-bold text-[#12345B] mb-1">
                          NOTES / WALKTHROUGH SUMMARY ({draftNotes.length}/{PORTAL_LIMITS.MAX_NOTES_LENGTH})
                        </label>
                        <textarea
                          rows={3}
                          value={draftNotes}
                          onChange={(e) => setDraftNotes(e.target.value)}
                          maxLength={PORTAL_LIMITS.MAX_NOTES_LENGTH}
                          placeholder="Briefly explain what you built, test notes, or questions for the Director..."
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D9E6F0] text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={() => setOpenAssignmentId(null)}
                          className="px-4 py-2 rounded-full border border-[#D9E6F0] bg-white font-mono text-xs font-bold text-[#64748B]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={submitBusy}
                          onClick={() => handleSubmissionSave(assignment)}
                          className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#E6AD3C] hover:bg-[#F5C842] text-[#12345B] font-mono text-xs font-bold transition-colors disabled:opacity-50"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{submitBusy ? 'UPLOADING & SAVING...' : 'SAVE SUBMISSION'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
