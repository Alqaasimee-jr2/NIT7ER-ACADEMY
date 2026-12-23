'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Users,
  Inbox,
  Video,
  BookOpen,
  Megaphone,
  Award,
  CheckCircle2,
  XCircle,
  Trash2,
  Pin,
  Radio,
  Download,
  ExternalLink,
  AlertCircle,
  Eye,
  Plus,
  Search,
  Wallet,
  ShieldCheck,
  LogOut,
  ChevronDown,
  ChevronUp,
  Edit3,
  MessageCircle,
} from 'lucide-react';
import {
  FACULTIES,
  formatNaira,
  getProgramTuitionAmountNgn,
} from '@/data/academyData';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { formatFileSize } from '@/lib/portal/limits';
import type {
  PaymentStatus,
  PortalAnnouncement,
  PortalApplication,
  PortalAssignment,
  PortalClassSession,
  PortalEnrollment,
  PortalPreapprovedEmail,
  PortalProfile,
  PortalSubmission,
} from '@/lib/portal/types';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';

interface AdminConsoleClientProps {
  adminProfile: PortalProfile;
  applications: PortalApplication[];
  profiles: PortalProfile[];
  enrollments: PortalEnrollment[];
  preapproved: PortalPreapprovedEmail[];
  sessions: PortalClassSession[];
  assignments: PortalAssignment[];
  announcements: PortalAnnouncement[];
  submissions: PortalSubmission[];
}

const ALL_TRACKS = FACULTIES.flatMap((fac) =>
  fac.programs.map((prog) => ({
    code: prog.code,
    title: prog.title,
    facultyBadge: fac.badge,
    tuitionNgn: getProgramTuitionAmountNgn(prog.code),
    trialOnly: Boolean(prog.trialOnly),
  }))
);

const TRACK_BY_CODE = new Map(ALL_TRACKS.map((t) => [t.code, t]));

type AdminTab = 'students' | 'applications' | 'content' | 'grading';
type ContentSubTab = 'sessions' | 'assignments' | 'announcements';

interface StudentDraft {
  vetted: boolean;
  codes: string[];
  paymentStatus: PaymentStatus;
  amountPaidNgn: string;
  paymentNote: string;
}

interface AppApprovalDraft {
  programCode: string;
  paymentStatus: PaymentStatus;
  amountPaidNgn: string;
  paymentNote: string;
}

function formatDt(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
}

function paymentBadgeStyle(status: PaymentStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'paid':
      return {
        label: 'Paid',
        classes: 'bg-emerald-50 border-emerald-200 text-emerald-800',
      };
    case 'partial':
      return {
        label: 'Partial',
        classes: 'bg-amber-50 border-amber-200 text-amber-900',
      };
    case 'scholarship':
      return {
        label: 'Scholarship',
        classes: 'bg-[#EEF7FC] border-[#1769AA]/30 text-[#1769AA]',
      };
    default:
      return {
        label: 'Unpaid',
        classes: 'bg-slate-100 border-slate-200 text-slate-700',
      };
  }
}

