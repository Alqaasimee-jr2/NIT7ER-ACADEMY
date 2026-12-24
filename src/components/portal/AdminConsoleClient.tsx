'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
  LogOut,
  ChevronRight,
  MessageCircle,
  FileText,
  FolderGit2,
  X,
  Home,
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
import { N7BrandMark } from '@/components/N7BrandMark';
import { SlideOverDrawer } from '@/components/portal/SlideOverDrawer';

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

type AdminSection =
  | 'students'
  | 'applications'
  | 'sessions'
  | 'assignments'
  | 'announcements'
  | 'grading';

type ActiveDrawer =
  | null
  | { type: 'preapprove' }
  | { type: 'edit_student'; userId: string }
  | { type: 'review_app'; appId: string }
  | { type: 'new_session' }
  | { type: 'new_assignment' }
  | { type: 'new_announcement' }
  | { type: 'grade_submission'; submissionId: string };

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

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-NG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function initialsOf(name: string | null | undefined, email: string): string {
  const src = (name || email || '?').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function paymentMeta(status: PaymentStatus): {
  label: string;
  dot: string;
  pill: string;
} {
  switch (status) {
    case 'paid':
      return {
        label: 'Paid',
        dot: 'bg-emerald-500',
        pill: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
      };
    case 'partial':
      return {
        label: 'Partial',
        dot: 'bg-amber-500',
        pill: 'text-amber-800 bg-amber-50 border-amber-200/80',
      };
    case 'scholarship':
      return {
        label: 'Scholarship',
        dot: 'bg-sky-500',
        pill: 'text-sky-700 bg-sky-50 border-sky-200/80',
      };
    default:
      return {
        label: 'Unpaid',
        dot: 'bg-slate-300',
        pill: 'text-slate-600 bg-slate-100 border-slate-200/80',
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
  const [section, setSection] = useState<AdminSection>('students');
  const [drawer, setDrawer] = useState<ActiveDrawer>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [showAllSidebarTracks, setShowAllSidebarTracks] = useState(false);

  // Core data state (Admin strictly excluded from student arrays)
  const [profiles, setProfiles] = useState<PortalProfile[]>(() =>
    initialProfiles.filter((p) => p.role !== 'admin')
  );
  const [enrollments, setEnrollments] = useState<PortalEnrollment[]>(initialEnrollments);
  const [preapproved, setPreapproved] = useState<PortalPreapprovedEmail[]>(() =>
    initialPreapproved.filter((p) => p.role !== 'admin')
  );
  const [applications, setApplications] = useState(initialApplications);
  const [sessions, setSessions] = useState(initialSessions);
  const [assignments, setAssignments] = useState(initialAssignments);
  const [announcements, setAnnouncements] = useState(initialAnnouncements);
  const [submissions, setSubmissions] = useState(initialSubmissions);

  // Student filters
  const [searchQuery, setSearchQuery] = useState('');
  const [trackFilter, setTrackFilter] = useState<string>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<string>('ALL');
  const [gradeFilter, setGradeFilter] = useState<'pending' | 'all'>('pending');

  // Student inspector drafts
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

  // Pre-whitelist composer drawer state
  const [preEmail, setPreEmail] = useState('');
  const [preName, setPreName] = useState('');
  const [preCodes, setPreCodes] = useState<string[]>(['SWE-100']);
  const [prePaymentStatus, setPrePaymentStatus] = useState<PaymentStatus>('paid');
  const [preAmountPaid, setPreAmountPaid] = useState<string>(
    String(getProgramTuitionAmountNgn('SWE-100'))
  );
  const [prePaymentNote, setPrePaymentNote] = useState('');
  const [editingPreId, setEditingPreId] = useState<string | null>(null);

  // Application review drafts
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

  // New class session drawer state
  const [sessCode, setSessCode] = useState(ALL_TRACKS[0]?.code || 'SWE-100');
  const [sessTitle, setSessTitle] = useState('');
  const [sessMeetingUrl, setSessMeetingUrl] = useState('');
  const [sessRecordingUrl, setSessRecordingUrl] = useState('');
  const [sessDate, setSessDate] = useState('');
  const [sessDuration, setSessDuration] = useState('90');
  const [sessLive, setSessLive] = useState(false);
  const [sessNotes, setSessNotes] = useState('');

  // New assignment drawer state
  const [assignCode, setAssignCode] = useState(ALL_TRACKS[0]?.code || 'SWE-100');
  const [assignType, setAssignType] = useState<'homework' | 'project'>('homework');
  const [assignTitle, setAssignTitle] = useState('');
  const [assignInstructions, setAssignInstructions] = useState('');
  const [assignResourceUrl, setAssignResourceUrl] = useState('');
  const [assignDue, setAssignDue] = useState('');
  const [assignMaxScore, setAssignMaxScore] = useState('100');

  // New announcement drawer state
  const [annCode, setAnnCode] = useState('ALL');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(true);

  // Grading drafts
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

  // Auto-dismiss success toast cleanly after 4.5s
  useEffect(() => {
    if (!toast || toast.type === 'err') return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const notify = (type: 'ok' | 'err', msg: string) => setToast({ type, msg });

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push('/portal/login');
    router.refresh();
  };

  // --- Computed Analytics (Admin excluded, zero double counting) ---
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

      const highestForStudent = userEnrolls.reduce(
        (max, e) => Math.max(max, Number(e.amount_paid_ngn) || 0),
        0
      );
      totalTuitionNgn += highestForStudent;
    }

    for (const pre of awaitingPreapproved) {
      if (pre.payment_status === 'paid') paidCount += 1;
      else if (pre.payment_status === 'partial') partialCount += 1;
      else if (pre.payment_status === 'scholarship') scholarshipCount += 1;
      else unpaidCount += 1;
      totalTuitionNgn += Number(pre.amount_paid_ngn) || 0;
    }

    const programStats = ALL_TRACKS.map((track) => {
      let signedUp = 0;
      let awaiting = 0;
      for (const p of profiles) {
        if ((activeEnrollmentsByUser.get(p.id) || []).some((e) => e.program_code === track.code)) {
          signedUp += 1;
        }
      }
      for (const pre of awaitingPreapproved) {
        if ((pre.program_codes || []).includes(track.code)) {
          awaiting += 1;
        }
      }
      return { ...track, signedUp, awaiting, total: signedUp + awaiting };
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

  const sidebarPrograms = useMemo(() => {
    const withStudents = metrics.programStats.filter((p) => p.total > 0);
    if (showAllSidebarTracks) return metrics.programStats;
    return withStudents.length > 0 ? withStudents : metrics.programStats.slice(0, 3);
  }, [metrics.programStats, showAllSidebarTracks]);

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
  }, [profiles, searchQuery, trackFilter, paymentFilter, studentEdits, activeEnrollmentsByUser]);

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
  const filteredSubmissions = useMemo(
    () =>
      gradeFilter === 'pending'
        ? submissions.filter((s) => s.status === 'submitted')
        : submissions,
    [submissions, gradeFilter]
  );

  // --- Drawer Openers ---
  const openNewPreapproveDrawer = () => {
    setEditingPreId(null);
    setPreEmail('');
    setPreName('');
    setPreCodes(trackFilter !== 'ALL' ? [trackFilter] : ['SWE-100']);
    const defaultCode = trackFilter !== 'ALL' ? trackFilter : 'SWE-100';
    setPrePaymentStatus('paid');
    setPreAmountPaid(String(getProgramTuitionAmountNgn(defaultCode)));
    setPrePaymentNote('');
    setDrawer({ type: 'preapprove' });
  };

  const openEditPreapproveDrawer = (pre: PortalPreapprovedEmail) => {
    setEditingPreId(pre.id);
    setPreEmail(pre.email);
    setPreName(pre.full_name || '');
    setPreCodes(pre.program_codes.length > 0 ? pre.program_codes : ['SWE-100']);
    setPrePaymentStatus(pre.payment_status || 'unpaid');
    setPreAmountPaid(String(pre.amount_paid_ngn ?? 0));
    setPrePaymentNote(pre.payment_note || '');
    setDrawer({ type: 'preapprove' });
  };

  // --- API Mutations ---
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

  const handleSavePreapprove = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('preapprove-save');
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
      if (!res.ok) throw new Error(data.error || 'Could not save student.');

      setPreapproved((prev) => [
        data.preapproved,
        ...prev.filter((p) => p.email !== data.preapproved.email),
      ]);
      setDrawer(null);
      notify(
        'ok',
        `Saved ${data.preapproved.email} (${prePaymentStatus})${
          data.autoActivatedAccount ? ' and unlocked their portal.' : '.'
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
    try {
      const res = await fetch('/api/portal/admin/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_preapprove', preapproveId: id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not remove entry.');
      setPreapproved((prev) => prev.filter((p) => p.id !== id));
      setDrawer(null);
      notify('ok', 'Removed from pre-whitelist.');
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusyKey(null);
    }
  };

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
      if (!res.ok) throw new Error(data.error || 'Could not save changes.');

      setProfiles((prev) =>
        prev.map((p) => (p.id === userId ? { ...p, vetted: data.vetted } : p))
      );
      if (Array.isArray(data.enrollments)) {
        setEnrollments((prev) => [
          ...prev.filter((e) => e.user_id !== userId),
          ...(data.enrollments as PortalEnrollment[]),
        ]);
      }
      setDrawer(null);
      notify('ok', 'Student access, tracks, and payment updated.');
      router.refresh();
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusyKey(null);
    }
  };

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
      setDrawer(null);
      notify(
        'ok',
        action === 'approve'
          ? `Approved & whitelisted for ${data.programCode}.`
          : 'Application marked rejected.'
      );
      router.refresh();
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('sess-create');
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
      setDrawer(null);
      notify('ok', `Class link published for ${sessCode}.`);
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
      setSessions((prev) => prev.map((s) => (s.id === session.id ? data.session : s)));
      notify('ok', data.session.is_live ? 'Class marked LIVE.' : 'Live status turned off.');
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
      if (!res.ok) throw new Error(data.error || 'Failed to publish brief.');

      setAssignments((prev) => [data.assignment, ...prev]);
      setAssignTitle('');
      setAssignInstructions('');
      setAssignResourceUrl('');
      setAssignDue('');
      setDrawer(null);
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
      notify('ok', 'Brief deleted.');
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('ann-create');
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
      if (!res.ok) throw new Error(data.error || 'Failed to post update.');

      setAnnouncements((prev) => [data.announcement, ...prev]);
      setAnnTitle('');
      setAnnBody('');
      setDrawer(null);
      notify('ok', 'Update published to students.');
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
      setAnnouncements((prev) => prev.map((a) => (a.id === ann.id ? data.announcement : a)));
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

  const handleDownloadSubmission = async (submissionId: string) => {
    setBusyKey(`dl-${submissionId}`);
    try {
      const res = await fetch(`/api/portal/submissions/${submissionId}/download`);
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not open file.');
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

      setSubmissions((prev) => prev.map((s) => (s.id === sub.id ? data.submission : s)));
      setDrawer(null);
      notify('ok', 'Grade & feedback published.');
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  // --- Header Meta & Primary CTA per Section ---
  const sectionConfig: Record<
    AdminSection,
    { title: string; subtitle: string; ctaLabel?: string; onCta?: () => void }
  > = {
    students: {
      title: 'Students',
      subtitle:
        trackFilter === 'ALL'
          ? 'Real enrolled & pre-whitelisted roster with GTBank payment status'
          : `Filtered to ${trackFilter} — ${TRACK_BY_CODE.get(trackFilter)?.title || ''}`,
      ctaLabel: 'Whitelist student',
      onCta: openNewPreapproveDrawer,
    },
    applications: {
      title: 'Applications',
      subtitle: 'Incoming /apply cohort applications awaiting payment review',
    },
    sessions: {
      title: 'Online Classes',
      subtitle: 'Live class links and session recordings by program track',
      ctaLabel: 'New class link',
      onCta: () => setDrawer({ type: 'new_session' }),
    },
    assignments: {
      title: 'Homework & Projects',
      subtitle: 'Published briefs, deadlines, and 4 MB student upload slots',
      ctaLabel: 'New brief',
      onCta: () => setDrawer({ type: 'new_assignment' }),
    },
    announcements: {
      title: 'Announcements',
      subtitle: 'Updates shown inside enrolled student workspaces',
      ctaLabel: 'New update',
      onCta: () => setDrawer({ type: 'new_announcement' }),
    },
    grading: {
      title: 'Grading Queue',
      subtitle: 'Review submitted links, download files, and publish feedback',
    },
  };

  const activeHeader = sectionConfig[section];

  const navItems: {
    id: AdminSection;
    label: string;
    count: number;
    alert?: boolean;
    icon: typeof Users;
  }[] = [
    { id: 'students', label: 'Students', count: metrics.totalStudents, icon: Users },
    {
      id: 'applications',
      label: 'Applications',
      count: pendingAppsCount,
      alert: pendingAppsCount > 0,
      icon: Inbox,
    },
    { id: 'sessions', label: 'Classes', count: sessions.length, icon: Video },
    { id: 'assignments', label: 'Briefs', count: assignments.length, icon: BookOpen },
    { id: 'announcements', label: 'Updates', count: announcements.length, icon: Megaphone },
    {
      id: 'grading',
      label: 'Grading',
      count: pendingGradesCount,
      alert: pendingGradesCount > 0,
      icon: Award,
    },
  ];

  // Active drawer lookups
  const inspectedStudent =
    drawer?.type === 'edit_student' ? profileById.get(drawer.userId) : undefined;
  const inspectedStudentDraft =
    drawer?.type === 'edit_student' ? studentEdits[drawer.userId] : undefined;

  const reviewedApp =
    drawer?.type === 'review_app'
      ? applications.find((a) => a.id === drawer.appId)
      : undefined;
  const reviewedAppDraft =
    drawer?.type === 'review_app' ? appDrafts[drawer.appId] : undefined;

  const gradedSubmission =
    drawer?.type === 'grade_submission'
      ? submissions.find((s) => s.id === drawer.submissionId)
      : undefined;
  const gradedSubDraft =
    drawer?.type === 'grade_submission' ? gradeDrafts[drawer.submissionId] : undefined;
  const gradedSubAssignment = gradedSubmission
    ? assignmentById.get(gradedSubmission.assignment_id)
    : undefined;
  const gradedSubStudent = gradedSubmission
    ? profileById.get(gradedSubmission.user_id)
    : undefined;

  const isContentSection =
    section === 'sessions' || section === 'assignments' || section === 'announcements';

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-white text-[#0F172A]">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden lg:flex lg:flex-col w-[248px] shrink-0 bg-[#F8FAFC] border-r border-slate-200/80 h-screen sticky top-0 select-none">
        {/* Brand */}
        <div className="px-4 h-14 border-b border-slate-200/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <N7BrandMark size="sm" variant="gold" />
            <div className="min-w-0">
              <p className="font-display text-[14px] font-bold text-[#0F172A] leading-tight truncate">
                NIT7ER Admin
              </p>
              <p className="text-[11px] text-slate-400 leading-tight">Owner Workspace</p>
            </div>
          </div>
          <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200/80 text-[10px] font-semibold text-amber-800">
            Locked
          </span>
        </div>

        {/* Navigation + Programs */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-6">
          <nav aria-label="Admin sections" className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-[13.5px] transition-colors ${
                    active
                      ? 'bg-slate-200/75 text-[#0F172A] font-semibold'
                      : 'text-slate-600 hover:bg-slate-100/90 hover:text-[#0F172A] font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#12345B]' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span
                    className={`text-[11px] font-medium tabular-nums px-1.5 py-0.5 rounded-md ${
                      item.alert
                        ? 'bg-[#12345B] text-white font-semibold'
                        : active
                          ? 'text-slate-700'
                          : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Programs Sidebar Filter (Live Headcounts) */}
          <div className="space-y-1">
            <div className="px-2.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Programs
              </span>
              <button
                type="button"
                onClick={() => setShowAllSidebarTracks((v) => !v)}
                className="text-[11px] font-medium text-slate-400 hover:text-[#1769AA] transition-colors"
              >
                {showAllSidebarTracks ? 'Active' : 'All 13'}
              </button>
            </div>

            <div className="space-y-0.5">
              {sidebarPrograms.map((prog) => {
                const isSelected = section === 'students' && trackFilter === prog.code;
                return (
                  <button
                    key={prog.code}
                    type="button"
                    onClick={() => {
                      setSection('students');
                      setTrackFilter((prev) => (prev === prog.code ? 'ALL' : prog.code));
                    }}
                    className={`w-full h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 text-[12.5px] transition-colors ${
                      isSelected
                        ? 'bg-[#EEF7FC] text-[#12345B] font-semibold'
                        : 'text-slate-600 hover:bg-slate-100/90 hover:text-[#0F172A]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          prog.total > 0 ? 'bg-[#1769AA]' : 'bg-slate-300'
                        }`}
                      />
                      <span className="font-mono text-[11px] font-semibold text-slate-500 shrink-0">
                        {prog.code}
                      </span>
                      <span className="truncate">{prog.title}</span>
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                      {prog.total}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sidebar Footer */}
        <div className="p-2.5 border-t border-slate-200/70 space-y-1">
          <Link
            href="/portal?preview=1"
            className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-[12.5px] font-medium text-slate-600 hover:bg-slate-100 hover:text-[#0F172A] transition-colors"
          >
            <Eye className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>Preview student view</span>
          </Link>
          <Link
            href="/"
            className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-[12.5px] font-medium text-slate-600 hover:bg-slate-100 hover:text-[#0F172A] transition-colors"
          >
            <Home className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>Academy website</span>
          </Link>

          <div className="pt-2 mt-1 border-t border-slate-200/60 px-2 py-1 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-[#0F172A] truncate">
                {adminProfile.full_name || 'Director'}
              </p>
              <p className="text-[11px] text-slate-400 truncate">{adminProfile.email}</p>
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

      {/* MOBILE TOP BAR */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-white/90 backdrop-blur-md border-b border-slate-200/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <N7BrandMark size="sm" variant="gold" />
          <span className="font-display text-[15px] font-bold text-[#0F172A] truncate">
            {activeHeader.title}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {activeHeader.onCta && (
            <button
              type="button"
              onClick={activeHeader.onCta}
              className="btn-press h-9 px-3 rounded-lg bg-[#12345B] text-white text-[12.5px] font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 text-[#E6AD3C]" aria-hidden="true" />
              <span>New</span>
            </button>
          )}
          <Link
            href="/portal?preview=1"
            aria-label="Preview student view"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
          </Link>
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

      {/* MAIN WORKSPACE CANVAS */}
      <main className="flex-1 min-w-0 flex flex-col pb-24 lg:pb-12">
        {/* Desktop Page Header Bar */}
        <div className="hidden lg:flex items-center justify-between gap-4 px-8 h-16 border-b border-slate-200/80 shrink-0">
          <div className="min-w-0">
            <h1 className="font-display text-[18px] font-bold text-[#0F172A] tracking-[-0.02em] leading-tight">
              {activeHeader.title}
            </h1>
            <p className="text-[12.5px] text-slate-500 truncate mt-0.5">
              {activeHeader.subtitle}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {section === 'students' && trackFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setTrackFilter('ALL')}
                className="h-9 px-3 rounded-lg border border-slate-200 text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1.5"
              >
                <span>Clear {trackFilter}</span>
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {activeHeader.ctaLabel && activeHeader.onCta && (
              <button
                type="button"
                onClick={activeHeader.onCta}
                className="btn-press h-9 px-3.5 rounded-lg bg-[#12345B] hover:bg-[#0D2847] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.12)]"
              >
                <Plus className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                <span>{activeHeader.ctaLabel}</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Content Sub-Switcher (Classes | Briefs | Updates) */}
        {isContentSection && (
          <div className="lg:hidden px-4 py-2.5 border-b border-slate-200/80 bg-[#F8FAFC]">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/60">
              {(
                [
                  { id: 'sessions', label: 'Classes' },
                  { id: 'assignments', label: 'Briefs' },
                  { id: 'announcements', label: 'Updates' },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSection(sub.id)}
                  className={`h-8 rounded-lg text-[12.5px] font-semibold transition-all ${
                    section === sub.id
                      ? 'bg-white text-[#0F172A] shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ==================== SECTION: STUDENTS ==================== */}
        {section === 'students' && (
          <div className="workspace-enter flex-1 flex flex-col">
            {/* Compact Hairline Metric Ribbon */}
            <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200/80 bg-[#FAFBFD] divide-y lg:divide-y-0 divide-x divide-slate-200/70">
              <div className="px-4 sm:px-6 lg:px-8 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Total Students
                </p>
                <p className="font-display text-[22px] font-bold text-[#0F172A] tabular-nums leading-tight mt-0.5">
                  {metrics.totalStudents}
                </p>
                <p className="text-[11.5px] text-slate-500 mt-0.5">
                  {metrics.signedUpVetted} active · {metrics.awaitingSignup} awaiting
                </p>
              </div>

              <div className="px-4 sm:px-6 lg:px-8 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Tuition Ledger
                </p>
                <p className="font-display text-[22px] font-bold text-emerald-700 tabular-nums leading-tight mt-0.5">
                  {formatNaira(metrics.totalTuitionNgn)}
                </p>
                <p className="text-[11.5px] text-slate-500 mt-0.5">
                  {metrics.paidCount} paid · {metrics.partialCount} partial · {metrics.unpaidCount} unpaid
                </p>
              </div>

              <div className="px-4 sm:px-6 lg:px-8 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Pending Apps
                </p>
                <button
                  type="button"
                  onClick={() => setSection('applications')}
                  className="text-left group"
                >
                  <p className="font-display text-[22px] font-bold text-[#0F172A] group-hover:text-[#1769AA] tabular-nums leading-tight mt-0.5 transition-colors">
                    {pendingAppsCount}
                  </p>
                  <p className="text-[11.5px] text-slate-500 mt-0.5">
                    {applications.length} total intakes
                  </p>
                </button>
              </div>

              <div className="px-4 sm:px-6 lg:px-8 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Grading Queue
                </p>
                <button
                  type="button"
                  onClick={() => setSection('grading')}
                  className="text-left group"
                >
                  <p className="font-display text-[22px] font-bold text-[#0F172A] group-hover:text-[#1769AA] tabular-nums leading-tight mt-0.5 transition-colors">
                    {pendingGradesCount}
                  </p>
                  <p className="text-[11.5px] text-slate-500 mt-0.5">
                    {submissions.length} submissions
                  </p>
                </button>
              </div>
            </div>

            {/* Filter Toolbar */}
            <div className="px-4 sm:px-6 lg:px-8 py-3 border-b border-slate-200/80 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px] sm:max-w-[280px]">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search students by name or email"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search students..."
                  className="portal-input w-full h-9 pl-8.5 pr-3 rounded-lg bg-slate-50/80 border border-slate-200/80 text-[13px] text-[#0F172A] placeholder:text-slate-400 focus:bg-white"
                />
              </div>

              <select
                aria-label="Filter by program"
                value={trackFilter}
                onChange={(e) => setTrackFilter(e.target.value)}
                className="portal-input h-9 px-2.5 rounded-lg bg-white border border-slate-200/90 text-[12.5px] font-medium text-slate-700"
              >
                <option value="ALL">All programs ({metrics.totalStudents})</option>
                {metrics.programStats.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} ({p.total})
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by payment status"
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="portal-input h-9 px-2.5 rounded-lg bg-white border border-slate-200/90 text-[12.5px] font-medium text-slate-700"
              >
                <option value="ALL">All payments</option>
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="unpaid">Unpaid</option>
                <option value="scholarship">Scholarship</option>
              </select>
            </div>

            {/* Registered Students List */}
            <div>
              <div className="px-4 sm:px-6 lg:px-8 py-2 bg-slate-50/70 border-b border-slate-200/70 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Active Accounts · {filteredSignedUp.length}
                </span>
                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  Click any student to edit access, tracks &amp; payment
                </span>
              </div>

              {filteredSignedUp.length === 0 ? (
                <div className="px-6 py-10 text-center text-[13.5px] text-slate-400 border-b border-slate-100">
                  {profiles.length === 0
                    ? 'No students have created their portal password yet.'
                    : 'No registered students match this filter.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border-b border-slate-200/70">
                  {filteredSignedUp.map((stu) => {
                    const draft = studentEdits[stu.id];
                    const activeEnrolls = activeEnrollmentsByUser.get(stu.id) || [];
                    const codes = draft?.codes ?? activeEnrolls.map((e) => e.program_code);
                    const payStatus =
                      draft?.paymentStatus ?? activeEnrolls[0]?.payment_status ?? 'unpaid';
                    const amt = Number(
                      draft?.amountPaidNgn ?? activeEnrolls[0]?.amount_paid_ngn ?? 0
                    );
                    const pay = paymentMeta(payStatus);

                    return (
                      <button
                        key={stu.id}
                        type="button"
                        onClick={() => setDrawer({ type: 'edit_student', userId: stu.id })}
                        className="portal-row w-full px-4 sm:px-6 lg:px-8 py-3.5 hover:bg-slate-50/90 text-left flex items-center justify-between gap-4 group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200/80 text-[#12345B] text-[11px] font-bold flex items-center justify-center shrink-0">
                            {initialsOf(stu.full_name, stu.email)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[14px] font-semibold text-[#0F172A] truncate">
                                {stu.full_name || 'Unnamed Student'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                  stu.vetted ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    stu.vetted ? 'bg-emerald-500' : 'bg-amber-500'
                                  }`}
                                />
                                <span>{stu.vetted ? 'Vetted' : 'Pending'}</span>
                              </span>
                            </div>
                            <p className="text-[12.5px] text-slate-500 truncate">
                              {stu.email}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="hidden md:flex items-center gap-1">
                            {codes.length === 0 ? (
                              <span className="text-[11.5px] text-slate-400">No track</span>
                            ) : (
                              codes.map((c) => (
                                <span
                                  key={c}
                                  className="px-2 py-0.5 rounded-md bg-slate-100 text-[#12345B] font-mono text-[11px] font-semibold"
                                >
                                  {c}
                                </span>
                              ))
                            )}
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11.5px] font-semibold tabular-nums inline-flex items-center gap-1.5 ${pay.pill}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${pay.dot}`} />
                            <span>
                              {pay.label}
                              {amt > 0 ? ` · ${formatNaira(amt)}` : ''}
                            </span>
                          </span>

                          <ChevronRight
                            className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors"
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Pre-Whitelisted (Awaiting Sign-Up) List */}
            <div>
              <div className="px-4 sm:px-6 lg:px-8 py-2 bg-slate-50/70 border-b border-slate-200/70 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Pre-Whitelisted · Awaiting Sign-Up · {filteredAwaiting.length}
                </span>
              </div>

              {filteredAwaiting.length === 0 ? (
                <div className="px-6 py-10 text-center text-[13.5px] text-slate-400">
                  No pre-whitelisted students waiting to sign up.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredAwaiting.map((pre) => {
                    const pay = paymentMeta(pre.payment_status || 'unpaid');
                    const amt = Number(pre.amount_paid_ngn || 0);
                    return (
                      <button
                        key={pre.id}
                        type="button"
                        onClick={() => openEditPreapproveDrawer(pre)}
                        className="portal-row w-full px-4 sm:px-6 lg:px-8 py-3.5 hover:bg-slate-50/90 text-left flex items-center justify-between gap-4 group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-full bg-sky-50 border border-sky-200/70 text-[#1769AA] text-[11px] font-bold flex items-center justify-center shrink-0">
                            {initialsOf(pre.full_name, pre.email)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[14px] font-semibold text-[#0F172A] truncate">
                                {pre.full_name || 'Whitelisted Student'}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700">
                                <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                                <span>Awaiting sign-up</span>
                              </span>
                            </div>
                            <p className="text-[12.5px] text-slate-500 truncate">{pre.email}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="hidden md:flex items-center gap-1">
                            {(pre.program_codes || []).map((c) => (
                              <span
                                key={c}
                                className="px-2 py-0.5 rounded-md bg-slate-100 text-[#12345B] font-mono text-[11px] font-semibold"
                              >
                                {c}
                              </span>
                            ))}
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11.5px] font-semibold tabular-nums inline-flex items-center gap-1.5 ${pay.pill}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${pay.dot}`} />
                            <span>
                              {pay.label}
                              {amt > 0 ? ` · ${formatNaira(amt)}` : ''}
                            </span>
                          </span>

                          <ChevronRight
                            className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors"
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== SECTION: APPLICATIONS ==================== */}
        {section === 'applications' && (
          <div className="workspace-enter flex-1">
            {applications.length === 0 ? (
              <div className="px-6 py-16 text-center space-y-1.5">
                <p className="text-[14px] font-semibold text-[#0F172A]">No applications yet</p>
                <p className="text-[13px] text-slate-500">
                  Submissions from <span className="font-mono">/apply</span> appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {applications.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setDrawer({ type: 'review_app', appId: app.id })}
                    className="portal-row w-full px-4 sm:px-6 lg:px-8 py-3.5 hover:bg-slate-50/90 text-left flex items-center justify-between gap-4 group"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          {app.ref_code}
                        </span>
                        <span className="text-[14px] font-semibold text-[#0F172A] truncate">
                          {app.full_name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize ${
                            app.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : app.status === 'rejected'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {app.status}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-slate-500 truncate">
                        {app.email} · {app.program}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline text-[12px] text-slate-400 tabular-nums">
                        {formatShortDate(app.created_at)}
                      </span>
                      <ChevronRight
                        className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== SECTION: CLASSES ==================== */}
        {section === 'sessions' && (
          <div className="workspace-enter flex-1">
            {sessions.length === 0 ? (
              <div className="px-6 py-16 text-center space-y-3">
                <p className="text-[14px] font-semibold text-[#0F172A]">No class links published</p>
                <p className="text-[13px] text-slate-500">
                  Add a Google Meet, Zoom, or Jitsi link for any cohort track.
                </p>
                <button
                  type="button"
                  onClick={() => setDrawer({ type: 'new_session' })}
                  className="btn-press h-9 px-4 rounded-lg bg-[#12345B] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                  <span>New class link</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="portal-row px-4 sm:px-6 lg:px-8 py-4 hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#12345B] font-mono text-[11px] font-semibold">
                          {s.program_code}
                        </span>
                        {s.is_live && (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 pulse-ring" />
                            <span>Live</span>
                          </span>
                        )}
                        <span className="text-[12px] text-slate-400 tabular-nums">
                          {formatShortDate(s.scheduled_at)} · {s.duration_minutes}m
                        </span>
                      </div>
                      <p className="text-[14px] font-semibold text-[#0F172A]">{s.title}</p>
                      <a
                        href={s.meeting_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[12px] text-[#1769AA] hover:underline truncate block max-w-md"
                      >
                        {s.meeting_url}
                      </a>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyKey === `sess-live-${s.id}`}
                        onClick={() => handleToggleLive(s)}
                        className={`h-8 px-3 rounded-lg text-[12px] font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                          s.is_live
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{s.is_live ? 'End live' : 'Go live'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `sess-del-${s.id}`}
                        onClick={() => handleDeleteSession(s.id)}
                        aria-label={`Delete class ${s.title}`}
                        className="w-8 h-8 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== SECTION: HOMEWORK & PROJECTS ==================== */}
        {section === 'assignments' && (
          <div className="workspace-enter flex-1">
            {assignments.length === 0 ? (
              <div className="px-6 py-16 text-center space-y-3">
                <p className="text-[14px] font-semibold text-[#0F172A]">
                  No homework or projects yet
                </p>
                <p className="text-[13px] text-slate-500">
                  Publish briefs with deadlines and 4 MB file submission slots.
                </p>
                <button
                  type="button"
                  onClick={() => setDrawer({ type: 'new_assignment' })}
                  className="btn-press h-9 px-4 rounded-lg bg-[#12345B] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                  <span>New brief</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {assignments.map((a) => (
                  <div
                    key={a.id}
                    className="portal-row px-4 sm:px-6 lg:px-8 py-4 hover:bg-slate-50/70 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#12345B] font-mono text-[11px] font-semibold">
                          {a.program_code}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize ${
                            a.type === 'project'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          {a.type === 'project' ? (
                            <FolderGit2 className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <FileText className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{a.type}</span>
                        </span>
                        <span className="text-[12px] text-slate-400 tabular-nums">
                          Due {formatShortDate(a.due_at)} · {a.max_score} pts
                        </span>
                      </div>
                      <p className="text-[14px] font-semibold text-[#0F172A] truncate">
                        {a.title}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busyKey === `assign-del-${a.id}`}
                      onClick={() => handleDeleteAssignment(a.id)}
                      aria-label={`Delete brief ${a.title}`}
                      className="w-8 h-8 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 flex items-center justify-center transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== SECTION: ANNOUNCEMENTS ==================== */}
        {section === 'announcements' && (
          <div className="workspace-enter flex-1">
            {announcements.length === 0 ? (
              <div className="px-6 py-16 text-center space-y-3">
                <p className="text-[14px] font-semibold text-[#0F172A]">No announcements yet</p>
                <p className="text-[13px] text-slate-500">
                  Post schedule updates or reminders for all cohorts or one track.
                </p>
                <button
                  type="button"
                  onClick={() => setDrawer({ type: 'new_announcement' })}
                  className="btn-press h-9 px-4 rounded-lg bg-[#12345B] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                  <span>New update</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className="portal-row px-4 sm:px-6 lg:px-8 py-4 hover:bg-slate-50/70 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#12345B] font-mono text-[11px] font-semibold">
                          {ann.program_code || 'ALL'}
                        </span>
                        {ann.pinned && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                            <Pin className="w-3 h-3" aria-hidden="true" />
                            <span>Pinned</span>
                          </span>
                        )}
                        <span className="text-[12px] text-slate-400">
                          {formatShortDate(ann.created_at)}
                        </span>
                      </div>
                      <p className="text-[14px] font-semibold text-[#0F172A]">{ann.title}</p>
                      <p className="text-[13px] text-slate-600 leading-relaxed line-clamp-2">
                        {ann.body}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyKey === `ann-pin-${ann.id}`}
                        onClick={() => handleTogglePin(ann)}
                        className={`h-8 px-2.5 rounded-lg border text-[12px] font-medium transition-colors ${
                          ann.pinned
                            ? 'bg-amber-50 border-amber-200 text-amber-800'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {ann.pinned ? 'Unpin' : 'Pin'}
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `ann-del-${ann.id}`}
                        onClick={() => handleDeleteAnnouncement(ann.id)}
                        aria-label={`Delete announcement ${ann.title}`}
                        className="w-8 h-8 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== SECTION: GRADING ==================== */}
        {section === 'grading' && (
          <div className="workspace-enter flex-1">
            <div className="px-4 sm:px-6 lg:px-8 py-2.5 border-b border-slate-200/80 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setGradeFilter('pending')}
                className={`h-8 px-3 rounded-lg text-[12.5px] font-semibold transition-colors ${
                  gradeFilter === 'pending'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Needs review ({pendingGradesCount})
              </button>
              <button
                type="button"
                onClick={() => setGradeFilter('all')}
                className={`h-8 px-3 rounded-lg text-[12.5px] font-semibold transition-colors ${
                  gradeFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                All ({submissions.length})
              </button>
            </div>

            {filteredSubmissions.length === 0 ? (
              <div className="px-6 py-16 text-center text-[13.5px] text-slate-400">
                {gradeFilter === 'pending'
                  ? 'All caught up — no ungraded submissions waiting.'
                  : 'No student submissions received yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredSubmissions.map((sub) => {
                  const student = profileById.get(sub.user_id);
                  const assignment = assignmentById.get(sub.assignment_id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() =>
                        setDrawer({ type: 'grade_submission', submissionId: sub.id })
                      }
                      className="portal-row w-full px-4 sm:px-6 lg:px-8 py-3.5 hover:bg-slate-50/90 text-left flex items-center justify-between gap-4 group"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#12345B] font-mono text-[11px] font-semibold">
                            {assignment?.program_code || 'TRACK'}
                          </span>
                          <span className="text-[14px] font-semibold text-[#0F172A] truncate">
                            {assignment?.title || 'Submission'}
                          </span>
                        </div>
                        <p className="text-[12.5px] text-slate-500 truncate">
                          {student?.full_name || 'Student'} · {formatShortDate(sub.submitted_at)}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11.5px] font-semibold tabular-nums ${
                            sub.status === 'reviewed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : sub.status === 'needs_revision'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          {sub.score !== null && sub.score !== undefined
                            ? `${sub.score}/${assignment?.max_score ?? 100}`
                            : sub.status.replace('_', ' ')}
                        </span>
                        <ChevronRight
                          className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav
        aria-label="Mobile admin navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 pb-safe grid grid-cols-4"
      >
        {[
          {
            id: 'students' as const,
            label: 'Students',
            active: section === 'students',
            icon: Users,
            badge: 0,
          },
          {
            id: 'applications' as const,
            label: 'Apps',
            active: section === 'applications',
            icon: Inbox,
            badge: pendingAppsCount,
          },
          {
            id: 'sessions' as const,
            label: 'Content',
            active: isContentSection,
            icon: BookOpen,
            badge: 0,
          },
          {
            id: 'grading' as const,
            label: 'Grading',
            active: section === 'grading',
            icon: Award,
            badge: pendingGradesCount,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`min-h-[56px] pt-2 pb-1.5 flex flex-col items-center justify-center gap-0.5 relative transition-colors ${
                item.active ? 'text-[#12345B]' : 'text-slate-400'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" aria-hidden="true" />
                {item.badge > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#12345B] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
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
              aria-label="Dismiss notification"
              className="text-white/70 hover:text-white ml-1"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* ==================== DRAWER 1: PRE-WHITELIST / EDIT PRE-WHITELIST ==================== */}
      <SlideOverDrawer
        open={drawer?.type === 'preapprove'}
        onClose={() => setDrawer(null)}
        title={editingPreId ? 'Edit whitelisted student' : 'Whitelist student & payment'}
        subtitle="Track and GTBank payment unlock automatically on student sign-up."
        footer={
          <div className="flex items-center justify-between gap-2">
            {editingPreId ? (
              <button
                type="button"
                disabled={busyKey === `pre-del-${editingPreId}`}
                onClick={() => handleDeletePreapprove(editingPreId)}
                className="h-10 px-3 rounded-lg text-[13px] font-semibold text-red-600 hover:bg-red-50 transition-colors"
              >
                Remove
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="preapprove-form"
                disabled={busyKey === 'preapprove-save' || preCodes.length === 0}
                className="btn-press h-10 px-4 rounded-lg bg-[#12345B] hover:bg-[#0D2847] text-white text-[13px] font-semibold disabled:opacity-50"
              >
                {busyKey === 'preapprove-save' ? 'Saving...' : 'Save student'}
              </button>
            </div>
          </div>
        }
      >
        <form id="preapprove-form" onSubmit={handleSavePreapprove} className="space-y-4">
          <div>
            <label htmlFor="dr-pre-email" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Student email <span className="text-red-500">*</span>
            </label>
            <input
              id="dr-pre-email"
              type="email"
              required
              value={preEmail}
              onChange={(e) => setPreEmail(e.target.value)}
              placeholder="student@domain.com"
              className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="dr-pre-name" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Full name
            </label>
            <input
              id="dr-pre-name"
              type="text"
              value={preName}
              onChange={(e) => setPreName(e.target.value)}
              placeholder="Ibrahim Adeyemi"
              className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px]"
            />
          </div>

          <div>
            <span className="block text-[13px] font-medium text-slate-700 mb-2">
              Program track(s) <span className="text-red-500">*</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {ALL_TRACKS.map((t) => {
                const active = preCodes.includes(t.code);
                return (
                  <button
                    key={t.code}
                    type="button"
                    onClick={() => togglePreCode(t.code)}
                    aria-pressed={active}
                    className={`h-8 px-2.5 rounded-lg text-[12px] font-medium border transition-colors ${
                      active
                        ? 'bg-[#12345B] text-white border-[#12345B]'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span className={`font-mono mr-1 ${active ? 'text-[#E6AD3C]' : 'text-slate-400'}`}>
                      {t.code}
                    </span>
                    <span className="truncate">{t.title.split(' ').slice(0, 3).join(' ')}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="dr-pre-pay" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Payment status
              </label>
              <select
                id="dr-pre-pay"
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
                className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px] bg-white"
              >
                <option value="paid">Paid in full</option>
                <option value="partial">Partial</option>
                <option value="unpaid">Unpaid</option>
                <option value="scholarship">Scholarship</option>
              </select>
            </div>

            <div>
              <label htmlFor="dr-pre-amt" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Amount paid (₦)
              </label>
              <input
                id="dr-pre-amt"
                type="number"
                min={0}
                max={10000000}
                step={500}
                value={preAmountPaid}
                onChange={(e) => setPreAmountPaid(e.target.value)}
                className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="dr-pre-note" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Receipt / transfer note
            </label>
            <input
              id="dr-pre-note"
              type="text"
              maxLength={300}
              value={prePaymentNote}
              onChange={(e) => setPrePaymentNote(e.target.value)}
              placeholder="GTBank transfer verified via WhatsApp"
              className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px]"
            />
          </div>
        </form>
      </SlideOverDrawer>

      {/* ==================== DRAWER 2: EDIT REGISTERED STUDENT ==================== */}
      <SlideOverDrawer
        open={drawer?.type === 'edit_student' && Boolean(inspectedStudent)}
        onClose={() => setDrawer(null)}
        title={inspectedStudent?.full_name || 'Student Inspector'}
        subtitle={inspectedStudent?.email}
        footer={
          inspectedStudent && (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyKey === `stu-${inspectedStudent.id}`}
                onClick={() => handleSaveStudent(inspectedStudent.id)}
                className="btn-press h-10 px-4 rounded-lg bg-[#12345B] hover:bg-[#0D2847] text-white text-[13px] font-semibold disabled:opacity-50"
              >
                {busyKey === `stu-${inspectedStudent.id}` ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          )
        }
      >
        {inspectedStudent && inspectedStudentDraft && (
          <div className="space-y-5">
            <label className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <span className="block text-[13.5px] font-semibold text-[#0F172A]">
                  Portal access vetted
                </span>
                <span className="block text-[12px] text-slate-500">
                  Unlocks enrolled classes, briefs, and 4 MB uploads
                </span>
              </div>
              <input
                type="checkbox"
                checked={inspectedStudentDraft.vetted}
                onChange={(e) =>
                  updateStudentDraft(inspectedStudent.id, { vetted: e.target.checked })
                }
                className="w-4 h-4 accent-[#12345B]"
              />
            </label>

            <div>
              <span className="block text-[13px] font-medium text-slate-700 mb-2">
                Enrolled program tracks
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ALL_TRACKS.map((t) => {
                  const active = inspectedStudentDraft.codes.includes(t.code);
                  return (
                    <button
                      key={t.code}
                      type="button"
                      onClick={() => toggleStudentCode(inspectedStudent.id, t.code)}
                      aria-pressed={active}
                      className={`h-8 px-2.5 rounded-lg text-[12px] font-medium border transition-colors ${
                        active
                          ? 'bg-[#12345B] text-white border-[#12345B]'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <span className={`font-mono mr-1 ${active ? 'text-[#E6AD3C]' : 'text-slate-400'}`}>
                        {t.code}
                      </span>
                      <span>{t.title.split(' ').slice(0, 3).join(' ')}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ed-pay-status" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Payment status
                </label>
                <select
                  id="ed-pay-status"
                  value={inspectedStudentDraft.paymentStatus}
                  onChange={(e) => {
                    const next = e.target.value as PaymentStatus;
                    const nextAmt =
                      next === 'unpaid' || next === 'scholarship'
                        ? '0'
                        : next === 'paid' &&
                            Number(inspectedStudentDraft.amountPaidNgn) === 0 &&
                            inspectedStudentDraft.codes.length > 0
                          ? String(getProgramTuitionAmountNgn(inspectedStudentDraft.codes[0]))
                          : inspectedStudentDraft.amountPaidNgn;
                    updateStudentDraft(inspectedStudent.id, {
                      paymentStatus: next,
                      amountPaidNgn: nextAmt,
                    });
                  }}
                  className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px] bg-white"
                >
                  <option value="paid">Paid in full</option>
                  <option value="partial">Partial</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="scholarship">Scholarship</option>
                </select>
              </div>

              <div>
                <label htmlFor="ed-pay-amt" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Amount paid (₦)
                </label>
                <input
                  id="ed-pay-amt"
                  type="number"
                  min={0}
                  max={10000000}
                  step={500}
                  value={inspectedStudentDraft.amountPaidNgn}
                  onChange={(e) =>
                    updateStudentDraft(inspectedStudent.id, { amountPaidNgn: e.target.value })
                  }
                  className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px] tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ed-pay-note" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Receipt / transfer note
              </label>
              <input
                id="ed-pay-note"
                type="text"
                maxLength={300}
                value={inspectedStudentDraft.paymentNote}
                onChange={(e) =>
                  updateStudentDraft(inspectedStudent.id, { paymentNote: e.target.value })
                }
                placeholder="GTBank transfer note..."
                className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px]"
              />
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* ==================== DRAWER 3: REVIEW APPLICATION ==================== */}
      <SlideOverDrawer
        open={drawer?.type === 'review_app' && Boolean(reviewedApp)}
        onClose={() => setDrawer(null)}
        title={reviewedApp?.full_name || 'Application Review'}
        subtitle={reviewedApp ? `${reviewedApp.ref_code} · ${reviewedApp.email}` : undefined}
        footer={
          reviewedApp && (
            <div className="flex items-center justify-between gap-2">
              {reviewedApp.status === 'pending' ? (
                <button
                  type="button"
                  disabled={busyKey === `app-${reviewedApp.id}`}
                  onClick={() => handleAppDecision(reviewedApp.id, 'reject')}
                  className="h-10 px-3 rounded-lg text-[13px] font-semibold text-red-600 hover:bg-red-50 inline-flex items-center gap-1"
                >
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Reject</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                disabled={busyKey === `app-${reviewedApp.id}`}
                onClick={() => handleAppDecision(reviewedApp.id, 'approve')}
                className="btn-press h-10 px-4 rounded-lg bg-[#12345B] hover:bg-[#0D2847] text-white text-[13px] font-semibold disabled:opacity-50"
              >
                {busyKey === `app-${reviewedApp.id}`
                  ? 'Saving...'
                  : 'Approve & whitelist'}
              </button>
            </div>
          )
        }
      >
        {reviewedApp && reviewedAppDraft && (
          <div className="space-y-5">
            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-slate-50/70 text-[13px]">
              <div className="px-3.5 py-2.5 flex justify-between gap-3">
                <dt className="text-slate-500">Applied track</dt>
                <dd className="font-semibold text-[#0F172A] text-right">{reviewedApp.program}</dd>
              </div>
              <div className="px-3.5 py-2.5 flex justify-between gap-3">
                <dt className="text-slate-500">Experience</dt>
                <dd className="font-medium text-[#0F172A]">{reviewedApp.experience || 'N/A'}</dd>
              </div>
              <div className="px-3.5 py-2.5 flex justify-between gap-3">
                <dt className="text-slate-500">Phone</dt>
                <dd className="font-medium text-[#0F172A]">{reviewedApp.phone || 'N/A'}</dd>
              </div>
            </dl>

            {reviewedApp.goals && (
              <div className="space-y-1">
                <span className="text-[12px] font-medium text-slate-500">Applicant goals</span>
                <p className="text-[13.5px] text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                  {reviewedApp.goals}
                </p>
              </div>
            )}

            {reviewedApp.phone && (
              <a
                href={`https://wa.me/${reviewedApp.phone.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#0F172A] inline-flex items-center gap-2"
              >
                <MessageCircle className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>Open WhatsApp chat</span>
              </a>
            )}

            <div className="pt-3 border-t border-slate-100 space-y-3.5">
              <div>
                <label htmlFor="rv-track" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Assign program track
                </label>
                <select
                  id="rv-track"
                  value={reviewedAppDraft.programCode}
                  onChange={(e) =>
                    updateAppDraft(reviewedApp.id, { programCode: e.target.value })
                  }
                  className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px] bg-white"
                >
                  {ALL_TRACKS.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.code} — {t.title} ({formatNaira(t.tuitionNgn)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rv-pay" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                    Payment status
                  </label>
                  <select
                    id="rv-pay"
                    value={reviewedAppDraft.paymentStatus}
                    onChange={(e) =>
                      updateAppDraft(reviewedApp.id, {
                        paymentStatus: e.target.value as PaymentStatus,
                      })
                    }
                    className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px] bg-white"
                  >
                    <option value="paid">Paid in full</option>
                    <option value="partial">Partial</option>
                    <option value="unpaid">Unpaid</option>
                    <option value="scholarship">Scholarship</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="rv-amt" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                    Amount paid (₦)
                  </label>
                  <input
                    id="rv-amt"
                    type="number"
                    min={0}
                    max={10000000}
                    step={500}
                    value={reviewedAppDraft.amountPaidNgn}
                    onChange={(e) =>
                      updateAppDraft(reviewedApp.id, { amountPaidNgn: e.target.value })
                    }
                    className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="rv-note" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Receipt note
                </label>
                <input
                  id="rv-note"
                  type="text"
                  maxLength={300}
                  value={reviewedAppDraft.paymentNote}
                  onChange={(e) =>
                    updateAppDraft(reviewedApp.id, { paymentNote: e.target.value })
                  }
                  placeholder="GTBank receipt verified on WhatsApp"
                  className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px]"
                />
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* ==================== DRAWER 4: NEW CLASS LINK ==================== */}
      <SlideOverDrawer
        open={drawer?.type === 'new_session'}
        onClose={() => setDrawer(null)}
        title="New online class link"
        subtitle="Visible only to students actively enrolled in the selected track."
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDrawer(null)}
              className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="new-session-form"
              disabled={busyKey === 'sess-create'}
              className="btn-press h-10 px-4 rounded-lg bg-[#12345B] hover:bg-[#0D2847] text-white text-[13px] font-semibold disabled:opacity-50"
            >
              {busyKey === 'sess-create' ? 'Publishing...' : 'Publish class'}
            </button>
          </div>
        }
      >
        <form id="new-session-form" onSubmit={handleCreateSession} className="space-y-4">
          <div>
            <label htmlFor="ns-track" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Program track
            </label>
            <select
              id="ns-track"
              value={sessCode}
              onChange={(e) => setSessCode(e.target.value)}
              className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px] bg-white"
            >
              {ALL_TRACKS.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.code} — {t.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ns-title" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Class title <span className="text-red-500">*</span>
            </label>
            <input
              id="ns-title"
              type="text"
              required
              maxLength={160}
              value={sessTitle}
              onChange={(e) => setSessTitle(e.target.value)}
              placeholder="Week 1 Live Lab: AI Coding Setup"
              className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="ns-url" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Meeting URL <span className="text-red-500">*</span>
            </label>
            <input
              id="ns-url"
              type="url"
              required
              value={sessMeetingUrl}
              onChange={(e) => setSessMeetingUrl(e.target.value)}
              placeholder="https://meet.google.com/..."
              className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ns-date" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Date &amp; time <span className="text-red-500">*</span>
              </label>
              <input
                id="ns-date"
                type="datetime-local"
                required
                value={sessDate}
                onChange={(e) => setSessDate(e.target.value)}
                className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13px]"
              />
            </div>

            <div>
              <label htmlFor="ns-dur" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Duration (mins)
              </label>
              <input
                id="ns-dur"
                type="number"
                min={15}
                max={480}
                value={sessDuration}
                onChange={(e) => setSessDuration(e.target.value)}
                className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ns-rec" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Recording URL (optional)
            </label>
            <input
              id="ns-rec"
              type="url"
              value={sessRecordingUrl}
              onChange={(e) => setSessRecordingUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="ns-notes" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Agenda / notes (optional)
            </label>
            <textarea
              id="ns-notes"
              rows={2}
              maxLength={2000}
              value={sessNotes}
              onChange={(e) => setSessNotes(e.target.value)}
              placeholder="What students should prepare before joining..."
              className="portal-input w-full px-3 py-2 rounded-xl border border-slate-200 text-[13.5px]"
            />
          </div>

          <label className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between cursor-pointer">
            <span className="text-[13px] font-medium text-[#0F172A]">Mark as LIVE right now</span>
            <input
              type="checkbox"
              checked={sessLive}
              onChange={(e) => setSessLive(e.target.checked)}
              className="w-4 h-4 accent-[#12345B]"
            />
          </label>
        </form>
      </SlideOverDrawer>

      {/* ==================== DRAWER 5: NEW HOMEWORK / PROJECT ==================== */}
      <SlideOverDrawer
        open={drawer?.type === 'new_assignment'}
        onClose={() => setDrawer(null)}
        title="New homework or project"
        subtitle="Students can submit a link, notes, and one file up to 4 MB."
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDrawer(null)}
              className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="new-assignment-form"
              disabled={busyKey === 'assign-create'}
              className="btn-press h-10 px-4 rounded-lg bg-[#12345B] hover:bg-[#0D2847] text-white text-[13px] font-semibold disabled:opacity-50"
            >
              {busyKey === 'assign-create' ? 'Publishing...' : 'Publish brief'}
            </button>
          </div>
        }
      >
        <form id="new-assignment-form" onSubmit={handleCreateAssignment} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="na-track" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Track
              </label>
              <select
                id="na-track"
                value={assignCode}
                onChange={(e) => setAssignCode(e.target.value)}
                className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px] bg-white"
              >
                {ALL_TRACKS.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.code}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="na-type" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Type
              </label>
              <select
                id="na-type"
                value={assignType}
                onChange={(e) =>
                  setAssignType(e.target.value === 'project' ? 'project' : 'homework')
                }
                className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px] bg-white"
              >
                <option value="homework">Homework</option>
                <option value="project">Project</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="na-title" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              id="na-title"
              type="text"
              required
              maxLength={160}
              value={assignTitle}
              onChange={(e) => setAssignTitle(e.target.value)}
              placeholder="Week 1: Spec-First Prompt Audit"
              className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="na-inst" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Instructions <span className="text-red-500">*</span>
            </label>
            <textarea
              id="na-inst"
              rows={5}
              required
              maxLength={8000}
              value={assignInstructions}
              onChange={(e) => setAssignInstructions(e.target.value)}
              placeholder="Step-by-step requirements and expected deliverable..."
              className="portal-input w-full px-3 py-2.5 rounded-xl border border-slate-200 text-[13.5px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="na-due" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Due date (optional)
              </label>
              <input
                id="na-due"
                type="datetime-local"
                value={assignDue}
                onChange={(e) => setAssignDue(e.target.value)}
                className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13px]"
              />
            </div>

            <div>
              <label htmlFor="na-pts" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Max points
              </label>
              <input
                id="na-pts"
                type="number"
                min={1}
                max={1000}
                value={assignMaxScore}
                onChange={(e) => setAssignMaxScore(e.target.value)}
                className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="na-res" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Starter resource link (optional)
            </label>
            <input
              id="na-res"
              type="url"
              value={assignResourceUrl}
              onChange={(e) => setAssignResourceUrl(e.target.value)}
              placeholder="https://github.com/..."
              className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px]"
            />
          </div>
        </form>
      </SlideOverDrawer>

      {/* ==================== DRAWER 6: NEW ANNOUNCEMENT ==================== */}
      <SlideOverDrawer
        open={drawer?.type === 'new_announcement'}
        onClose={() => setDrawer(null)}
        title="New announcement"
        subtitle="Displayed inside enrolled student workspaces."
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDrawer(null)}
              className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="new-ann-form"
              disabled={busyKey === 'ann-create'}
              className="btn-press h-10 px-4 rounded-lg bg-[#12345B] hover:bg-[#0D2847] text-white text-[13px] font-semibold disabled:opacity-50"
            >
              {busyKey === 'ann-create' ? 'Posting...' : 'Post update'}
            </button>
          </div>
        }
      >
        <form id="new-ann-form" onSubmit={handleCreateAnnouncement} className="space-y-4">
          <div>
            <label htmlFor="an-track" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Audience
            </label>
            <select
              id="an-track"
              value={annCode}
              onChange={(e) => setAnnCode(e.target.value)}
              className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px] bg-white"
            >
              <option value="ALL">All enrolled students</option>
              {ALL_TRACKS.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.code} — {t.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="an-title" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Headline <span className="text-red-500">*</span>
            </label>
            <input
              id="an-title"
              type="text"
              required
              maxLength={160}
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Orientation reminder — Jan 20"
              className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="an-body" className="block text-[13px] font-medium text-slate-700 mb-1.5">
              Message <span className="text-red-500">*</span>
            </label>
            <textarea
              id="an-body"
              rows={4}
              required
              maxLength={8000}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Write a concise update for students..."
              className="portal-input w-full px-3 py-2.5 rounded-xl border border-slate-200 text-[13.5px]"
            />
          </div>

          <label className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between cursor-pointer">
            <span className="text-[13px] font-medium text-[#0F172A]">Pin to top of student view</span>
            <input
              type="checkbox"
              checked={annPinned}
              onChange={(e) => setAnnPinned(e.target.checked)}
              className="w-4 h-4 accent-[#12345B]"
            />
          </label>
        </form>
      </SlideOverDrawer>

      {/* ==================== DRAWER 7: GRADE SUBMISSION ==================== */}
      <SlideOverDrawer
        open={drawer?.type === 'grade_submission' && Boolean(gradedSubmission)}
        onClose={() => setDrawer(null)}
        title={gradedSubAssignment?.title || 'Review submission'}
        subtitle={
          gradedSubStudent
            ? `${gradedSubStudent.full_name} · ${gradedSubStudent.email}`
            : undefined
        }
        footer={
          gradedSubmission && (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyKey === `grade-${gradedSubmission.id}`}
                onClick={() => handleSaveGrade(gradedSubmission)}
                className="btn-press h-10 px-4 rounded-lg bg-[#12345B] hover:bg-[#0D2847] text-white text-[13px] font-semibold disabled:opacity-50"
              >
                {busyKey === `grade-${gradedSubmission.id}`
                  ? 'Saving...'
                  : 'Publish grade'}
              </button>
            </div>
          )
        }
      >
        {gradedSubmission && gradedSubDraft && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {gradedSubmission.submission_url && (
                <a
                  href={gradedSubmission.submission_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#0F172A] inline-flex items-center gap-1.5"
                >
                  <span>Open link</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
                </a>
              )}
              {gradedSubmission.file_path && (
                <button
                  type="button"
                  disabled={busyKey === `dl-${gradedSubmission.id}`}
                  onClick={() => handleDownloadSubmission(gradedSubmission.id)}
                  className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-[#E6AD3C]" aria-hidden="true" />
                  <span>
                    {busyKey === `dl-${gradedSubmission.id}`
                      ? 'Opening...'
                      : `${gradedSubmission.file_name || 'Attachment'} (${formatFileSize(gradedSubmission.file_size_bytes || 0)})`}
                  </span>
                </button>
              )}
            </div>

            {gradedSubmission.notes && (
              <div className="space-y-1">
                <span className="text-[12px] font-medium text-slate-500">Student notes</span>
                <p className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-[13.5px] text-slate-700 whitespace-pre-line">
                  {gradedSubmission.notes}
                </p>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="gr-score" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Score (0–{gradedSubAssignment?.max_score ?? 100})
                </label>
                <input
                  id="gr-score"
                  type="number"
                  min={0}
                  max={gradedSubAssignment?.max_score ?? 100}
                  value={gradedSubDraft.score}
                  onChange={(e) =>
                    setGradeDrafts((prev) => ({
                      ...prev,
                      [gradedSubmission.id]: { ...gradedSubDraft, score: e.target.value },
                    }))
                  }
                  className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[14px] tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="gr-status" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Decision
                </label>
                <select
                  id="gr-status"
                  value={gradedSubDraft.status}
                  onChange={(e) =>
                    setGradeDrafts((prev) => ({
                      ...prev,
                      [gradedSubmission.id]: {
                        ...gradedSubDraft,
                        status:
                          e.target.value === 'needs_revision'
                            ? 'needs_revision'
                            : 'reviewed',
                      },
                    }))
                  }
                  className="portal-input w-full h-10 px-3 rounded-xl border border-slate-200 text-[13.5px] bg-white"
                >
                  <option value="reviewed">Reviewed</option>
                  <option value="needs_revision">Needs revision</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="gr-fb" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Feedback for student
              </label>
              <textarea
                id="gr-fb"
                rows={4}
                maxLength={2000}
                value={gradedSubDraft.feedback}
                onChange={(e) =>
                  setGradeDrafts((prev) => ({
                    ...prev,
                    [gradedSubmission.id]: { ...gradedSubDraft, feedback: e.target.value },
                  }))
                }
                placeholder="Write clear, constructive notes..."
                className="portal-input w-full px-3 py-2.5 rounded-xl border border-slate-200 text-[13.5px]"
              />
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
