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
  Eye,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import { FACULTIES, FOUNDER_INFO, formatNaira } from '@/data/academyData';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  PORTAL_LIMITS,
  formatFileSize,
  validateHttpUrl,
  validateTextLength,
  validateUploadFile,
} from '@/lib/portal/limits';
import type {
  PaymentStatus,
  PortalAnnouncement,
  PortalAssignment,
  PortalClassSession,
  PortalEnrollment,
  PortalProfile,
  PortalSubmission,
} from '@/lib/portal/types';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { N7BrandMark } from '@/components/N7BrandMark';
import { BankTransferCard } from '@/components/portal/BankTransferCard';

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

type PortalSectionTab = 'classes' | 'homework' | 'projects' | 'updates';

const ALL_PROGRAMS = FACULTIES.flatMap((fac) =>
  fac.programs.map((prog) => ({
    code: prog.code,
    title: prog.title,
    duration: prog.duration,
    facultyTitle: fac.title,
    trialOnly: Boolean(prog.trialOnly),
  }))
);

const ALL_PROGRAMS_BY_CODE = new Map(ALL_PROGRAMS.map((p) => [p.code, p]));

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'No deadline set';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBD';
  return d.toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function tuitionStatusPill(status: PaymentStatus, amountPaidNgn: number) {
  switch (status) {
    case 'paid':
      return {
        label:
          amountPaidNgn > 0
            ? `Tuition Paid (${formatNaira(amountPaidNgn)})`
            : 'Tuition Confirmed',
        classes: 'bg-emerald-500/20 border-emerald-300/40 text-emerald-100',
      };
    case 'partial':
      return {
        label:
          amountPaidNgn > 0
            ? `Installment Recorded (${formatNaira(amountPaidNgn)})`
            : 'Partial Tuition Recorded',
        classes: 'bg-amber-400/20 border-amber-300/40 text-amber-100',
      };
    case 'scholarship':
      return {
        label: 'Scholarship Access',
        classes: 'bg-sky-400/20 border-sky-300/40 text-sky-100',
      };
    default:
      return {
        label: 'Tuition Pending Confirmation',
        classes: 'bg-white/10 border-white/20 text-white/85',
      };
  }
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

  // Active enrolled tracks only (for students) or preview selector (for owner admin)
  const activeEnrollments = useMemo(
    () => enrollments.filter((e) => e.status === 'active'),
    [enrollments]
  );

  const initialSelectedTrack = isAdmin
    ? ALL_PROGRAMS[0]?.code || 'SWE-100'
    : activeEnrollments[0]?.program_code || '';

  const [selectedTrackCode, setSelectedTrackCode] = useState<string>(initialSelectedTrack);

  // Scoped content for ONLY the currently selected track
  const visibleSessions = useMemo(() => {
    if (!selectedTrackCode) return [];
    return [...sessions]
      .filter((s) => s.program_code === selectedTrackCode)
      .sort((a, b) => {
        if (a.is_live !== b.is_live) return a.is_live ? -1 : 1;
        return new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime();
      });
  }, [sessions, selectedTrackCode]);

  const visibleHomework = useMemo(
    () =>
      selectedTrackCode
        ? assignments.filter(
            (a) => a.program_code === selectedTrackCode && a.type === 'homework'
          )
        : [],
    [assignments, selectedTrackCode]
  );

  const visibleProjects = useMemo(
    () =>
      selectedTrackCode
        ? assignments.filter(
            (a) => a.program_code === selectedTrackCode && a.type === 'project'
          )
        : [],
    [assignments, selectedTrackCode]
  );

  const visibleAnnouncements = useMemo(() => {
    if (!selectedTrackCode) return [];
    return announcements.filter(
      (ann) => !ann.program_code || ann.program_code === selectedTrackCode
    );
  }, [announcements, selectedTrackCode]);

  // Smart default section tab: open the first section that currently has content
  const defaultSectionTab: PortalSectionTab =
    visibleSessions.length > 0
      ? 'classes'
      : visibleHomework.length > 0
        ? 'homework'
        : visibleProjects.length > 0
          ? 'projects'
          : visibleAnnouncements.length > 0
            ? 'updates'
            : 'classes';

  const [sectionTab, setSectionTab] = useState<PortalSectionTab>(defaultSectionTab);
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

  const currentTrackMeta = selectedTrackCode
    ? ALL_PROGRAMS_BY_CODE.get(selectedTrackCode)
    : undefined;

  const currentEnrollment = activeEnrollments.find(
    (e) => e.program_code === selectedTrackCode
  );

  const trackAssignments = useMemo(
    () => [...visibleHomework, ...visibleProjects],
    [visibleHomework, visibleProjects]
  );

  const trackSubmittedCount = useMemo(
    () => trackAssignments.filter((a) => submissionByAssignment.has(a.id)).length,
    [trackAssignments, submissionByAssignment]
  );

  const trackAverageGrade = useMemo(() => {
    const graded = trackAssignments
      .map((a) => {
        const sub = submissionByAssignment.get(a.id);
        if (!sub || sub.score === null || sub.score === undefined) return null;
        return (sub.score / (a.max_score || 100)) * 100;
      })
      .filter((v): v is number => v !== null);
    if (graded.length === 0) return null;
    return Math.round(graded.reduce((sum, n) => sum + n, 0) / graded.length);
  }, [trackAssignments, submissionByAssignment]);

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
    if (isAdmin) return;
    setSubmitError('');
    setSubmitSuccess('');

    const urlCheck = validateHttpUrl(draftUrl, {
      required: false,
      label: 'Submission link',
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
      setSubmissions((prev) => [
        savedSub,
        ...prev.filter((s) => s.assignment_id !== assignment.id),
      ]);
      setDraftFile(null);
      setClearExistingFile(false);
      setSubmitSuccess('Saved! Your submission is queued for instructor review.');
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to save submission. Please try again.'
      );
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

  // --- STATE 1: PENDING VERIFICATION (UNVETTED STUDENT) ---
  if (!isVetted && !isAdmin) {
    const verifyText = encodeURIComponent(
      `Hello NIT7ER Academy! I created my Student Portal account and would like to confirm my tuition payment & activate my track.\n\n` +
        `• Name: ${profile.full_name}\n` +
        `• Portal Email: ${profile.email}\n` +
        `• Cohort: ${profile.cohort_label}\n\n` +
        `I am attaching my GTBank transfer receipt here.`
    );

    return (
      <div className="max-w-2xl mx-auto space-y-6 py-4">
        <Breadcrumbs items={[{ label: 'Student Portal' }, { label: 'Pending Verification' }]} />

        <section className="technical-border curve-asymmetric p-6 sm:p-10 bg-white border border-[#D9E6F0] shadow-sm space-y-6">
          <div className="text-center space-y-3">
            <N7BrandMark size="lg" variant="gold" className="mx-auto" />
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">
              <Clock className="w-4 h-4 text-amber-600" aria-hidden="true" />
              <span>Account Pending Verification</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#12345B]">
              Welcome, {profile.full_name || profile.email}
            </h1>

            <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-lg mx-auto">
              Your portal account (<span className="font-mono font-semibold text-[#12345B]">{profile.email}</span>) is registered. Class links, homework, and projects unlock as soon as your enrollment &amp; tuition payment are verified.
            </p>
          </div>

          <BankTransferCard subtitle="If you haven't paid your cohort tuition yet, transfer to our official GTBank account below, then tap the WhatsApp button to send your receipt for activation." />

          <div className="p-5 rounded-2xl bg-[#EEF7FC]/75 border border-[#D9E6F0] space-y-3">
            <h2 className="font-display text-base font-bold text-[#12345B]">
              Send Your Receipt &amp; Unlock Your Portal
            </h2>
            <p className="text-sm text-[#475569]">
              Tap below to message Director {FOUNDER_INFO.name} on WhatsApp with your portal email and transfer receipt:
            </p>
            <a
              href={`https://wa.me/2347070763135?text=${verifyText}`}
              target="_blank"
              rel="noreferrer"
              className="btn-press min-h-[48px] inline-flex items-center justify-center gap-2 w-full px-5 py-3 bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold rounded-full transition-colors shadow-sm"
            >
              <MessageCircle className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
              <span>Send Receipt &amp; Verify on WhatsApp</span>
            </a>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => router.refresh()}
              className="btn-press min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] hover:border-[#1769AA] text-sm font-semibold text-[#12345B]"
            >
              <RefreshCw className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
              <span>Check Approval Status</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="btn-press min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#D9E6F0] text-[#475569] hover:text-[#12345B] text-sm font-semibold"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  // --- STATE 2: VETTED STUDENT WITH ZERO ACTIVE TRACKS ASSIGNED YET ---
  if (!isAdmin && activeEnrollments.length === 0) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 py-4">
        <Breadcrumbs items={[{ label: 'Student Portal' }]} />
        <section className="p-8 rounded-3xl bg-white border border-[#D9E6F0] shadow-sm text-center space-y-5">
          <N7BrandMark size="lg" variant="gold" className="mx-auto" />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#12345B]">
            Welcome, {profile.full_name || profile.email}
          </h1>
          <p className="text-sm sm:text-base text-[#475569] max-w-md mx-auto leading-relaxed">
            Your account is verified, but you don&apos;t have an active program track assigned yet. Message NIT7ER Admissions on WhatsApp so we assign your cohort track right away.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={`https://wa.me/2347070763135?text=${encodeURIComponent(
                `Hello NIT7ER Academy! My Student Portal (${profile.email}) is verified, please assign my enrolled course track.`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="btn-press min-h-[48px] inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold"
            >
              <MessageCircle className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
              <span>Message Admissions on WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={handleSignOut}
              className="btn-press min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#D9E6F0] text-sm font-semibold text-[#475569]"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  const renderAssignmentList = (items: PortalAssignment[], emptyTitle: string, emptyBody: string) => {
    if (items.length === 0) {
      return (
        <div className="p-8 rounded-2xl bg-white border border-[#D9E6F0] text-center space-y-1.5">
          <p className="font-display text-base font-bold text-[#12345B]">{emptyTitle}</p>
          <p className="text-sm text-[#64748B] max-w-md mx-auto">{emptyBody}</p>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {items.map((assignment) => {
          const sub = submissionByAssignment.get(assignment.id);
          const isOpen = openAssignmentId === assignment.id;

          return (
            <article
              key={assignment.id}
              className="p-5 sm:p-6 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-2 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold uppercase ${
                        assignment.type === 'project'
                          ? 'bg-[#E6AD3C]/20 border border-[#E6AD3C]/50 text-[#12345B]'
                          : 'bg-[#EEF7FC] border border-[#D9E6F0] text-[#1769AA]'
                      }`}
                    >
                      {assignment.type === 'project' ? (
                        <FolderGit2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{assignment.type}</span>
                    </span>
                    <span className="text-[#475569]">
                      Due: <strong className="text-[#12345B]">{formatDateTime(assignment.due_at)}</strong>
                    </span>
                    <span className="text-[#64748B]">· Max {assignment.max_score} pts</span>
                  </div>

                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#12345B]">
                    {assignment.title}
                  </h3>

                  <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-line">
                    {assignment.instructions}
                  </p>

                  {assignment.resource_url && (
                    <a
                      href={assignment.resource_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1769AA] hover:text-[#12345B] underline underline-offset-4 pt-1"
                    >
                      <span>Open Brief / Starter Resource</span>
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  )}
                </div>

                {/* Right Status & Action */}
                <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-2.5 shrink-0">
                  {sub ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold capitalize border ${
                          sub.status === 'reviewed'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : sub.status === 'needs_revision'
                              ? 'bg-amber-50 border-amber-200 text-amber-900'
                              : 'bg-[#EEF7FC] border-[#D9E6F0] text-[#1769AA]'
                        }`}
                      >
                        {sub.status.replace('_', ' ')}
                      </span>
                      {sub.score !== null && sub.score !== undefined && (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#12345B] text-[#E6AD3C] text-xs font-bold">
                          <Award className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {sub.score} / {assignment.max_score}
                          </span>
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-[#FAFCFE] border border-[#D9E6F0] text-xs font-semibold text-[#64748B]">
                      Not Submitted Yet
                    </span>
                  )}

                  {!isAdmin && (
                    <button
                      type="button"
                      onClick={() => openSubmitDrawer(assignment)}
                      aria-expanded={isOpen}
                      className="btn-press min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold transition-colors"
                    >
                      <Upload className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                      <span>
                        {isOpen
                          ? 'Close Form'
                          : sub
                            ? 'Update Submission'
                            : 'Submit Work'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Instructor Feedback */}
              {sub?.feedback && (
                <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wide text-emerald-900 block">
                    Instructor Feedback
                  </span>
                  <p className="text-sm text-emerald-950 leading-relaxed whitespace-pre-line">
                    {sub.feedback}
                  </p>
                </div>
              )}

              {/* Existing Submitted Artifacts Summary */}
              {sub && !isOpen && (
                <div className="pt-3 border-t border-[#D9E6F0]/70 flex flex-wrap items-center gap-3 text-sm">
                  <span className="text-xs text-[#64748B]">
                    Submitted {formatDateTime(sub.submitted_at)}
                  </span>
                  {sub.submission_url && (
                    <a
                      href={sub.submission_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#1769AA] hover:text-[#12345B] font-semibold underline underline-offset-4"
                    >
                      <span>View Submitted Link</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                  {sub.file_path && sub.file_name && (
                    <button
                      type="button"
                      disabled={downloadBusyId === sub.id}
                      onClick={() => handleDownloadAttachment(sub.id)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] hover:border-[#1769AA] text-xs font-semibold text-[#12345B]"
                    >
                      <Download className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
                      <span>
                        {downloadBusyId === sub.id
                          ? 'Opening...'
                          : `${sub.file_name} (${formatFileSize(sub.file_size_bytes || 0)})`}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Expandable Accessible Submission Form */}
              {isOpen && !isAdmin && (
                <div className="p-5 rounded-2xl bg-[#FAFCFE] border border-[#D9E6F0] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display text-base font-bold text-[#12345B]">
                      Submit Your Work
                    </h4>
                    <span className="text-xs font-medium text-[#475569]">
                      Max file size: {PORTAL_LIMITS.MAX_FILE_SIZE_LABEL} (PDF, ZIP, DOCX, PNG, JPG, MD, TXT)
                    </span>
                  </div>

                  <div aria-live="polite" aria-atomic="true">
                    {submitError && (
                      <div
                        role="alert"
                        className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{submitError}</span>
                      </div>
                    )}
                    {submitSuccess && (
                      <div
                        role="status"
                        className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-start gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{submitSuccess}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor={`sub-url-${assignment.id}`}
                        className="block text-sm font-semibold text-[#12345B] mb-1"
                      >
                        GitHub Repo, Live Demo, or Google Doc Link (Optional)
                      </label>
                      <input
                        id={`sub-url-${assignment.id}`}
                        type="url"
                        value={draftUrl}
                        onChange={(e) => setDraftUrl(e.target.value)}
                        placeholder="https://github.com/yourhandle/project"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D9E6F0] text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA] focus:ring-2 focus:ring-[#1769AA]/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`sub-notes-${assignment.id}`}
                        className="block text-sm font-semibold text-[#12345B] mb-1"
                      >
                        Notes for Your Instructor (Optional)
                      </label>
                      <textarea
                        id={`sub-notes-${assignment.id}`}
                        rows={3}
                        maxLength={PORTAL_LIMITS.MAX_NOTES_LENGTH}
                        value={draftNotes}
                        onChange={(e) => setDraftNotes(e.target.value)}
                        placeholder="Summarize what you built, challenges faced, or questions..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D9E6F0] text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA] focus:ring-2 focus:ring-[#1769AA]/20"
                      />
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor={`sub-file-${assignment.id}`}
                        className="block text-sm font-semibold text-[#12345B]"
                      >
                        Attach File (Optional · Strictly ≤ {PORTAL_LIMITS.MAX_FILE_SIZE_LABEL})
                      </label>
                      <input
                        id={`sub-file-${assignment.id}`}
                        type="file"
                        accept={PORTAL_LIMITS.ALLOWED_EXTENSIONS.join(',')}
                        onChange={handleFileChange}
                        className="block w-full text-sm text-[#475569] file:mr-3 file:min-h-[40px] file:py-2 file:px-4 file:rounded-full file:border-0 file:bg-[#12345B] file:text-white file:text-xs file:font-bold hover:file:bg-[#1769AA]"
                      />

                      {draftFile && (
                        <p className="text-xs font-semibold text-emerald-700">
                          Ready to upload: {draftFile.name} ({formatFileSize(draftFile.size)})
                        </p>
                      )}

                      {!draftFile && sub?.file_path && sub.file_name && !clearExistingFile && (
                        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-white border border-[#D9E6F0] text-xs">
                          <span className="text-[#12345B] font-medium">
                            Current file: <strong>{sub.file_name}</strong> (
                            {formatFileSize(sub.file_size_bytes || 0)})
                          </span>
                          <button
                            type="button"
                            onClick={() => setClearExistingFile(true)}
                            className="inline-flex items-center gap-1 text-red-700 hover:underline font-semibold"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Remove file</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        disabled={submitBusy}
                        onClick={() => handleSubmissionSave(assignment)}
                        className="btn-press min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold disabled:opacity-60"
                      >
                        <Upload className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                        <span>{submitBusy ? 'Saving...' : 'Save Submission'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenAssignmentId(null)}
                        className="min-h-[44px] px-4 py-2 rounded-full border border-[#D9E6F0] text-sm font-semibold text-[#475569] hover:text-[#12345B]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    );
  };

  // --- STATE 3: ENROLLED STUDENT PORTAL (OR OWNER ADMIN PREVIEW MODE) ---
  const pinnedAnnouncements = visibleAnnouncements.filter((a) => a.pinned);
  const tuitionBadge = currentEnrollment
    ? tuitionStatusPill(
        currentEnrollment.payment_status || 'unpaid',
        currentEnrollment.amount_paid_ngn || 0
      )
    : null;

  const sectionTabs: {
    id: PortalSectionTab;
    label: string;
    count: number;
    icon: typeof Video;
  }[] = [
    { id: 'classes', label: 'Online Classes', count: visibleSessions.length, icon: Video },
    { id: 'homework', label: 'Homework', count: visibleHomework.length, icon: BookOpen },
    { id: 'projects', label: 'Projects', count: visibleProjects.length, icon: FolderGit2 },
  ];
  if (visibleAnnouncements.length > 0) {
    sectionTabs.push({
      id: 'updates',
      label: 'Updates',
      count: visibleAnnouncements.length,
      icon: Megaphone,
    });
  }

  const effectiveTab: PortalSectionTab =
    sectionTab === 'updates' && visibleAnnouncements.length === 0
      ? 'classes'
      : sectionTab;

  return (
    <div className="space-y-7">
      <Breadcrumbs items={[{ label: 'Student Portal' }]} />

      {/* Owner Admin Preview Bar */}
      {isAdmin && (
        <section className="p-4 sm:p-5 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#12345B] text-[#E6AD3C] text-xs font-bold">
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Admin Preview Mode</span>
            </span>
            <div className="flex items-center gap-2">
              <label
                htmlFor="admin-preview-track"
                className="text-sm font-semibold text-amber-950"
              >
                Previewing Track:
              </label>
              <select
                id="admin-preview-track"
                value={selectedTrackCode}
                onChange={(e) => {
                  setSelectedTrackCode(e.target.value);
                  setOpenAssignmentId(null);
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-sm font-semibold text-[#12345B]"
              >
                {ALL_PROGRAMS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} — {p.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <Link
            href="/portal/admin"
            className="btn-press min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
            <span>Back to Owner Admin Console</span>
          </Link>
        </section>
      )}

      {/* Course-Focused Hero Header */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-[#12345B] text-white p-6 sm:p-8 shadow-lg border border-[#1769AA]/30">
        <div className="pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full bg-[#1769AA]/25 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              {selectedTrackCode && (
                <span className="px-3 py-1 rounded-full bg-[#E6AD3C] text-[#12345B] font-mono font-bold">
                  {selectedTrackCode}
                </span>
              )}
              <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-white/90">
                {profile.cohort_label}
              </span>
              {tuitionBadge && (
                <span
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border ${tuitionBadge.classes}`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tuitionBadge.label}</span>
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              {currentTrackMeta?.title || 'Your NIT7ER Cohort Workspace'}
            </h1>

            <p className="text-sm text-white/85">
              Signed in as <strong>{profile.full_name || profile.email}</strong> ({profile.email})
              {trackAssignments.length > 0 && (
                <span>
                  {' '}
                  · {trackSubmittedCount} of {trackAssignments.length} submitted
                  {trackAverageGrade !== null ? ` · Avg ${trackAverageGrade}%` : ''}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleSignOut}
              className="btn-press min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-semibold transition-colors"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Enrolled Track Switcher — ONLY rendered if student is enrolled in 2+ tracks */}
        {!isAdmin && activeEnrollments.length > 1 && (
          <div className="relative z-10 mt-6 pt-5 border-t border-white/15 space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-white/75 block">
              Switch Enrolled Track ({activeEnrollments.length})
            </span>
            <div className="flex flex-wrap gap-2">
              {activeEnrollments.map((enroll) => {
                const meta = ALL_PROGRAMS_BY_CODE.get(enroll.program_code);
                const active = selectedTrackCode === enroll.program_code;
                return (
                  <button
                    key={enroll.id}
                    type="button"
                    onClick={() => {
                      setSelectedTrackCode(enroll.program_code);
                      setOpenAssignmentId(null);
                    }}
                    className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-bold transition-colors ${
                      active
                        ? 'bg-[#E6AD3C] text-[#12345B]'
                        : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
                    }`}
                  >
                    <span className="font-mono mr-1.5">{enroll.program_code}</span>
                    <span>{meta?.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Pinned Announcement Banner (only shown if a pinned update exists for this track) */}
      {pinnedAnnouncements.length > 0 && effectiveTab !== 'updates' && (
        <div className="p-4 rounded-2xl bg-[#EEF7FC] border border-[#1769AA]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Pin className="w-4 h-4 text-[#E6AD3C] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm text-[#12345B]">
              <strong>{pinnedAnnouncements[0].title}:</strong>{' '}
              <span className="text-[#334155]">{pinnedAnnouncements[0].body}</span>
            </div>
          </div>
          {visibleAnnouncements.length > 1 && (
            <button
              type="button"
              onClick={() => setSectionTab('updates')}
              className="text-xs font-bold text-[#1769AA] hover:text-[#12345B] underline shrink-0"
            >
              View all {visibleAnnouncements.length} updates
            </button>
          )}
        </div>
      )}

      {/* Focused Section Tabs */}
      <div
        role="tablist"
        aria-label="Course workspace sections"
        className="flex flex-wrap gap-2.5"
      >
        {sectionTabs.map((item) => {
          const Icon = item.icon;
          const active = effectiveTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSectionTab(item.id)}
              className={`btn-press min-h-[48px] flex-1 sm:flex-none px-5 py-2.5 rounded-2xl border text-sm font-bold inline-flex items-center justify-center gap-2 transition-all ${
                active
                  ? 'bg-[#12345B] text-white border-[#12345B] shadow-sm'
                  : 'bg-white text-[#12345B] border-[#D9E6F0] hover:border-[#1769AA]'
              }`}
            >
              <Icon
                className={`w-4 h-4 ${active ? 'text-[#E6AD3C]' : 'text-[#1769AA]'}`}
                aria-hidden="true"
              />
              <span>{item.label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                  active ? 'bg-[#E6AD3C] text-[#12345B]' : 'bg-[#EEF7FC] text-[#1769AA]'
                }`}
              >
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* SECTION 1: ONLINE CLASSES */}
      {effectiveTab === 'classes' && (
        <section role="tabpanel" className="space-y-4">
          {visibleSessions.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white border border-[#D9E6F0] text-center space-y-1.5">
              <p className="font-display text-base font-bold text-[#12345B]">
                No online classes scheduled yet for {selectedTrackCode}
              </p>
              <p className="text-sm text-[#64748B] max-w-md mx-auto">
                Your live class links and recordings for this course will appear here as soon as your instructor posts them.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleSessions.map((session) => (
                <article
                  key={session.id}
                  className={`p-5 sm:p-6 rounded-2xl border flex flex-col justify-between gap-4 shadow-2xs ${
                    session.is_live
                      ? 'bg-gradient-to-br from-[#EEF7FC] to-white border-[#1769AA] ring-1 ring-[#1769AA]/30'
                      : 'bg-white border-[#D9E6F0]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      {session.is_live ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 pulse-ring" />
                          <span>LIVE NOW</span>
                        </span>
                      ) : (
                        <span className="text-[#475569] font-medium">
                          Duration: {session.duration_minutes} mins
                        </span>
                      )}
                      <span className="font-mono text-[#1769AA] font-semibold">
                        {formatDateTime(session.scheduled_at)}
                      </span>
                    </div>

                    <h2 className="font-display text-lg font-bold text-[#12345B]">
                      {session.title}
                    </h2>

                    {session.notes && (
                      <p className="text-sm text-[#475569] leading-relaxed">
                        {session.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-3 border-t border-[#D9E6F0]/70">
                    <a
                      href={session.meeting_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-press min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold transition-colors"
                    >
                      <Video className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                      <span>{session.is_live ? 'Join Live Class' : 'Open Class Link'}</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                    {session.recording_url && (
                      <a
                        href={session.recording_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-press min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] hover:border-[#1769AA] text-[#12345B] text-sm font-semibold transition-colors"
                      >
                        <span>Watch Recording</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: HOMEWORK */}
      {effectiveTab === 'homework' && (
        <section role="tabpanel">
          {renderAssignmentList(
            visibleHomework,
            `No homework assigned yet for ${selectedTrackCode}`,
            'When your instructor publishes homework for this track, it will appear right here with submission links and feedback.'
          )}
        </section>
      )}

      {/* SECTION 3: PROJECTS */}
      {effectiveTab === 'projects' && (
        <section role="tabpanel">
          {renderAssignmentList(
            visibleProjects,
            `No projects published yet for ${selectedTrackCode}`,
            'Your hands-on sprint projects and capstone deliverables for this track will appear here once opened.'
          )}
        </section>
      )}

      {/* SECTION 4: UPDATES (Only rendered when announcements exist) */}
      {effectiveTab === 'updates' && visibleAnnouncements.length > 0 && (
        <section role="tabpanel" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleAnnouncements.map((ann) => (
            <article
              key={ann.id}
              className={`p-5 rounded-2xl border space-y-2 shadow-2xs ${
                ann.pinned
                  ? 'bg-[#EEF7FC] border-[#1769AA]/40'
                  : 'bg-white border-[#D9E6F0]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  {ann.pinned && (
                    <Pin className="w-3.5 h-3.5 text-[#E6AD3C]" aria-hidden="true" />
                  )}
                  <span className="px-2.5 py-0.5 rounded-md bg-[#12345B] text-white font-mono font-bold text-[11px]">
                    {ann.program_code || 'ACADEMY UPDATE'}
                  </span>
                </div>
                <span className="text-[#64748B]">{formatDateTime(ann.created_at)}</span>
              </div>
              <h2 className="font-display text-base font-bold text-[#12345B]">
                {ann.title}
              </h2>
              <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-line">
                {ann.body}
              </p>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
