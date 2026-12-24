'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
  AlertCircle,
  Download,
  LogOut,
  MessageCircle,
  Award,
  Pin,
  Trash2,
  Eye,
  ArrowLeft,
  RefreshCw,
  ChevronRight,
  Home,
  X,
  FileUp,
  Loader2,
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
import { N7BrandMark } from '@/components/N7BrandMark';
import { BankTransferCard } from '@/components/portal/BankTransferCard';
import { SlideOverDrawer } from '@/components/portal/SlideOverDrawer';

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
  if (!iso) return 'No deadline';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBD';
  return d.toLocaleString('en-NG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function tuitionStatusMeta(status: PaymentStatus, amountPaidNgn: number) {
  switch (status) {
    case 'paid':
      return {
        label: amountPaidNgn > 0 ? `Paid · ${formatNaira(amountPaidNgn)}` : 'Tuition paid',
        dot: 'bg-emerald-500',
        text: 'text-emerald-700',
      };
    case 'partial':
      return {
        label: amountPaidNgn > 0 ? `Partial · ${formatNaira(amountPaidNgn)}` : 'Installment recorded',
        dot: 'bg-amber-500',
        text: 'text-amber-800',
      };
    case 'scholarship':
      return {
        label: 'Scholarship',
        dot: 'bg-sky-500',
        text: 'text-sky-700',
      };
    default:
      return {
        label: 'Tuition pending',
        dot: 'bg-slate-300',
        text: 'text-slate-500',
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

  const activeEnrollments = useMemo(
    () => enrollments.filter((e) => e.status === 'active'),
    [enrollments]
  );

  const initialSelectedTrack = isAdmin
    ? ALL_PROGRAMS[0]?.code || 'SWE-100'
    : activeEnrollments[0]?.program_code || '';

  const [selectedTrackCode, setSelectedTrackCode] = useState<string>(initialSelectedTrack);

  // Scoped content for ONLY the active track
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
  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Submission drawer form state
  const [draftUrl, setDraftUrl] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftFile, setDraftFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [clearExistingFile, setClearExistingFile] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [downloadBusyId, setDownloadBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!toast || toast.type === 'err') return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push('/portal/login');
    router.refresh();
  };

  const submissionByAssignment = useMemo(() => {
    const map = new Map<string, PortalSubmission>();
    for (const sub of submissions) map.set(sub.assignment_id, sub);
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

  const activeAssignment = useMemo(
    () => assignments.find((a) => a.id === activeAssignmentId) || null,
    [assignments, activeAssignmentId]
  );

  const openAssignmentDrawer = (assignment: PortalAssignment) => {
    const existing = submissionByAssignment.get(assignment.id);
    setActiveAssignmentId(assignment.id);
    setDraftUrl(existing?.submission_url || '');
    setDraftNotes(existing?.notes || '');
    setDraftFile(null);
    setClearExistingFile(false);
    setSubmitError('');
  };

  const acceptPickedFile = (picked: File | null) => {
    setSubmitError('');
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
      return;
    }
    setDraftFile(picked);
    setClearExistingFile(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] || null;
    acceptPickedFile(picked);
    if (!picked) e.target.value = '';
  };

  const handleSubmissionSave = async (assignment: PortalAssignment) => {
    if (isAdmin) return;
    setSubmitError('');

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
      setActiveAssignmentId(null);
      setToast({ type: 'ok', msg: 'Submission saved for instructor review.' });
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
    } catch (err: unknown) {
      setToast({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Download failed.',
      });
    } finally {
      setDownloadBusyId(null);
    }
  };

  // ==================== STATE 1: PENDING VERIFICATION ====================
  if (!isVetted && !isAdmin) {
    const verifyText = encodeURIComponent(
      `Hello NIT7ER Academy! I created my Student Portal account and would like to confirm my tuition payment & activate my track.\n\n` +
        `• Name: ${profile.full_name}\n` +
        `• Portal Email: ${profile.email}\n` +
        `• Cohort: ${profile.cohort_label}\n\n` +
        `I am attaching my GTBank transfer receipt here.`
    );

    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#F8FAFC] px-4 py-5 sm:px-6 sm:py-7">
        <header className="w-full max-w-3xl mx-auto flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-[#0F172A] py-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>NIT7ER Academy</span>
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-red-600 py-1.5"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </header>

        <main className="w-full max-w-[520px] mx-auto my-8 space-y-5 workspace-enter">
          <div className="text-center space-y-2.5">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-white border border-slate-200/90 shadow-2xs mx-auto">
              <N7BrandMark size="sm" variant="gold" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-[12px] font-semibold text-amber-800">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span>Pending verification</span>
            </div>
            <h1 className="font-display text-[22px] sm:text-[24px] font-bold text-[#0F172A] tracking-[-0.02em]">
              Welcome, {profile.full_name || profile.email}
            </h1>
            <p className="text-[13.5px] text-slate-500 leading-relaxed max-w-md mx-auto">
              Your account (<span className="font-mono text-[#0F172A]">{profile.email}</span>) is created. Your course unlocks right after tuition transfer verification.
            </p>
          </div>

          <BankTransferCard subtitle="Transfer your tuition to the official GTBank account below, then share your receipt on WhatsApp to unlock your workspace." />

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <a
              href={`https://wa.me/2347070763135?text=${verifyText}`}
              target="_blank"
              rel="noreferrer"
              className="btn-press flex-1 h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#12345B] hover:bg-[#0D2847] text-white text-[13.5px] font-semibold shadow-2xs"
            >
              <MessageCircle className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
              <span>Send receipt on WhatsApp ({FOUNDER_INFO.name.split(' ')[0]})</span>
            </a>
            <button
              type="button"
              onClick={() => router.refresh()}
              className="btn-press h-11 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-white border border-slate-200 text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </main>

        <div aria-hidden="true" className="h-4" />
      </div>
    );
  }

  // ==================== STATE 2: VETTED WITH 0 TRACKS ====================
  if (!isAdmin && activeEnrollments.length === 0) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#F8FAFC] px-4 py-5 sm:px-6">
        <header className="w-full max-w-3xl mx-auto flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-[#0F172A]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>NIT7ER Academy</span>
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-red-600"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </header>

        <main className="w-full max-w-[440px] mx-auto bg-white border border-slate-200/90 rounded-2xl p-7 text-center space-y-4 shadow-xs workspace-enter">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-slate-50 border border-slate-200/80 mx-auto">
            <N7BrandMark size="sm" variant="gold" />
          </div>
          <h1 className="font-display text-[20px] font-bold text-[#0F172A]">
            No active track assigned yet
          </h1>
          <p className="text-[13.5px] text-slate-500 leading-relaxed">
            Your account ({profile.email}) is verified. Tap below to message NIT7ER Admissions so we assign your cohort course.
          </p>
          <a
            href={`https://wa.me/2347070763135?text=${encodeURIComponent(
              `Hello NIT7ER Academy! My Student Portal (${profile.email}) is verified — please assign my enrolled track.`
            )}`}
            target="_blank"
            rel="noreferrer"
            className="btn-press w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#12345B] hover:bg-[#0D2847] text-white text-[13.5px] font-semibold"
          >
            <MessageCircle className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
            <span>Message Admissions on WhatsApp</span>
          </a>
        </main>

        <div aria-hidden="true" className="h-4" />
      </div>
    );
  }

  // ==================== STATE 3: ENROLLED WORKSPACE ====================
  const pinnedAnnouncements = visibleAnnouncements.filter((a) => a.pinned);
  const liveCount = visibleSessions.filter((s) => s.is_live).length;
  const tuition = currentEnrollment
    ? tuitionStatusMeta(
        currentEnrollment.payment_status || 'unpaid',
        currentEnrollment.amount_paid_ngn || 0
      )
    : null;

  const navItems: {
    id: PortalSectionTab;
    label: string;
    count: number;
    hasLive?: boolean;
    icon: typeof Video;
  }[] = [
    {
      id: 'classes',
      label: 'Classes',
      count: visibleSessions.length,
      hasLive: liveCount > 0,
      icon: Video,
    },
    { id: 'homework', label: 'Homework', count: visibleHomework.length, icon: BookOpen },
    { id: 'projects', label: 'Projects', count: visibleProjects.length, icon: FolderGit2 },
  ];
  if (visibleAnnouncements.length > 0) {
    navItems.push({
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

  const sectionHeaderMap: Record<PortalSectionTab, { title: string; subtitle: string }> = {
    classes: {
      title: 'Online Classes',
      subtitle: `Live links and recordings for ${selectedTrackCode}`,
    },
    homework: {
      title: 'Homework',
      subtitle: `Weekly tasks and submissions for ${selectedTrackCode}`,
    },
    projects: {
      title: 'Projects',
      subtitle: `Hands-on sprints and capstone deliverables for ${selectedTrackCode}`,
    },
    updates: {
      title: 'Updates',
      subtitle: `Announcements for ${selectedTrackCode} and your cohort`,
    },
  };

  const activeHeader = sectionHeaderMap[effectiveTab];
  const activeSubForDrawer = activeAssignment
    ? submissionByAssignment.get(activeAssignment.id)
    : undefined;
  const progressPct =
    trackAssignments.length > 0
      ? Math.round((trackSubmittedCount / trackAssignments.length) * 100)
      : 0;

  const renderAssignmentRows = (
    items: PortalAssignment[],
    emptyTitle: string,
    emptyDesc: string
  ) => {
    if (items.length === 0) {
      return (
        <div className="px-6 py-16 text-center space-y-1.5">
          <p className="text-[14px] font-semibold text-[#0F172A]">{emptyTitle}</p>
          <p className="text-[13px] text-slate-500 max-w-md mx-auto">{emptyDesc}</p>
        </div>
      );
    }

    return (
      <div className="divide-y divide-slate-100">
        {items.map((assignment) => {
          const sub = submissionByAssignment.get(assignment.id);
          return (
            <button
              key={assignment.id}
              type="button"
              onClick={() => openAssignmentDrawer(assignment)}
              className="portal-row w-full px-4 sm:px-6 lg:px-8 py-4 hover:bg-slate-50/90 text-left flex items-center justify-between gap-4 group"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[14.5px] font-semibold text-[#0F172A] group-hover:text-[#1769AA] transition-colors">
                    {assignment.title}
                  </span>
                </div>
                <p className="text-[12.5px] text-slate-500 truncate max-w-2xl">
                  Due {formatDateTime(assignment.due_at)} · {assignment.max_score} pts
                  {sub?.feedback ? ` · Feedback available` : ''}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {sub ? (
                  <span
                    className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold tabular-nums border ${
                      sub.status === 'reviewed'
                        ? 'bg-emerald-50 border-emerald-200/80 text-emerald-700'
                        : sub.status === 'needs_revision'
                          ? 'bg-amber-50 border-amber-200/80 text-amber-800'
                          : 'bg-sky-50 border-sky-200/80 text-sky-700'
                    }`}
                  >
                    {sub.score !== null && sub.score !== undefined
                      ? `${sub.score}/${assignment.max_score}`
                      : sub.status === 'needs_revision'
                        ? 'Revision'
                        : 'Submitted'}
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 text-[11.5px] font-medium">
                    To do
                  </span>
                )}
                <ChevronRight
                  className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors"
                  aria-hidden="true"
                />
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-white text-[#0F172A]">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden lg:flex lg:flex-col w-[252px] shrink-0 bg-[#F8FAFC] border-r border-slate-200/80 h-screen sticky top-0 select-none">
        {/* Track Identity Header */}
        <div className="px-4 py-3.5 border-b border-slate-200/70 space-y-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <N7BrandMark size="sm" variant="gold" />
            <div className="min-w-0">
              <span className="font-mono text-[11px] font-bold text-[#1769AA] block leading-tight">
                {selectedTrackCode}
              </span>
              <p className="font-display text-[13.5px] font-bold text-[#0F172A] leading-tight truncate">
                {currentTrackMeta?.title || 'Student Portal'}
              </p>
            </div>
          </div>

          {/* Track Switcher ONLY when student has 2+ tracks */}
          {!isAdmin && activeEnrollments.length > 1 && (
            <select
              aria-label="Switch enrolled track"
              value={selectedTrackCode}
              onChange={(e) => {
                setSelectedTrackCode(e.target.value);
                setActiveAssignmentId(null);
              }}
              className="portal-input w-full h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-[12px] font-semibold text-[#0F172A]"
            >
              {activeEnrollments.map((enroll) => {
                const meta = ALL_PROGRAMS_BY_CODE.get(enroll.program_code);
                return (
                  <option key={enroll.id} value={enroll.program_code}>
                    {enroll.program_code} — {meta?.title || enroll.program_code}
                  </option>
                );
              })}
            </select>
          )}
        </div>

        {/* Navigation */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-6">
          <nav aria-label="Course workspace navigation" className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = effectiveTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSectionTab(item.id)}
                  className={`w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-[13.5px] transition-colors ${
                    active
                      ? 'bg-slate-200/75 text-[#0F172A] font-semibold'
                      : 'text-slate-600 hover:bg-slate-100/90 hover:text-[#0F172A] font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#12345B]' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    {item.hasLive && (
                      <span
                        className="w-2 h-2 rounded-full bg-emerald-500 pulse-ring"
                        title="Class live now"
                      />
                    )}
                    <span className="text-[11px] font-medium tabular-nums text-slate-400">
                      {item.count}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Subtle Course Progress (only shown when assignments exist) */}
          {trackAssignments.length > 0 && (
            <div className="px-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="font-medium text-slate-500">Coursework</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                  {trackSubmittedCount}/{trackAssignments.length}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200/90 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#12345B] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              {trackAverageGrade !== null && (
                <p className="text-[11.5px] text-slate-500 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-[#E6AD3C]" aria-hidden="true" />
                  <span>
                    Average score:{' '}
                    <strong className="text-[#0F172A] tabular-nums">{trackAverageGrade}%</strong>
                  </span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Sidebar Footer */}
        <div className="p-2.5 border-t border-slate-200/70 space-y-1.5">
          {tuition && (
            <div className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200/80 flex items-center gap-2 text-[12px]">
              <span className={`w-2 h-2 rounded-full shrink-0 ${tuition.dot}`} />
              <span className={`font-medium truncate tabular-nums ${tuition.text}`}>
                {tuition.label}
              </span>
            </div>
          )}

          <Link
            href="/"
            className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-[12.5px] font-medium text-slate-600 hover:bg-slate-100 hover:text-[#0F172A] transition-colors"
          >
            <Home className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>Academy website</span>
          </Link>

          <div className="pt-2 border-t border-slate-200/60 px-2 py-1 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-[#0F172A] truncate">
                {profile.full_name || 'Student'}
              </p>
              <p className="text-[11px] text-slate-400 truncate">{profile.email}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE TOP HEADER */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-white/90 backdrop-blur-md border-b border-slate-200/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <N7BrandMark size="sm" variant="gold" />
          <div className="min-w-0">
            <span className="font-mono text-[10.5px] font-bold text-[#1769AA] block leading-none">
              {selectedTrackCode}
            </span>
            <span className="font-display text-[14.5px] font-bold text-[#0F172A] truncate block leading-tight">
              {activeHeader.title}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {!isAdmin && activeEnrollments.length > 1 && (
            <select
              aria-label="Switch enrolled track"
              value={selectedTrackCode}
              onChange={(e) => {
                setSelectedTrackCode(e.target.value);
                setActiveAssignmentId(null);
              }}
              className="h-8 px-2 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[11px] font-bold text-[#12345B]"
            >
              {activeEnrollments.map((e) => (
                <option key={e.id} value={e.program_code}>
                  {e.program_code}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* MAIN CONTENT CANVAS */}
      <main className="flex-1 min-w-0 flex flex-col pb-24 lg:pb-12">
        {/* Owner Admin Read-Only Preview Strip */}
        {isAdmin && (
          <div className="px-4 sm:px-6 lg:px-8 py-2.5 bg-amber-50/90 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-amber-900">
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Read-only student preview</span>
              </span>
              <select
                aria-label="Choose track to preview"
                value={selectedTrackCode}
                onChange={(e) => {
                  setSelectedTrackCode(e.target.value);
                  setActiveAssignmentId(null);
                }}
                className="h-8 px-2.5 rounded-lg bg-white border border-amber-300/80 text-[12.5px] font-semibold text-[#0F172A]"
              >
                {ALL_PROGRAMS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} — {p.title}
                  </option>
                ))}
              </select>
            </div>
            <Link
              href="/portal/admin"
              className="h-8 px-3 rounded-lg bg-[#12345B] hover:bg-[#0D2847] text-white text-[12px] font-semibold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#E6AD3C]" aria-hidden="true" />
              <span>Back to Admin</span>
            </Link>
          </div>
        )}

        {/* Desktop Header */}
        <div className="hidden lg:flex items-center justify-between gap-4 px-8 h-16 border-b border-slate-200/80 shrink-0">
          <div className="min-w-0">
            <h1 className="font-display text-[18px] font-bold text-[#0F172A] tracking-[-0.02em] leading-tight">
              {activeHeader.title}
            </h1>
            <p className="text-[12.5px] text-slate-500 mt-0.5 truncate">
              {activeHeader.subtitle}
            </p>
          </div>
          <span className="text-[12px] font-medium text-slate-400">
            {profile.cohort_label}
          </span>
        </div>

        {/* Pinned Notice Strip (only if a pinned announcement exists for this track) */}
        {pinnedAnnouncements.length > 0 && effectiveTab !== 'updates' && (
          <div className="px-4 sm:px-6 lg:px-8 py-2.5 bg-[#F4F8FC] border-b border-slate-200/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 text-[13px]">
              <Pin className="w-3.5 h-3.5 text-[#E6AD3C] shrink-0" aria-hidden="true" />
              <span className="font-semibold text-[#0F172A] shrink-0">
                {pinnedAnnouncements[0].title}:
              </span>
              <span className="text-slate-600 truncate">{pinnedAnnouncements[0].body}</span>
            </div>
            <button
              type="button"
              onClick={() => setSectionTab('updates')}
              className="text-[12px] font-semibold text-[#1769AA] hover:underline shrink-0"
            >
              Read
            </button>
          </div>
        )}

        {/* ==================== TAB: ONLINE CLASSES ==================== */}
        {effectiveTab === 'classes' && (
          <section className="workspace-enter flex-1">
            {visibleSessions.length === 0 ? (
              <div className="px-6 py-16 text-center space-y-1.5">
                <p className="text-[14px] font-semibold text-[#0F172A]">
                  No online classes scheduled yet
                </p>
                <p className="text-[13px] text-slate-500 max-w-md mx-auto">
                  Live meeting links and recordings for {selectedTrackCode} will show up here as soon as your instructor posts them.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleSessions.map((session) => (
                  <article
                    key={session.id}
                    className={`portal-row px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      session.is_live ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {session.is_live && (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 pulse-ring" />
                            <span>LIVE</span>
                          </span>
                        )}
                        <h2 className="text-[15px] font-semibold text-[#0F172A]">
                          {session.title}
                        </h2>
                      </div>

                      <p className="text-[12.5px] text-slate-500 tabular-nums">
                        {formatDateTime(session.scheduled_at)} · {session.duration_minutes} mins
                      </p>

                      {session.notes && (
                        <p className="text-[13px] text-slate-600 leading-relaxed max-w-2xl pt-0.5">
                          {session.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {session.recording_url && (
                        <a
                          href={session.recording_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-slate-700 inline-flex items-center gap-1.5"
                        >
                          <span>Recording</span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        </a>
                      )}
                      <a
                        href={session.meeting_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-press h-9 px-4 rounded-lg bg-[#12345B] hover:bg-[#0D2847] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-2xs"
                      >
                        <Video className="w-3.5 h-3.5 text-[#E6AD3C]" aria-hidden="true" />
                        <span>{session.is_live ? 'Join live' : 'Open link'}</span>
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ==================== TAB: HOMEWORK ==================== */}
        {effectiveTab === 'homework' && (
          <section className="workspace-enter flex-1">
            {renderAssignmentRows(
              visibleHomework,
              'No homework posted yet',
              `Weekly homework briefs for ${selectedTrackCode} will appear here when published.`
            )}
          </section>
        )}

        {/* ==================== TAB: PROJECTS ==================== */}
        {effectiveTab === 'projects' && (
          <section className="workspace-enter flex-1">
            {renderAssignmentRows(
              visibleProjects,
              'No projects posted yet',
              `Hands-on sprint projects and capstone briefs for ${selectedTrackCode} will appear here.`
            )}
          </section>
        )}

        {/* ==================== TAB: UPDATES ==================== */}
        {effectiveTab === 'updates' && visibleAnnouncements.length > 0 && (
          <section className="workspace-enter flex-1 divide-y divide-slate-100">
            {visibleAnnouncements.map((ann) => (
              <article
                key={ann.id}
                className="px-4 sm:px-6 lg:px-8 py-5 space-y-1.5 max-w-3xl"
              >
                <div className="flex items-center gap-2 text-[12px] text-slate-400">
                  {ann.pinned && (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                      <Pin className="w-3 h-3" aria-hidden="true" />
                      <span>Pinned</span>
                    </span>
                  )}
                  <span className="tabular-nums">{formatDateTime(ann.created_at)}</span>
                </div>
                <h2 className="font-display text-[16px] font-bold text-[#0F172A]">
                  {ann.title}
                </h2>
                <p className="text-[14px] text-slate-600 leading-relaxed whitespace-pre-line">
                  {ann.body}
                </p>
              </article>
            ))}
          </section>
        )}
      </main>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav
        aria-label="Student mobile navigation"
        className={`lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 pb-safe grid ${
          navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = effectiveTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSectionTab(item.id)}
              className={`min-h-[56px] pt-2 pb-1.5 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#12345B]' : 'text-slate-400'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" aria-hidden="true" />
                {item.hasLive && (
                  <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-emerald-500" />
                )}
              </div>
              <span className="text-[11px] font-semibold">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* FLOATING MINIMAL TOAST */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-40 pointer-events-none"
      >
        {toast && (
          <div
            role={toast.type === 'err' ? 'alert' : 'status'}
            className={`toast-pop pointer-events-auto max-w-sm px-4 py-3 rounded-xl shadow-lg border flex items-center gap-2.5 text-[13px] font-medium ${
              toast.type === 'ok'
                ? 'bg-[#0F172A] text-white border-slate-800'
                : 'bg-red-600 text-white border-red-700'
            }`}
          >
            {toast.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 text-white shrink-0" aria-hidden="true" />
            )}
            <span className="flex-1">{toast.msg}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss"
              className="text-white/70 hover:text-white"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* SLIDE-OVER BRIEF & SUBMISSION DRAWER */}
      <SlideOverDrawer
        open={Boolean(activeAssignment)}
        onClose={() => setActiveAssignmentId(null)}
        title={activeAssignment?.title || 'Brief'}
        subtitle={
          activeAssignment
            ? `${activeAssignment.program_code} · Due ${formatDateTime(activeAssignment.due_at)} · ${activeAssignment.max_score} pts`
            : undefined
        }
        widthClass="sm:max-w-[520px]"
        footer={
          activeAssignment && !isAdmin ? (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveAssignmentId(null)}
                className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-600"
              >
                Close
              </button>
              <button
                type="button"
                disabled={submitBusy}
                onClick={() => handleSubmissionSave(activeAssignment)}
                className="btn-press h-10 px-4 rounded-lg bg-[#12345B] hover:bg-[#0D2847] text-white text-[13px] font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {submitBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5 text-[#E6AD3C]" aria-hidden="true" />
                    <span>{activeSubForDrawer ? 'Update submission' : 'Submit work'}</span>
                  </>
                )}
              </button>
            </div>
          ) : undefined
        }
      >
        {activeAssignment && (
          <div className="space-y-5">
            {/* Instructions */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Brief instructions
              </span>
              <p className="text-[14px] text-slate-700 leading-relaxed whitespace-pre-line">
                {activeAssignment.instructions}
              </p>
              {activeAssignment.resource_url && (
                <a
                  href={activeAssignment.resource_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1769AA] hover:underline pt-1"
                >
                  <span>Open starter resource</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            {/* Grade & Instructor Feedback */}
            {activeSubForDrawer &&
              (activeSubForDrawer.score !== null || activeSubForDrawer.feedback) && (
                <div className="p-4 rounded-xl bg-emerald-50/75 border border-emerald-200/80 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-emerald-900">
                      Instructor review
                    </span>
                    {activeSubForDrawer.score !== null &&
                      activeSubForDrawer.score !== undefined && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[12px] font-bold tabular-nums">
                          {activeSubForDrawer.score} / {activeAssignment.max_score}
                        </span>
                      )}
                  </div>
                  {activeSubForDrawer.feedback && (
                    <p className="text-[13.5px] text-emerald-950 leading-relaxed whitespace-pre-line">
                      {activeSubForDrawer.feedback}
                    </p>
                  )}
                </div>
              )}

            {/* Submission Form (Students only) */}
            {isAdmin ? (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200/80 text-[13px] text-amber-900">
                Preview mode — student submission inputs are disabled for Owner Admin.
              </div>
            ) : (
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                  Your submission
                </span>

                {submitError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-50 border border-red-200/80 text-[13px] text-red-700 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="dr-sub-url"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Repository, live demo, or doc link
                  </label>
                  <input
                    id="dr-sub-url"
                    type="url"
                    value={draftUrl}
                    onChange={(e) => setDraftUrl(e.target.value)}
                    placeholder="https://github.com/yourhandle/project"
                    className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="dr-sub-notes"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Notes (optional)
                  </label>
                  <textarea
                    id="dr-sub-notes"
                    rows={3}
                    maxLength={PORTAL_LIMITS.MAX_NOTES_LENGTH}
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder="What you built, how to test it, or any questions..."
                    className="portal-input w-full px-3 py-2 rounded-xl border border-slate-200 text-[13.5px]"
                  />
                </div>

                {/* 4 MB Drag & Drop / Tap File Picker */}
                <div className="space-y-2">
                  <span className="block text-[13px] font-medium text-slate-700">
                    Attachment (max {PORTAL_LIMITS.MAX_FILE_SIZE_LABEL})
                  </span>

                  <label
                    htmlFor="dr-sub-file"
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(true);
                    }}
                    onDragLeave={() => setIsDraggingFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(false);
                      acceptPickedFile(e.dataTransfer.files?.[0] || null);
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 p-5 rounded-xl border border-dashed cursor-pointer transition-colors text-center ${
                      isDraggingFile
                        ? 'border-[#1769AA] bg-[#EEF7FC]/60'
                        : 'border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    <FileUp className="w-5 h-5 text-slate-400" aria-hidden="true" />
                    <span className="text-[13px] font-semibold text-[#0F172A]">
                      {draftFile
                        ? `${draftFile.name} (${formatFileSize(draftFile.size)})`
                        : 'Drop a file here or click to browse'}
                    </span>
                    <span className="text-[11.5px] text-slate-400">
                      PDF, ZIP, DOCX, PNG, JPG, WEBP, MD, TXT · up to 4 MB
                    </span>
                    <input
                      id="dr-sub-file"
                      type="file"
                      accept={PORTAL_LIMITS.ALLOWED_EXTENSIONS.join(',')}
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>

                  {!draftFile &&
                    activeSubForDrawer?.file_path &&
                    activeSubForDrawer.file_name &&
                    !clearExistingFile && (
                      <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-[12.5px]">
                        <button
                          type="button"
                          disabled={downloadBusyId === activeSubForDrawer.id}
                          onClick={() => handleDownloadAttachment(activeSubForDrawer.id)}
                          className="inline-flex items-center gap-1.5 font-semibold text-[#1769AA] hover:underline truncate"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {activeSubForDrawer.file_name} (
                            {formatFileSize(activeSubForDrawer.file_size_bytes || 0)})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setClearExistingFile(true)}
                          className="inline-flex items-center gap-1 text-red-600 hover:underline font-medium shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    )}
                </div>
              </div>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