export function AdminConsoleClient({
  adminProfile,
  applications: initialApplications,
  profiles: initialProfiles,
  enrollments: initialEnrollments,
  preapproved: initialPreapproved,
  sessions: initialSessions,
  assignments: initialAssignments,
  announcements: initialAnnouncements,
  submissions: initialSubmissions,
}: AdminConsoleClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>('students');
  const [contentSubTab, setContentSubTab] = useState<ContentSubTab>('sessions');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Roster & Filters
  const [profiles, setProfiles] = useState<PortalProfile[]>(() =>
    initialProfiles.filter((p) => p.role !== 'admin')
  );
  const [enrollments, setEnrollments] = useState<PortalEnrollment[]>(initialEnrollments);
  const [preapproved, setPreapproved] = useState<PortalPreapprovedEmail[]>(() =>
    initialPreapproved.filter((p) => p.role !== 'admin')
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [trackFilter, setTrackFilter] = useState<string>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<string>('ALL');
  const [showAllTracksBreakdown, setShowAllTracksBreakdown] = useState(false);
  const [showPreForm, setShowPreForm] = useState(false);
  const [expandedTrackEditorId, setExpandedTrackEditorId] = useState<string | null>(null);

  // Student row edit drafts
  const [studentEdits, setStudentEdits] = useState<Record<string, StudentDraft>>(() => {
    const map: Record<string, StudentDraft> = {};
    for (const p of initialProfiles) {
      if (p.role === 'admin') continue;
      const activeEnrolls = initialEnrollments.filter(
        (e) => e.user_id === p.id && e.status === 'active'
      );
      const primary = activeEnrolls[0];
      map[p.id] = {
        vetted: p.vetted,
        codes: activeEnrolls.map((e) => e.program_code),
        paymentStatus: primary?.payment_status ?? 'unpaid',
        amountPaidNgn: String(primary?.amount_paid_ngn ?? 0),
        paymentNote: primary?.payment_note ?? '',
      };
    }
    return map;
  });

  // Pre-whitelist form (strictly student role only — no Admin role option)
  const [preEmail, setPreEmail] = useState('');
  const [preName, setPreName] = useState('');
  const [preCodes, setPreCodes] = useState<string[]>(['SWE-100']);
  const [prePaymentStatus, setPrePaymentStatus] = useState<PaymentStatus>('paid');
  const [preAmountPaid, setPreAmountPaid] = useState<string>(
    String(getProgramTuitionAmountNgn('SWE-100'))
  );
  const [prePaymentNote, setPrePaymentNote] = useState('');

  // Applications state
  const [applications, setApplications] = useState(initialApplications);
  const [appDrafts, setAppDrafts] = useState<Record<string, AppApprovalDraft>>(() => {
    const map: Record<string, AppApprovalDraft> = {};
    for (const a of initialApplications) {
      const code = a.program_code || ALL_TRACKS[0]?.code || 'SWE-100';
      map[a.id] = {
        programCode: code,
        paymentStatus: 'paid',
        amountPaidNgn: String(getProgramTuitionAmountNgn(code)),
        paymentNote: '',
      };
    }
    return map;
  });

  // Content Manager state
  const [sessions, setSessions] = useState(initialSessions);
  const [assignments, setAssignments] = useState(initialAssignments);
  const [announcements, setAnnouncements] = useState(initialAnnouncements);

  // New session form
  const [sessCode, setSessCode] = useState(ALL_TRACKS[0]?.code || 'SWE-100');
  const [sessTitle, setSessTitle] = useState('');
  const [sessMeetingUrl, setSessMeetingUrl] = useState('');
  const [sessRecordingUrl, setSessRecordingUrl] = useState('');
  const [sessDate, setSessDate] = useState('');
  const [sessDuration, setSessDuration] = useState('90');
  const [sessLive, setSessLive] = useState(false);
  const [sessNotes, setSessNotes] = useState('');

  // New assignment form
  const [assignCode, setAssignCode] = useState(ALL_TRACKS[0]?.code || 'SWE-100');
  const [assignType, setAssignType] = useState<'homework' | 'project'>('homework');
  const [assignTitle, setAssignTitle] = useState('');
  const [assignInstructions, setAssignInstructions] = useState('');
  const [assignResourceUrl, setAssignResourceUrl] = useState('');
  const [assignDue, setAssignDue] = useState('');
  const [assignMaxScore, setAssignMaxScore] = useState('100');

  // New announcement form
  const [annCode, setAnnCode] = useState('ALL');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(true);

  // Grading state
  const [submissions, setSubmissions] = useState(initialSubmissions);
  const [gradeFilter, setGradeFilter] = useState<'pending' | 'all'>('pending');
  const [gradeDrafts, setGradeDrafts] = useState<
    Record<string, { score: string; status: 'reviewed' | 'needs_revision'; feedback: string }>
  >(() => {
    const map: Record<
      string,
      { score: string; status: 'reviewed' | 'needs_revision'; feedback: string }
    > = {};
    for (const s of initialSubmissions) {
      map[s.id] = {
        score: s.score !== null && s.score !== undefined ? String(s.score) : '',
        status: s.status === 'needs_revision' ? 'needs_revision' : 'reviewed',
        feedback: s.feedback || '',
      };
    }
    return map;
  });

  const notify = (type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
  };

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push('/portal/login');
    router.refresh();
  };

  // --- Computed Real Student & Payment Analytics (Admin excluded, zero double-counting) ---
  const signedUpEmailSet = useMemo(
    () => new Set(profiles.map((p) => p.email.trim().toLowerCase())),
    [profiles]
  );

  const awaitingPreapproved = useMemo(
    () =>
      preapproved.filter(
        (pre) => !signedUpEmailSet.has(pre.email.trim().toLowerCase())
      ),
    [preapproved, signedUpEmailSet]
  );

  const activeEnrollmentsByUser = useMemo(() => {
    const map = new Map<string, PortalEnrollment[]>();
    for (const e of enrollments) {
      if (e.status !== 'active') continue;
      const list = map.get(e.user_id) || [];
      list.push(e);
      map.set(e.user_id, list);
    }
    return map;
  }, [enrollments]);

  const metrics = useMemo(() => {
    const signedUpVetted = profiles.filter((p) => p.vetted).length;
    const pendingVerification = profiles.filter((p) => !p.vetted).length;
    const awaitingSignup = awaitingPreapproved.length;
    const totalStudents = signedUpVetted + awaitingSignup + pendingVerification;

    let paidCount = 0;
    let partialCount = 0;
    let unpaidCount = 0;
    let scholarshipCount = 0;
    let totalTuitionNgn = 0;

    // Count signed-up students once by their best payment status & recorded amount
    for (const p of profiles) {
      const userEnrolls = activeEnrollmentsByUser.get(p.id) || [];
      if (userEnrolls.length === 0) {
        unpaidCount += 1;
        continue;
      }
      const statuses = new Set(userEnrolls.map((e) => e.payment_status));
      if (statuses.has('paid')) paidCount += 1;
      else if (statuses.has('partial')) partialCount += 1;
      else if (statuses.has('scholarship')) scholarshipCount += 1;
      else unpaidCount += 1;

      // Sum recorded payment once per student (if enrolled in multiple tracks with same ledger amount, take max or sum unique; taking highest recorded per track if distinct)
      const highestForStudent = userEnrolls.reduce(
        (max, e) => Math.max(max, Number(e.amount_paid_ngn) || 0),
        0
      );
      totalTuitionNgn += highestForStudent;
    }

    // Add pre-whitelisted students awaiting sign-up
    for (const pre of awaitingPreapproved) {
      if (pre.payment_status === 'paid') paidCount += 1;
      else if (pre.payment_status === 'partial') partialCount += 1;
      else if (pre.payment_status === 'scholarship') scholarshipCount += 1;
      else unpaidCount += 1;
      totalTuitionNgn += Number(pre.amount_paid_ngn) || 0;
    }

    // Per-program counts
    const programStats = ALL_TRACKS.map((track) => {
      let signedUp = 0;
      let awaiting = 0;
      let paid = 0;

      for (const p of profiles) {
        const match = (activeEnrollmentsByUser.get(p.id) || []).find(
          (e) => e.program_code === track.code
        );
        if (match) {
          signedUp += 1;
          if (match.payment_status === 'paid') paid += 1;
        }
      }

      for (const pre of awaitingPreapproved) {
        if ((pre.program_codes || []).includes(track.code)) {
          awaiting += 1;
          if (pre.payment_status === 'paid') paid += 1;
        }
      }

      return {
        ...track,
        signedUp,
        awaiting,
        total: signedUp + awaiting,
        paid,
      };
    });

    return {
      totalStudents,
      signedUpVetted,
      pendingVerification,
      awaitingSignup,
      paidCount,
      partialCount,
      unpaidCount,
      scholarshipCount,
      totalTuitionNgn,
      programStats,
    };
  }, [profiles, activeEnrollmentsByUser, awaitingPreapproved]);

  const visibleProgramChips = useMemo(() => {
    const active = metrics.programStats.filter((p) => p.total > 0);
    if (showAllTracksBreakdown) return metrics.programStats;
    return active.length > 0 ? active : metrics.programStats.slice(0, 4);
  }, [metrics.programStats, showAllTracksBreakdown]);

  // Filtered rosters
  const filteredSignedUp = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (
        q &&
        !p.full_name.toLowerCase().includes(q) &&
        !p.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      const draft = studentEdits[p.id];
      const activeEnrolls = activeEnrollmentsByUser.get(p.id) || [];
      const codes = draft?.codes ?? activeEnrolls.map((e) => e.program_code);
      const payStatus =
        draft?.paymentStatus ?? activeEnrolls[0]?.payment_status ?? 'unpaid';

      if (trackFilter !== 'ALL' && !codes.includes(trackFilter)) return false;
      if (paymentFilter !== 'ALL' && payStatus !== paymentFilter) return false;
      return true;
    });
  }, [
    profiles,
    searchQuery,
    trackFilter,
    paymentFilter,
    studentEdits,
    activeEnrollmentsByUser,
  ]);

  const filteredAwaiting = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return awaitingPreapproved.filter((pre) => {
      if (
        q &&
        !(pre.full_name || '').toLowerCase().includes(q) &&
        !pre.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (trackFilter !== 'ALL' && !(pre.program_codes || []).includes(trackFilter)) {
        return false;
      }
      if (paymentFilter !== 'ALL' && pre.payment_status !== paymentFilter) {
        return false;
      }
      return true;
    });
  }, [awaitingPreapproved, searchQuery, trackFilter, paymentFilter]);

  const profileById = useMemo(() => {
    const m = new Map<string, PortalProfile>();
    for (const p of profiles) m.set(p.id, p);
    return m;
  }, [profiles]);

  const assignmentById = useMemo(() => {
    const m = new Map<string, PortalAssignment>();
    for (const a of assignments) m.set(a.id, a);
    return m;
  }, [assignments]);

  const pendingAppsCount = applications.filter((a) => a.status === 'pending').length;
  const pendingGradesCount = submissions.filter((s) => s.status === 'submitted').length;

  // --- Handlers: Pre-Whitelist ---
  const togglePreCode = (code: string) => {
    setPreCodes((prev) => {
      const next = prev.includes(code)
        ? prev.filter((c) => c !== code)
        : [...prev, code];
      if (next.length === 1 && prePaymentStatus === 'paid') {
        setPreAmountPaid(String(getProgramTuitionAmountNgn(next[0])));
      }
      return next;
    });
  };

  const handleLoadPreapproveForEdit = (pre: PortalPreapprovedEmail) => {
    setPreEmail(pre.email);
    setPreName(pre.full_name || '');
    setPreCodes(pre.program_codes.length > 0 ? pre.program_codes : ['SWE-100']);
    setPrePaymentStatus(pre.payment_status || 'unpaid');
    setPreAmountPaid(String(pre.amount_paid_ngn ?? 0));
    setPrePaymentNote(pre.payment_note || '');
    setShowPreForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddPreapprove = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('preapprove-add');
    setToast(null);
    try {
      const res = await fetch('/api/portal/admin/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'preapprove',
          email: preEmail,
          fullName: preName,
          programCodes: preCodes,
          paymentStatus: prePaymentStatus,
          amountPaidNgn: Number(preAmountPaid) || 0,
          paymentNote: prePaymentNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to pre-whitelist student.');

      setPreapproved((prev) => [
        data.preapproved,
        ...prev.filter((p) => p.email !== data.preapproved.email),
      ]);
      setPreEmail('');
      setPreName('');
      setPrePaymentNote('');
      setShowPreForm(false);
      notify(
        'ok',
        `Saved ${data.preapproved.email} (${prePaymentStatus.toUpperCase()})${
          data.autoActivatedAccount
            ? ' and immediately unlocked their Student Portal.'
            : ' — their portal will unlock automatically when they sign up.'
        }`
      );
      router.refresh();
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeletePreapprove = async (id: string) => {
    setBusyKey(`pre-del-${id}`);
    setToast(null);
    try {
      const res = await fetch('/api/portal/admin/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_preapprove', preapproveId: id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      setPreapproved((prev) => prev.filter((p) => p.id !== id));
      notify('ok', 'Removed email from pre-whitelist.');
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusyKey(null);
    }
  };

  // --- Handlers: Student Roster ---
  const updateStudentDraft = (userId: string, patch: Partial<StudentDraft>) => {
    setStudentEdits((prev) => {
      const curr = prev[userId] || {
        vetted: false,
        codes: [],
        paymentStatus: 'unpaid' as PaymentStatus,
        amountPaidNgn: '0',
        paymentNote: '',
      };
      return { ...prev, [userId]: { ...curr, ...patch } };
    });
  };

  const toggleStudentCode = (userId: string, code: string) => {
    setStudentEdits((prev) => {
      const curr = prev[userId] || {
        vetted: false,
        codes: [],
        paymentStatus: 'unpaid' as PaymentStatus,
        amountPaidNgn: '0',
        paymentNote: '',
      };
      const nextCodes = curr.codes.includes(code)
        ? curr.codes.filter((c) => c !== code)
        : [...curr.codes, code];
      return { ...prev, [userId]: { ...curr, codes: nextCodes } };
    });
  };

  const handleSaveStudent = async (userId: string) => {
    const draft = studentEdits[userId];
    if (!draft) return;
    setBusyKey(`stu-${userId}`);
    setToast(null);
    try {
      const res = await fetch('/api/portal/admin/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_student',
          userId,
          vetted: draft.vetted,
          programCodes: draft.codes,
          paymentStatus: draft.paymentStatus,
          amountPaidNgn: Number(draft.amountPaidNgn) || 0,
          paymentNote: draft.paymentNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save student updates.');

      setProfiles((prev) =>
        prev.map((p) => (p.id === userId ? { ...p, vetted: data.vetted } : p))
      );
      if (Array.isArray(data.enrollments)) {
        setEnrollments((prev) => [
          ...prev.filter((e) => e.user_id !== userId),
          ...(data.enrollments as PortalEnrollment[]),
        ]);
      }
      notify('ok', 'Student access, tracks, and payment ledger saved.');
      router.refresh();
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusyKey(null);
    }
  };

  // --- Handlers: Applications ---
  const updateAppDraft = (appId: string, patch: Partial<AppApprovalDraft>) => {
    setAppDrafts((prev) => {
      const curr = prev[appId] || {
        programCode: 'SWE-100',
        paymentStatus: 'paid' as PaymentStatus,
        amountPaidNgn: '20000',
        paymentNote: '',
      };
      const next = { ...curr, ...patch };
      if (patch.programCode && next.paymentStatus === 'paid') {
        next.amountPaidNgn = String(getProgramTuitionAmountNgn(patch.programCode));
      }
      if (patch.paymentStatus === 'unpaid' || patch.paymentStatus === 'scholarship') {
        next.amountPaidNgn = '0';
      } else if (patch.paymentStatus === 'paid' && Number(next.amountPaidNgn) === 0) {
        next.amountPaidNgn = String(getProgramTuitionAmountNgn(next.programCode));
      }
      return { ...prev, [appId]: next };
    });
  };

  const handleAppDecision = async (appId: string, action: 'approve' | 'reject') => {
    const draft = appDrafts[appId];
    setBusyKey(`app-${appId}`);
    setToast(null);
    try {
      const res = await fetch(`/api/portal/admin/applications/${appId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          programCode: draft?.programCode,
          paymentStatus: draft?.paymentStatus ?? 'unpaid',
          amountPaidNgn: Number(draft?.amountPaidNgn) || 0,
          paymentNote: draft?.paymentNote ?? '',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed.');

      setApplications((prev) =>
        prev.map((a) =>
          a.id === appId
            ? {
                ...a,
                status: action === 'approve' ? 'approved' : 'rejected',
                program_code: data.programCode || a.program_code,
              }
            : a
        )
      );
      if (data.preapproved) {
        setPreapproved((prev) => [
          data.preapproved,
          ...prev.filter((p) => p.email !== data.preapproved.email),
        ]);
      }
      notify(
        'ok',
        action === 'approve'
          ? `Approved & whitelisted for ${data.programCode}${
              data.autoActivatedAccount
                ? ' (student account unlocked immediately).'
                : '.'
            }`
          : 'Application marked as rejected.'
      );
      router.refresh();
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusyKey(null);
    }
  };

  // --- Handlers: Content Manager ---
  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('sess-create');
    setToast(null);
    try {
      const res = await fetch('/api/portal/admin/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          programCode: sessCode,
          title: sessTitle,
          meetingUrl: sessMeetingUrl,
          recordingUrl: sessRecordingUrl,
          scheduledAt: sessDate ? new Date(sessDate).toISOString() : new Date().toISOString(),
          durationMinutes: Number(sessDuration) || 90,
          isLive: sessLive,
          notes: sessNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to publish class link.');

      setSessions((prev) => [data.session, ...prev]);
      setSessTitle('');
      setSessMeetingUrl('');
      setSessRecordingUrl('');
      setSessNotes('');
      setSessLive(false);
      notify('ok', `Online class link published for ${sessCode}.`);
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleLive = async (session: PortalClassSession) => {
    setBusyKey(`sess-live-${session.id}`);
    try {
      const res = await fetch(`/api/portal/admin/sessions/${session.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isLive: !session.is_live }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed.');
      setSessions((prev) =>
        prev.map((s) => (s.id === session.id ? data.session : s))
      );
      notify(
        'ok',
        data.session.is_live
          ? `"${session.title}" is now marked LIVE.`
          : `"${session.title}" is no longer live.`
      );
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteSession = async (id: string) => {
    setBusyKey(`sess-del-${id}`);
    try {
      const res = await fetch(`/api/portal/admin/sessions/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      setSessions((prev) => prev.filter((s) => s.id !== id));
      notify('ok', 'Class session deleted.');
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('assign-create');
    setToast(null);
    try {
      const res = await fetch('/api/portal/admin/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          programCode: assignCode,
          type: assignType,
          title: assignTitle,
          instructions: assignInstructions,
          resourceUrl: assignResourceUrl,
          dueAt: assignDue ? new Date(assignDue).toISOString() : undefined,
          maxScore: Number(assignMaxScore) || 100,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to publish assignment.');

      setAssignments((prev) => [data.assignment, ...prev]);
      setAssignTitle('');
      setAssignInstructions('');
      setAssignResourceUrl('');
      setAssignDue('');
      notify('ok', `Published ${assignType} for ${assignCode}.`);
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteAssignment = async (id: string) => {
    setBusyKey(`assign-del-${id}`);
    try {
      const res = await fetch(`/api/portal/admin/assignments/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      setAssignments((prev) => prev.filter((a) => a.id !== id));
      notify('ok', 'Assignment deleted.');
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('ann-create');
    setToast(null);
    try {
      const res = await fetch('/api/portal/admin/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          programCode: annCode,
          title: annTitle,
          body: annBody,
          pinned: annPinned,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to publish announcement.');

      setAnnouncements((prev) => [data.announcement, ...prev]);
      setAnnTitle('');
      setAnnBody('');
      notify('ok', 'Announcement published to enrolled students.');
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePin = async (ann: PortalAnnouncement) => {
    setBusyKey(`ann-pin-${ann.id}`);
    try {
      const res = await fetch(`/api/portal/admin/announcements/${ann.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinned: !ann.pinned }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed.');
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === ann.id ? data.announcement : a))
      );
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    setBusyKey(`ann-del-${id}`);
    try {
      const res = await fetch(`/api/portal/admin/announcements/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      notify('ok', 'Announcement deleted.');
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  // --- Handlers: Grading ---
  const handleDownloadSubmission = async (submissionId: string) => {
    setBusyKey(`dl-${submissionId}`);
    try {
      const res = await fetch(`/api/portal/submissions/${submissionId}/download`);
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not sign download.');
      window.open(data.url, '_blank', 'noopener,noreferrer');
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveGrade = async (sub: PortalSubmission) => {
    const draft = gradeDrafts[sub.id];
    if (!draft) return;
    setBusyKey(`grade-${sub.id}`);
    setToast(null);
    try {
      const res = await fetch(`/api/portal/admin/submissions/${sub.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          score: draft.score === '' ? null : Number(draft.score),
          status: draft.status,
          feedback: draft.feedback,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save grade.');

      setSubmissions((prev) =>
        prev.map((s) => (s.id === sub.id ? data.submission : s))
      );
      notify('ok', 'Grade and feedback saved for student.');
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const filteredSubmissions = useMemo(() => {
    if (gradeFilter === 'pending') {
      return submissions.filter((s) => s.status === 'submitted');
    }
    return submissions;
  }, [submissions, gradeFilter]);

  return (
    <div className="space-y-8">
      <Breadcrumbs
        items={[
          { label: 'NIT7ER Academy', href: '/' },
          { label: 'Owner Admin Console' },
        ]}
      />

      {/* Owner Header */}
      <section className="rounded-2xl sm:rounded-3xl bg-[#12345B] text-white p-6 sm:p-8 shadow-lg border border-[#1769AA]/30 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6AD3C] text-[#12345B] text-xs font-bold">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Owner-Locked Admin</span>
            </span>
            <span className="text-xs text-white/80 font-mono">
              {adminProfile.email}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            NIT7ER Academy Operations
          </h1>
          <p className="text-sm text-white/85 max-w-2xl">
            Track real student enrollment counts, confirm GTBank tuition payments, publish class links &amp; homework, and grade submissions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/portal?preview=1"
            className="btn-press min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-sm font-semibold text-white transition-colors"
          >
            <Eye className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
            <span>Preview Student View</span>
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="btn-press min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-sm font-semibold text-white transition-colors"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </section>

      {/* Executive Overview Metrics */}
      <section aria-label="Academy enrollment and tuition summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#64748B] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
            <span>Total Students</span>
          </span>
          <p className="font-display text-3xl font-extrabold text-[#12345B]">
            {metrics.totalStudents}
          </p>
          <p className="text-xs text-[#475569]">
            {metrics.signedUpVetted} active · {metrics.awaitingSignup} awaiting sign-up
            {metrics.pendingVerification > 0 ? ` · ${metrics.pendingVerification} pending` : ''}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#64748B] flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            <span>Recorded Tuition</span>
          </span>
          <p className="font-display text-3xl font-extrabold text-emerald-700">
            {formatNaira(metrics.totalTuitionNgn)}
          </p>
          <p className="text-xs text-[#475569]">
            GTBank ledger across active &amp; whitelisted students
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#64748B] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
            <span>Payment Breakdown</span>
          </span>
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">
              Paid: {metrics.paidCount}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900">
              Partial: {metrics.partialCount}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700">
              Unpaid: {metrics.unpaidCount}
            </span>
            {metrics.scholarshipCount > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-[#EEF7FC] border border-[#1769AA]/30 text-[#1769AA]">
                Scholarship: {metrics.scholarshipCount}
              </span>
            )}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#64748B] flex items-center gap-1.5">
            <Inbox className="w-3.5 h-3.5 text-[#E6AD3C]" aria-hidden="true" />
            <span>Pending Queue</span>
          </span>
          <p className="font-display text-3xl font-extrabold text-[#12345B]">
            {pendingAppsCount + pendingGradesCount + metrics.pendingVerification}
          </p>
          <p className="text-xs text-[#475569]">
            {pendingAppsCount} apps · {pendingGradesCount} grades · {metrics.pendingVerification} unvetted
          </p>
        </div>
      </section>

      {/* Per-Program Headcount Chips */}
      <section aria-label="Students enrolled per program" className="p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#12345B]">
              Students Per Program
            </h2>
            <p className="text-xs text-[#64748B]">
              Click any program to filter the student roster below (counts exclude your admin account).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAllTracksBreakdown((v) => !v)}
            className="text-xs font-semibold text-[#1769AA] hover:text-[#12345B] underline underline-offset-4 py-1"
          >
            {showAllTracksBreakdown ? 'Show active tracks only' : 'Show all 13 tracks'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setTrackFilter('ALL');
              setTab('students');
            }}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              trackFilter === 'ALL'
                ? 'bg-[#12345B] text-white border-[#12345B]'
                : 'bg-[#FAFCFE] text-[#12345B] border-[#D9E6F0] hover:border-[#1769AA]'
            }`}
          >
            All Programs ({metrics.totalStudents})
          </button>
          {visibleProgramChips.map((prog) => {
            const active = trackFilter === prog.code;
            return (
              <button
                key={prog.code}
                type="button"
                onClick={() => {
                  setTrackFilter(prog.code);
                  setTab('students');
                }}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#12345B] text-white border-[#12345B]'
                    : 'bg-white text-[#12345B] border-[#D9E6F0] hover:border-[#1769AA]'
                }`}
              >
                <span className={`font-mono font-bold ${active ? 'text-[#E6AD3C]' : 'text-[#1769AA]'}`}>
                  {prog.code}
                </span>
                <span className="max-w-[180px] truncate hidden sm:inline">{prog.title}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    active ? 'bg-[#E6AD3C] text-[#12345B]' : 'bg-[#EEF7FC] text-[#12345B]'
                  }`}
                >
                  {prog.total}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Accessible Status Toast */}
      <div aria-live="polite" aria-atomic="true">
        {toast && (
          <div
            role={toast.type === 'err' ? 'alert' : 'status'}
            className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-sm ${
              toast.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {toast.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
              )}
              <span className="font-medium">{toast.msg}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-xs font-bold underline px-2 py-1"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Main Accessible Tablist */}
      <div
        role="tablist"
        aria-label="Admin console sections"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {[
          {
            id: 'students' as const,
            label: 'Students & Payments',
            badge: metrics.totalStudents,
            icon: Users,
          },
          {
            id: 'applications' as const,
            label: 'Applications',
            badge: pendingAppsCount,
            icon: Inbox,
          },
          {
            id: 'content' as const,
            label: 'Publish Content',
            badge: sessions.length + assignments.length,
            icon: BookOpen,
          },
          {
            id: 'grading' as const,
            label: 'Grading Queue',
            badge: pendingGradesCount,
            icon: Award,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`btn-press min-h-[52px] px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all text-sm font-bold ${
                active
                  ? 'bg-[#12345B] text-white border-[#12345B] shadow-sm'
                  : 'bg-white text-[#12345B] border-[#D9E6F0] hover:border-[#1769AA]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#E6AD3C]' : 'text-[#1769AA]'}`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  active ? 'bg-[#E6AD3C] text-[#12345B]' : 'bg-[#EEF7FC] text-[#1769AA]'
                }`}
              >
                {item.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: STUDENTS & PAYMENTS */}
      {tab === 'students' && (
        <div role="tabpanel" className="space-y-6">
          {/* Toolbar */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#D9E6F0] flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
              <div>
                <label
                  htmlFor="roster-search"
                  className="block text-xs font-semibold text-[#12345B] mb-1"
                >
                  Search Student
                </label>
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[#64748B] absolute left-3 top-3.5"
                    aria-hidden="true"
                  />
                  <input
                    id="roster-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Name or email..."
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA] focus:ring-2 focus:ring-[#1769AA]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="roster-track-filter"
                  className="block text-xs font-semibold text-[#12345B] mb-1"
                >
                  Program Track
                </label>
                <select
                  id="roster-track-filter"
                  value={trackFilter}
                  onChange={(e) => setTrackFilter(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#12345B] focus:outline-none focus:border-[#1769AA]"
                >
                  <option value="ALL">All Programs</option>
                  {ALL_TRACKS.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.code} — {t.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="roster-payment-filter"
                  className="block text-xs font-semibold text-[#12345B] mb-1"
                >
                  Payment Status
                </label>
                <select
                  id="roster-payment-filter"
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#12345B] focus:outline-none focus:border-[#1769AA]"
                >
                  <option value="ALL">All Payment Statuses</option>
                  <option value="paid">Paid</option>
                  <option value="partial">Partial Installment</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="scholarship">Scholarship</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPreForm((v) => !v)}
              aria-expanded={showPreForm}
              className="btn-press min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
              <span>{showPreForm ? 'Close Whitelist Form' : 'Whitelist & Record Payment'}</span>
            </button>
          </div>

          {/* Collapsible Pre-Whitelist & Payment Form (Strictly Student Role Only) */}
          {showPreForm && (
            <section className="p-6 rounded-2xl bg-[#FAFCFE] border-2 border-[#1769AA]/30 shadow-sm space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-[#12345B]">
                  Pre-Whitelist Student &amp; Record GTBank Payment
                </h2>
                <p className="text-sm text-[#475569] mt-0.5">
                  Add or update a student&apos;s email after confirming their WhatsApp transfer receipt. If they haven&apos;t created a portal account yet, their track and payment status unlock automatically on sign-up.
                </p>
              </div>

              <form onSubmit={handleAddPreapprove} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="pre-email"
                      className="block text-sm font-semibold text-[#12345B] mb-1"
                    >
                      Student Email <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="pre-email"
                      type="email"
                      required
                      value={preEmail}
                      onChange={(e) => setPreEmail(e.target.value)}
                      placeholder="student@domain.com"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D9E6F0] text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pre-name"
                      className="block text-sm font-semibold text-[#12345B] mb-1"
                    >
                      Student Full Name
                    </label>
                    <input
                      id="pre-name"
                      type="text"
                      value={preName}
                      onChange={(e) => setPreName(e.target.value)}
                      placeholder="e.g. Ibrahim Adeyemi"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D9E6F0] text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-semibold text-[#12345B] mb-2">
                    Assign Program Track(s) <span className="text-red-600">*</span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {ALL_TRACKS.map((t) => {
                      const active = preCodes.includes(t.code);
                      return (
                        <button
                          key={t.code}
                          type="button"
                          onClick={() => togglePreCode(t.code)}
                          aria-pressed={active}
                          className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-[#12345B] text-white border-[#12345B]'
                              : 'bg-white text-[#12345B] border-[#D9E6F0] hover:border-[#1769AA]'
                          }`}
                        >
                          <span className={active ? 'text-[#E6AD3C] font-mono mr-1' : 'text-[#1769AA] font-mono mr-1'}>
                            {t.code}
                          </span>
                          <span>{t.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#D9E6F0]">
                  <div>
                    <label
                      htmlFor="pre-pay-status"
                      className="block text-sm font-semibold text-[#12345B] mb-1"
                    >
                      Payment Status
                    </label>
                    <select
                      id="pre-pay-status"
                      value={prePaymentStatus}
                      onChange={(e) => {
                        const next = e.target.value as PaymentStatus;
                        setPrePaymentStatus(next);
                        if (next === 'unpaid' || next === 'scholarship') {
                          setPreAmountPaid('0');
                        } else if (next === 'paid' && preCodes.length === 1) {
                          setPreAmountPaid(String(getProgramTuitionAmountNgn(preCodes[0])));
                        }
                      }}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D9E6F0] text-sm text-[#12345B] focus:outline-none focus:border-[#1769AA]"
                    >
                      <option value="paid">Paid in Full</option>
                      <option value="partial">Partial Installment</option>
                      <option value="unpaid">Unpaid</option>
                      <option value="scholarship">Scholarship / Waived</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="pre-pay-amount"
                      className="block text-sm font-semibold text-[#12345B] mb-1"
                    >
                      Amount Paid (₦ NGN)
                    </label>
                    <input
                      id="pre-pay-amount"
                      type="number"
                      min={0}
                      max={10000000}
                      step={500}
                      value={preAmountPaid}
                      onChange={(e) => setPreAmountPaid(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D9E6F0] text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="pre-pay-note"
                      className="block text-sm font-semibold text-[#12345B] mb-1"
                    >
                      Receipt / Transfer Note
                    </label>
                    <input
                      id="pre-pay-note"
                      type="text"
                      maxLength={300}
                      value={prePaymentNote}
                      onChange={(e) => setPrePaymentNote(e.target.value)}
                      placeholder="e.g. GTBank transfer confirmed on WhatsApp"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D9E6F0] text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={busyKey === 'preapprove-add' || preCodes.length === 0}
                    className="btn-press min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                    <span>
                      {busyKey === 'preapprove-add' ? 'Saving...' : 'Save Student & Payment'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPreForm(false)}
                    className="min-h-[44px] px-4 py-2 rounded-full border border-[#D9E6F0] text-sm font-semibold text-[#475569] hover:text-[#12345B]"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Signed-Up Students Roster */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-[#12345B]">
                Registered Student Accounts ({filteredSignedUp.length})
              </h2>
              <span className="text-xs text-[#64748B]">
                Students who have already created their portal login
              </span>
            </div>

            {filteredSignedUp.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white border border-[#D9E6F0] text-center space-y-2">
                <p className="text-sm font-semibold text-[#12345B]">
                  {profiles.length === 0
                    ? 'No students have created their portal login yet.'
                    : 'No registered students match the current filter.'}
                </p>
                <p className="text-xs text-[#64748B]">
                  {profiles.length === 0
                    ? 'Any student you pre-whitelisted below will appear here automatically as soon as they sign up.'
                    : 'Try clearing the search box or switching the program/payment filter.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredSignedUp.map((stu) => {
                  const draft = studentEdits[stu.id] || {
                    vetted: stu.vetted,
                    codes: [],
                    paymentStatus: 'unpaid' as PaymentStatus,
                    amountPaidNgn: '0',
                    paymentNote: '',
                  };
                  const payBadge = paymentBadgeStyle(draft.paymentStatus);
                  const trackEditorOpen = expandedTrackEditorId === stu.id;

                  return (
                    <article
                      key={stu.id}
                      className="p-5 sm:p-6 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-lg font-bold text-[#12345B]">
                              {stu.full_name || 'Unnamed Student'}
                            </h3>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                draft.vetted
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-amber-50 border-amber-200 text-amber-900'
                              }`}
                            >
                              {draft.vetted ? 'Vetted Access' : 'Pending Verification'}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${payBadge.classes}`}
                            >
                              {payBadge.label}
                              {Number(draft.amountPaidNgn) > 0
                                ? ` · ${formatNaira(Number(draft.amountPaidNgn))}`
                                : ''}
                            </span>
                          </div>
                          <p className="text-sm text-[#475569] font-mono">
                            {stu.email}
                            {stu.phone ? ` · ${stu.phone}` : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={busyKey === `stu-${stu.id}`}
                          onClick={() => handleSaveStudent(stu.id)}
                          className="btn-press min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold shrink-0 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                          <span>
                            {busyKey === `stu-${stu.id}` ? 'Saving...' : 'Save Changes'}
                          </span>
                        </button>
                      </div>

                      {/* Controls Grid: Vetted + Payment Ledger */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#D9E6F0]">
                        <div className="flex items-end">
                          <label className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] flex items-center gap-2.5 cursor-pointer text-sm font-semibold text-[#12345B]">
                            <input
                              type="checkbox"
                              checked={draft.vetted}
                              onChange={(e) =>
                                updateStudentDraft(stu.id, { vetted: e.target.checked })
                              }
                              className="w-4 h-4 accent-[#12345B]"
                            />
                            <span>Portal Access Vetted</span>
                          </label>
                        </div>

                        <div>
                          <label
                            htmlFor={`stu-pay-status-${stu.id}`}
                            className="block text-xs font-semibold text-[#64748B] mb-1"
                          >
                            Payment Status
                          </label>
                          <select
                            id={`stu-pay-status-${stu.id}`}
                            value={draft.paymentStatus}
                            onChange={(e) => {
                              const next = e.target.value as PaymentStatus;
                              const nextAmt =
                                next === 'unpaid' || next === 'scholarship'
                                  ? '0'
                                  : next === 'paid' &&
                                      Number(draft.amountPaidNgn) === 0 &&
                                      draft.codes.length > 0
                                    ? String(getProgramTuitionAmountNgn(draft.codes[0]))
                                    : draft.amountPaidNgn;
                              updateStudentDraft(stu.id, {
                                paymentStatus: next,
                                amountPaidNgn: nextAmt,
                              });
                            }}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#12345B]"
                          >
                            <option value="paid">Paid in Full</option>
                            <option value="partial">Partial Installment</option>
                            <option value="unpaid">Unpaid</option>
                            <option value="scholarship">Scholarship</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor={`stu-pay-amt-${stu.id}`}
                            className="block text-xs font-semibold text-[#64748B] mb-1"
                          >
                            Amount Paid (₦)
                          </label>
                          <input
                            id={`stu-pay-amt-${stu.id}`}
                            type="number"
                            min={0}
                            max={10000000}
                            step={500}
                            value={draft.amountPaidNgn}
                            onChange={(e) =>
                              updateStudentDraft(stu.id, { amountPaidNgn: e.target.value })
                            }
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`stu-pay-note-${stu.id}`}
                            className="block text-xs font-semibold text-[#64748B] mb-1"
                          >
                            Receipt / Transfer Note
                          </label>
                          <input
                            id={`stu-pay-note-${stu.id}`}
                            type="text"
                            maxLength={300}
                            value={draft.paymentNote}
                            onChange={(e) =>
                              updateStudentDraft(stu.id, { paymentNote: e.target.value })
                            }
                            placeholder="GTBank transfer note..."
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                          />
                        </div>
                      </div>

                      {/* Compact Active Tracks + Expandable Track Picker */}
                      <div className="pt-2 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                              Enrolled Tracks:
                            </span>
                            {draft.codes.length === 0 ? (
                              <span className="text-xs text-amber-800 font-medium">
                                None assigned yet
                              </span>
                            ) : (
                              draft.codes.map((code) => {
                                const info = TRACK_BY_CODE.get(code);
                                return (
                                  <span
                                    key={code}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF7FC] border border-[#1769AA]/30 text-xs font-semibold text-[#12345B]"
                                  >
                                    <span className="font-mono font-bold text-[#1769AA]">
                                      {code}
                                    </span>
                                    {info && <span>{info.title}</span>}
                                  </span>
                                );
                              })
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTrackEditorId(trackEditorOpen ? null : stu.id)
                            }
                            aria-expanded={trackEditorOpen}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1769AA] hover:text-[#12345B] py-1.5 px-2.5 rounded-lg hover:bg-[#EEF7FC]"
                          >
                            <span>{trackEditorOpen ? 'Hide Track Picker' : 'Manage Tracks'}</span>
                            {trackEditorOpen ? (
                              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>

                        {trackEditorOpen && (
                          <div className="p-3.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] flex flex-wrap gap-2">
                            {ALL_TRACKS.map((t) => {
                              const active = draft.codes.includes(t.code);
                              return (
                                <button
                                  key={t.code}
                                  type="button"
                                  onClick={() => toggleStudentCode(stu.id, t.code)}
                                  aria-pressed={active}
                                  className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                                    active
                                      ? 'bg-[#12345B] text-white border-[#12345B]'
                                      : 'bg-white text-[#12345B] border-[#D9E6F0] hover:border-[#1769AA]'
                                  }`}
                                >
                                  <span className={active ? 'text-[#E6AD3C] font-mono mr-1' : 'text-[#1769AA] font-mono mr-1'}>
                                    {t.code}
                                  </span>
                                  <span>{t.title}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Pre-Whitelisted (Awaiting Sign-Up) */}
          <section className="space-y-4 pt-4 border-t border-[#D9E6F0]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-[#12345B]">
                Pre-Whitelisted — Awaiting Student Sign-Up ({filteredAwaiting.length})
              </h2>
              <span className="text-xs text-[#64748B]">
                Approved students who haven&apos;t created their portal password yet
              </span>
            </div>

            {filteredAwaiting.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white border border-[#D9E6F0] text-center text-sm text-[#64748B]">
                No pre-whitelisted students waiting to sign up for this filter.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredAwaiting.map((pre) => {
                  const payBadge = paymentBadgeStyle(pre.payment_status || 'unpaid');
                  return (
                    <article
                      key={pre.id}
                      className="p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-bold text-[#12345B]">
                            {pre.full_name || 'Pre-Whitelisted Student'}
                          </h3>
                          <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-900 text-xs font-semibold">
                            Awaiting Sign-Up
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${payBadge.classes}`}
                          >
                            {payBadge.label}
                            {Number(pre.amount_paid_ngn) > 0
                              ? ` · ${formatNaira(Number(pre.amount_paid_ngn))}`
                              : ''}
                          </span>
                        </div>
                        <p className="text-sm font-mono text-[#1769AA]">{pre.email}</p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {(pre.program_codes || []).map((code) => {
                            const info = TRACK_BY_CODE.get(code);
                            return (
                              <span
                                key={code}
                                className="px-2.5 py-0.5 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] text-xs font-semibold text-[#12345B]"
                              >
                                <span className="font-mono text-[#1769AA] mr-1">{code}</span>
                                {info?.title}
                              </span>
                            );
                          })}
                        </div>
                        {pre.payment_note && (
                          <p className="text-xs text-[#475569]">
                            <strong>Payment Note:</strong> {pre.payment_note}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadPreapproveForEdit(pre)}
                          className="btn-press min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] hover:border-[#1769AA] text-sm font-semibold text-[#12345B]"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
                          <span>Edit Payment / Tracks</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `pre-del-${pre.id}`}
                          onClick={() => handleDeletePreapprove(pre.id)}
                          className="btn-press min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 text-sm font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: APPLICATIONS (/apply Intake) */}
      {tab === 'applications' && (
        <section role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-extrabold text-[#12345B]">
                Intake Applications ({applications.length})
              </h2>
              <p className="text-sm text-[#64748B]">
                Once a student sends their GTBank receipt on WhatsApp, confirm their payment here and click Approve to whitelist them automatically.
              </p>
            </div>
          </div>

          {applications.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white border border-[#D9E6F0] text-center text-sm text-[#64748B]">
              No applications received yet. Submissions from <code className="font-mono">/apply</code> appear here automatically.
            </div>
          ) : (
            <div className="space-y-4">
              {applications.map((app) => {
                const draft = appDrafts[app.id] || {
                  programCode: app.program_code || 'SWE-100',
                  paymentStatus: 'paid' as PaymentStatus,
                  amountPaidNgn: String(getProgramTuitionAmountNgn(app.program_code || 'SWE-100')),
                  paymentNote: '',
                };

                return (
                  <article
                    key={app.id}
                    className="p-5 sm:p-6 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-4"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1.5 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="px-2.5 py-0.5 rounded bg-[#12345B] text-[#E6AD3C] font-mono font-bold">
                            {app.ref_code}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold uppercase ${
                              app.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : app.status === 'rejected'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {app.status}
                          </span>
                          <span className="text-[#64748B]">{formatDt(app.created_at)}</span>
                        </div>
                        <h3 className="font-display text-lg font-bold text-[#12345B]">
                          {app.full_name}
                        </h3>
                        <p className="text-sm text-[#475569]">
                          <span className="font-mono text-[#1769AA]">{app.email}</span>
                          {app.phone ? ` · ${app.phone}` : ''}
                        </p>
                        <p className="text-sm text-[#475569]">
                          <strong>Applied Track:</strong> {app.program} ({app.faculty}) ·{' '}
                          <strong>Level:</strong> {app.experience || 'N/A'}
                        </p>
                        {app.goals && (
                          <p className="text-sm text-[#64748B] italic">&ldquo;{app.goals}&rdquo;</p>
                        )}
                      </div>

                      {app.phone && (
                        <a
                          href={`https://wa.me/${app.phone.replace(/[^0-9]/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] hover:border-[#1769AA] text-xs font-semibold text-[#12345B] shrink-0"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
                          <span>Message on WhatsApp</span>
                        </a>
                      )}
                    </div>

                    {/* Inline Approval + Payment Recording Bar */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[#D9E6F0]">
                      <div>
                        <label
                          htmlFor={`app-track-${app.id}`}
                          className="block text-xs font-semibold text-[#64748B] mb-1"
                        >
                          Assign Program Track
                        </label>
                        <select
                          id={`app-track-${app.id}`}
                          value={draft.programCode}
                          onChange={(e) =>
                            updateAppDraft(app.id, { programCode: e.target.value })
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#12345B]"
                        >
                          {ALL_TRACKS.map((t) => (
                            <option key={t.code} value={t.code}>
                              {t.code} — {t.title} ({formatNaira(t.tuitionNgn)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor={`app-pay-status-${app.id}`}
                          className="block text-xs font-semibold text-[#64748B] mb-1"
                        >
                          Payment Status
                        </label>
                        <select
                          id={`app-pay-status-${app.id}`}
                          value={draft.paymentStatus}
                          onChange={(e) =>
                            updateAppDraft(app.id, {
                              paymentStatus: e.target.value as PaymentStatus,
                            })
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#12345B]"
                        >
                          <option value="paid">Paid in Full</option>
                          <option value="partial">Partial Installment</option>
                          <option value="unpaid">Unpaid (Approve Later)</option>
                          <option value="scholarship">Scholarship</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor={`app-pay-amt-${app.id}`}
                          className="block text-xs font-semibold text-[#64748B] mb-1"
                        >
                          Amount Paid (₦)
                        </label>
                        <input
                          id={`app-pay-amt-${app.id}`}
                          type="number"
                          min={0}
                          max={10000000}
                          step={500}
                          value={draft.amountPaidNgn}
                          onChange={(e) =>
                            updateAppDraft(app.id, { amountPaidNgn: e.target.value })
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`app-pay-note-${app.id}`}
                          className="block text-xs font-semibold text-[#64748B] mb-1"
                        >
                          Receipt Note
                        </label>
                        <input
                          id={`app-pay-note-${app.id}`}
                          type="text"
                          maxLength={300}
                          value={draft.paymentNote}
                          onChange={(e) =>
                            updateAppDraft(app.id, { paymentNote: e.target.value })
                          }
                          placeholder="GTBank transfer verified..."
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={busyKey === `app-${app.id}`}
                        onClick={() => handleAppDecision(app.id, 'approve')}
                        className="btn-press min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                        <span>
                          {busyKey === `app-${app.id}`
                            ? 'Processing...'
                            : 'Approve, Record Payment & Whitelist'}
                        </span>
                      </button>

                      {app.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyKey === `app-${app.id}`}
                          onClick={() => handleAppDecision(app.id, 'reject')}
                          className="btn-press min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-red-200 text-red-700 hover:bg-red-50 text-sm font-semibold"
                        >
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: PUBLISH CONTENT (Clean 3 Sub-Tabs) */}
      {tab === 'content' && (
        <div role="tabpanel" className="space-y-6">
          <div
            role="tablist"
            aria-label="Content publishing type"
            className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-[#EEF7FC] border border-[#D9E6F0]"
          >
            {[
              { id: 'sessions' as const, label: `Online Class Links (${sessions.length})`, icon: Video },
              { id: 'assignments' as const, label: `Homework & Projects (${assignments.length})`, icon: BookOpen },
              { id: 'announcements' as const, label: `Announcements (${announcements.length})`, icon: Megaphone },
            ].map((sub) => {
              const Icon = sub.icon;
              const active = contentSubTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setContentSubTab(sub.id)}
                  className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                    active
                      ? 'bg-[#12345B] text-white shadow-xs'
                      : 'text-[#12345B] hover:bg-white/70'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 ${active ? 'text-[#E6AD3C]' : 'text-[#1769AA]'}`}
                    aria-hidden="true"
                  />
                  <span>{sub.label}</span>
                </button>
              );
            })}
          </div>

          {/* Sub-Tab A: Online Class Links */}
          {contentSubTab === 'sessions' && (
            <div className="space-y-6">
              <section className="p-6 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-4">
                <h2 className="font-display text-lg font-bold text-[#12345B]">
                  Publish Online Class Link
                </h2>
                <form onSubmit={handleCreateSession} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="sess-track" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Program Track
                      </label>
                      <select
                        id="sess-track"
                        value={sessCode}
                        onChange={(e) => setSessCode(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#12345B]"
                      >
                        {ALL_TRACKS.map((t) => (
                          <option key={t.code} value={t.code}>
                            {t.code} — {t.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="sess-title" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Class Title <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="sess-title"
                        type="text"
                        required
                        maxLength={160}
                        value={sessTitle}
                        onChange={(e) => setSessTitle(e.target.value)}
                        placeholder="e.g. Week 1 Live Lab: AI Coding Setup"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="sess-url" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Meeting Link (Google Meet / Zoom / Jitsi) <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="sess-url"
                        type="url"
                        required
                        value={sessMeetingUrl}
                        onChange={(e) => setSessMeetingUrl(e.target.value)}
                        placeholder="https://meet.google.com/..."
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                      />
                    </div>
                    <div>
                      <label htmlFor="sess-rec" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Recording Link (Optional)
                      </label>
                      <input
                        id="sess-rec"
                        type="url"
                        value={sessRecordingUrl}
                        onChange={(e) => setSessRecordingUrl(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="sess-date" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Date &amp; Time <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="sess-date"
                        type="datetime-local"
                        required
                        value={sessDate}
                        onChange={(e) => setSessDate(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                      />
                    </div>
                    <div>
                      <label htmlFor="sess-dur" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Duration (Minutes)
                      </label>
                      <input
                        id="sess-dur"
                        type="number"
                        min={15}
                        max={480}
                        value={sessDuration}
                        onChange={(e) => setSessDuration(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                      />
                    </div>
                    <div className="flex items-end">
                      <label className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] flex items-center gap-2.5 cursor-pointer text-sm font-semibold text-[#12345B]">
                        <input
                          type="checkbox"
                          checked={sessLive}
                          onChange={(e) => setSessLive(e.target.checked)}
                          className="w-4 h-4 accent-[#12345B]"
                        />
                        <span>Mark as LIVE NOW</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="sess-notes" className="block text-sm font-semibold text-[#12345B] mb-1">
                      Session Notes / Agenda (Optional)
                    </label>
                    <input
                      id="sess-notes"
                      type="text"
                      maxLength={2000}
                      value={sessNotes}
                      onChange={(e) => setSessNotes(e.target.value)}
                      placeholder="What students should prepare before joining..."
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busyKey === 'sess-create'}
                    className="btn-press min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold disabled:opacity-50"
                  >
                    <Video className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                    <span>{busyKey === 'sess-create' ? 'Publishing...' : 'Publish Class Link'}</span>
                  </button>
                </form>
              </section>

              <section className="space-y-3">
                <h3 className="font-display text-base font-bold text-[#12345B]">
                  Published Class Links ({sessions.length})
                </h3>
                {sessions.length === 0 ? (
                  <p className="p-6 rounded-2xl bg-white border border-[#D9E6F0] text-sm text-[#64748B] text-center">
                    No class links published yet.
                  </p>
                ) : (
                  sessions.map((s) => (
                    <div
                      key={s.id}
                      className="p-4 rounded-2xl bg-white border border-[#D9E6F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="px-2 py-0.5 rounded bg-[#12345B] text-white font-mono font-bold">
                            {s.program_code}
                          </span>
                          <span className="text-[#475569]">{formatDt(s.scheduled_at)}</span>
                          {s.is_live && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                              LIVE NOW
                            </span>
                          )}
                        </div>
                        <p className="font-display text-base font-bold text-[#12345B]">{s.title}</p>
                        <a
                          href={s.meeting_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-mono text-[#1769AA] underline break-all"
                        >
                          {s.meeting_url}
                        </a>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyKey === `sess-live-${s.id}`}
                          onClick={() => handleToggleLive(s)}
                          className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border ${
                            s.is_live
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-[#EEF7FC] text-[#12345B] border-[#D9E6F0] hover:border-[#1769AA]'
                          }`}
                        >
                          <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{s.is_live ? 'End Live' : 'Set Live'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `sess-del-${s.id}`}
                          onClick={() => handleDeleteSession(s.id)}
                          aria-label={`Delete class session ${s.title}`}
                          className="min-h-[40px] px-3 py-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </section>
            </div>
          )}

          {/* Sub-Tab B: Homework & Projects */}
          {contentSubTab === 'assignments' && (
            <div className="space-y-6">
              <section className="p-6 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-4">
                <h2 className="font-display text-lg font-bold text-[#12345B]">
                  Publish Homework or Project Brief
                </h2>
                <form onSubmit={handleCreateAssignment} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="assign-track" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Program Track
                      </label>
                      <select
                        id="assign-track"
                        value={assignCode}
                        onChange={(e) => setAssignCode(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#12345B]"
                      >
                        {ALL_TRACKS.map((t) => (
                          <option key={t.code} value={t.code}>
                            {t.code} — {t.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="assign-type" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Type
                      </label>
                      <select
                        id="assign-type"
                        value={assignType}
                        onChange={(e) =>
                          setAssignType(e.target.value === 'project' ? 'project' : 'homework')
                        }
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#12345B]"
                      >
                        <option value="homework">Homework</option>
                        <option value="project">Project / Sprint Capstone</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="assign-score" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Max Score
                      </label>
                      <input
                        id="assign-score"
                        type="number"
                        min={1}
                        max={1000}
                        value={assignMaxScore}
                        onChange={(e) => setAssignMaxScore(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="assign-title" className="block text-sm font-semibold text-[#12345B] mb-1">
                      Title <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="assign-title"
                      type="text"
                      required
                      maxLength={160}
                      value={assignTitle}
                      onChange={(e) => setAssignTitle(e.target.value)}
                      placeholder="e.g. Week 1 Homework: Spec-First Prompt Audit"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                    />
                  </div>

                  <div>
                    <label htmlFor="assign-instructions" className="block text-sm font-semibold text-[#12345B] mb-1">
                      Instructions &amp; Deliverables <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="assign-instructions"
                      rows={4}
                      required
                      maxLength={8000}
                      value={assignInstructions}
                      onChange={(e) => setAssignInstructions(e.target.value)}
                      placeholder="Write clear steps and explain what students should submit (link or 4 MB attachment)..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="assign-resource" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Starter Resource Link (Optional)
                      </label>
                      <input
                        id="assign-resource"
                        type="url"
                        value={assignResourceUrl}
                        onChange={(e) => setAssignResourceUrl(e.target.value)}
                        placeholder="https://github.com/..."
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                      />
                    </div>
                    <div>
                      <label htmlFor="assign-due" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Due Date &amp; Time (Optional)
                      </label>
                      <input
                        id="assign-due"
                        type="datetime-local"
                        value={assignDue}
                        onChange={(e) => setAssignDue(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busyKey === 'assign-create'}
                    className="btn-press min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold disabled:opacity-50"
                  >
                    <BookOpen className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                    <span>
                      {busyKey === 'assign-create' ? 'Publishing...' : 'Publish Brief'}
                    </span>
                  </button>
                </form>
              </section>

              <section className="space-y-3">
                <h3 className="font-display text-base font-bold text-[#12345B]">
                  Published Homework &amp; Projects ({assignments.length})
                </h3>
                {assignments.length === 0 ? (
                  <p className="p-6 rounded-2xl bg-white border border-[#D9E6F0] text-sm text-[#64748B] text-center">
                    No homework or projects published yet.
                  </p>
                ) : (
                  assignments.map((a) => (
                    <div
                      key={a.id}
                      className="p-4 rounded-2xl bg-white border border-[#D9E6F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="px-2 py-0.5 rounded bg-[#12345B] text-white font-mono font-bold">
                            {a.program_code}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#EEF7FC] text-[#1769AA] font-bold uppercase">
                            {a.type}
                          </span>
                          <span className="text-[#475569]">
                            Due: {formatDt(a.due_at)} · Max {a.max_score} pts
                          </span>
                        </div>
                        <p className="font-display text-base font-bold text-[#12345B]">
                          {a.title}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={busyKey === `assign-del-${a.id}`}
                        onClick={() => handleDeleteAssignment(a.id)}
                        aria-label={`Delete assignment ${a.title}`}
                        className="min-h-[40px] px-3 py-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 self-start sm:self-center"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
              </section>
            </div>
          )}

          {/* Sub-Tab C: Announcements */}
          {contentSubTab === 'announcements' && (
            <div className="space-y-6">
              <section className="p-6 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-4">
                <h2 className="font-display text-lg font-bold text-[#12345B]">
                  Post Student Announcement
                </h2>
                <form onSubmit={handleCreateAnnouncement} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="ann-track" className="block text-sm font-semibold text-[#12345B] mb-1">
                        Target Audience
                      </label>
                      <select
                        id="ann-track"
                        value={annCode}
                        onChange={(e) => setAnnCode(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#12345B]"
                      >
                        <option value="ALL">All Enrolled Students (Academy-Wide)</option>
                        {ALL_TRACKS.map((t) => (
                          <option key={t.code} value={t.code}>
                            {t.code} Only — {t.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-end">
                      <label className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] flex items-center gap-2.5 cursor-pointer text-sm font-semibold text-[#12345B]">
                        <input
                          type="checkbox"
                          checked={annPinned}
                          onChange={(e) => setAnnPinned(e.target.checked)}
                          className="w-4 h-4 accent-[#12345B]"
                        />
                        <span>Pin at top of student updates</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="ann-title" className="block text-sm font-semibold text-[#12345B] mb-1">
                      Headline <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="ann-title"
                      type="text"
                      required
                      maxLength={160}
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      placeholder="e.g. Orientation Kickoff Reminder — Jan 20"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                    />
                  </div>

                  <div>
                    <label htmlFor="ann-body" className="block text-sm font-semibold text-[#12345B] mb-1">
                      Message <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="ann-body"
                      rows={3}
                      required
                      maxLength={8000}
                      value={annBody}
                      onChange={(e) => setAnnBody(e.target.value)}
                      placeholder="Share schedule updates, reminders, or helpful notes..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busyKey === 'ann-create'}
                    className="btn-press min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold disabled:opacity-50"
                  >
                    <Megaphone className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                    <span>
                      {busyKey === 'ann-create' ? 'Posting...' : 'Post Announcement'}
                    </span>
                  </button>
                </form>
              </section>

              <section className="space-y-3">
                <h3 className="font-display text-base font-bold text-[#12345B]">
                  Published Announcements ({announcements.length})
                </h3>
                {announcements.length === 0 ? (
                  <p className="p-6 rounded-2xl bg-white border border-[#D9E6F0] text-sm text-[#64748B] text-center">
                    No announcements posted yet.
                  </p>
                ) : (
                  announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="p-4 rounded-2xl bg-white border border-[#D9E6F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="px-2 py-0.5 rounded bg-[#12345B] text-white font-mono font-bold">
                            {ann.program_code || 'ALL STUDENTS'}
                          </span>
                          {ann.pinned && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                              Pinned
                            </span>
                          )}
                          <span className="text-[#64748B]">{formatDt(ann.created_at)}</span>
                        </div>
                        <p className="font-display text-base font-bold text-[#12345B]">
                          {ann.title}
                        </p>
                        <p className="text-sm text-[#475569]">{ann.body}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyKey === `ann-pin-${ann.id}`}
                          onClick={() => handleTogglePin(ann)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] text-xs font-bold text-[#12345B]"
                        >
                          <Pin className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
                          <span>{ann.pinned ? 'Unpin' : 'Pin'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `ann-del-${ann.id}`}
                          onClick={() => handleDeleteAnnouncement(ann.id)}
                          aria-label={`Delete announcement ${ann.title}`}
                          className="min-h-[40px] px-3 py-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: GRADING QUEUE */}
      {tab === 'grading' && (
        <section role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-extrabold text-[#12345B]">
              Student Submissions ({filteredSubmissions.length})
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setGradeFilter('pending')}
                className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold border ${
                  gradeFilter === 'pending'
                    ? 'bg-[#12345B] text-white border-[#12345B]'
                    : 'bg-white border-[#D9E6F0] text-[#475569]'
                }`}
              >
                Needs Review ({pendingGradesCount})
              </button>
              <button
                type="button"
                onClick={() => setGradeFilter('all')}
                className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold border ${
                  gradeFilter === 'all'
                    ? 'bg-[#12345B] text-white border-[#12345B]'
                    : 'bg-white border-[#D9E6F0] text-[#475569]'
                }`}
              >
                All Submissions ({submissions.length})
              </button>
            </div>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white border border-[#D9E6F0] text-center text-sm text-[#64748B]">
              {gradeFilter === 'pending'
                ? 'All caught up — no ungraded submissions waiting.'
                : 'No student submissions received yet.'}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSubmissions.map((sub) => {
                const student = profileById.get(sub.user_id);
                const assignment = assignmentById.get(sub.assignment_id);
                const draft = gradeDrafts[sub.id] || {
                  score: '',
                  status: 'reviewed' as const,
                  feedback: '',
                };

                return (
                  <article
                    key={sub.id}
                    className="p-5 sm:p-6 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="px-2 py-0.5 rounded bg-[#12345B] text-white font-mono font-bold">
                            {assignment?.program_code || 'TRACK'}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EEF7FC] text-[#1769AA] font-bold uppercase">
                            {sub.status.replace('_', ' ')}
                          </span>
                          <span className="text-[#64748B]">
                            Submitted {formatDt(sub.submitted_at)}
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-bold text-[#12345B]">
                          {assignment?.title || 'Assignment'}
                        </h3>
                        <p className="text-sm text-[#475569]">
                          <strong>{student?.full_name || 'Student'}</strong> ({student?.email || sub.user_id})
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {sub.submission_url && (
                          <a
                            href={sub.submission_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] hover:border-[#1769AA] text-xs font-bold text-[#12345B]"
                          >
                            <span>Open Submitted Link</span>
                            <ExternalLink className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
                          </a>
                        )}
                        {sub.file_path && (
                          <button
                            type="button"
                            disabled={busyKey === `dl-${sub.id}`}
                            onClick={() => handleDownloadSubmission(sub.id)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-xs font-bold"
                          >
                            <Download className="w-3.5 h-3.5 text-[#E6AD3C]" aria-hidden="true" />
                            <span>
                              {busyKey === `dl-${sub.id}`
                                ? 'Signing...'
                                : `Download ${sub.file_name || 'File'} (${formatFileSize(sub.file_size_bytes || 0)})`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {sub.notes && (
                      <div className="p-3.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#475569]">
                        <strong className="text-[#12345B]">Student Notes:</strong> {sub.notes}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-3 border-t border-[#D9E6F0]">
                      <div>
                        <label
                          htmlFor={`grade-score-${sub.id}`}
                          className="block text-xs font-semibold text-[#64748B] mb-1"
                        >
                          Score (0–{assignment?.max_score ?? 100})
                        </label>
                        <input
                          id={`grade-score-${sub.id}`}
                          type="number"
                          min={0}
                          max={assignment?.max_score ?? 100}
                          value={draft.score}
                          onChange={(e) =>
                            setGradeDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, score: e.target.value },
                            }))
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`grade-status-${sub.id}`}
                          className="block text-xs font-semibold text-[#64748B] mb-1"
                        >
                          Review Decision
                        </label>
                        <select
                          id={`grade-status-${sub.id}`}
                          value={draft.status}
                          onChange={(e) =>
                            setGradeDrafts((prev) => ({
                              ...prev,
                              [sub.id]: {
                                ...draft,
                                status:
                                  e.target.value === 'needs_revision'
                                    ? 'needs_revision'
                                    : 'reviewed',
                              },
                            }))
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#12345B]"
                        >
                          <option value="reviewed">Reviewed &amp; Graded</option>
                          <option value="needs_revision">Needs Revision</option>
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label
                          htmlFor={`grade-fb-${sub.id}`}
                          className="block text-xs font-semibold text-[#64748B] mb-1"
                        >
                          Written Feedback for Student
                        </label>
                        <input
                          id={`grade-fb-${sub.id}`}
                          type="text"
                          maxLength={2000}
                          value={draft.feedback}
                          onChange={(e) =>
                            setGradeDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, feedback: e.target.value },
                            }))
                          }
                          placeholder="Clear, constructive feedback..."
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-sm text-[#1F2937]"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busyKey === `grade-${sub.id}`}
                      onClick={() => handleSaveGrade(sub)}
                      className="btn-press min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold disabled:opacity-50"
                    >
                      <Award className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                      <span>
                        {busyKey === `grade-${sub.id}` ? 'Saving...' : 'Publish Grade & Feedback'}
                      </span>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
