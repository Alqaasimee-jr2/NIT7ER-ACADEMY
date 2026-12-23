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
  ArrowLeft,
  Plus,
} from 'lucide-react';
import { FACULTIES } from '@/data/academyData';
import { formatFileSize } from '@/lib/portal/limits';
import type {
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
    trialOnly: Boolean(prog.trialOnly),
  }))
);

type AdminTab = 'applications' | 'students' | 'content' | 'grading';

function formatDt(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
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
  const [tab, setTab] = useState<AdminTab>('applications');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [applications, setApplications] = useState(initialApplications);
  const [appTrackChoices, setAppTrackChoices] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const a of initialApplications) {
      map[a.id] = a.program_code || ALL_TRACKS[0]?.code || 'SWE-100';
    }
    return map;
  });

  const [profiles, setProfiles] = useState(initialProfiles);
  const [preapproved, setPreapproved] = useState(initialPreapproved);
  const [studentEdits, setStudentEdits] = useState<
    Record<string, { vetted: boolean; role: 'student' | 'admin'; codes: string[] }>
  >(() => {
    const map: Record<string, { vetted: boolean; role: 'student' | 'admin'; codes: string[] }> = {};
    for (const p of initialProfiles) {
      map[p.id] = {
        vetted: p.vetted,
        role: p.role,
        codes: initialEnrollments
          .filter((e) => e.user_id === p.id && e.status === 'active')
          .map((e) => e.program_code),
      };
    }
    return map;
  });

  // Pre-whitelist form
  const [preEmail, setPreEmail] = useState('');
  const [preName, setPreName] = useState('');
  const [preRole, setPreRole] = useState<'student' | 'admin'>('student');
  const [preCodes, setPreCodes] = useState<string[]>(['SWE-100']);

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
  const unvettedCount = profiles.filter((p) => !p.vetted && p.role !== 'admin').length;
  const pendingGradesCount = submissions.filter((s) => s.status === 'submitted').length;

  const notify = (type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
  };

  // --- Application actions ---
  const handleAppDecision = async (appId: string, action: 'approve' | 'reject') => {
    setBusyKey(`app-${appId}`);
    setToast(null);
    try {
      const res = await fetch(`/api/portal/admin/applications/${appId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          programCode: appTrackChoices[appId],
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
      notify(
        'ok',
        action === 'approve'
          ? `Approved & pre-whitelisted for ${data.programCode}${
              data.autoActivatedAccount ? ' (existing portal account unlocked automatically!)' : '.'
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

  // --- Pre-whitelist & Student Roster actions ---
  const togglePreCode = (code: string) => {
    setPreCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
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
          role: preRole,
          programCodes: preCodes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to pre-whitelist email.');

      setPreapproved((prev) => [
        data.preapproved,
        ...prev.filter((p) => p.email !== data.preapproved.email),
      ]);
      setPreEmail('');
      setPreName('');
      notify(
        'ok',
        `Pre-whitelisted ${data.preapproved.email}${
          data.autoActivatedAccount ? ' and immediately activated their portal account.' : '.'
        }`
      );
      router.refresh();
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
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
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const toggleStudentCode = (userId: string, code: string) => {
    setStudentEdits((prev) => {
      const curr = prev[userId] || { vetted: false, role: 'student' as const, codes: [] };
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
          role: draft.role,
          programCodes: draft.codes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update student.');

      setProfiles((prev) =>
        prev.map((p) =>
          p.id === userId ? { ...p, vetted: data.vetted, role: data.role } : p
        )
      );
      notify('ok', 'Student access & track enrollments saved.');
      router.refresh();
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusyKey(null);
    }
  };

  // --- Content Manager actions ---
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
      if (!res.ok) throw new Error(data.error || 'Failed to create class link.');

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
      if (!res.ok) throw new Error(data.error || 'Failed to create assignment.');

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
      notify('ok', 'Announcement published to vetted students.');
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

  // --- Grading actions ---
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
      notify('ok', 'Grade & feedback published to student.');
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
          { label: 'Student Portal', href: '/portal' },
          { label: 'Director Admin Console' },
        ]}
      />

      {/* Admin Header */}
      <section className="rounded-2xl sm:rounded-3xl bg-[#12345B] text-white p-6 sm:p-8 shadow-lg border border-[#1769AA]/30 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E6AD3C] text-[#12345B] font-mono text-[11px] font-bold">
            {'DIRECTOR CONSOLE // FULL LMS CONTROL'}
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            NIT7ER Academy Operations &amp; Vetting
          </h1>
          <p className="text-xs sm:text-sm text-white/80 font-mono">
            Signed in as {adminProfile.full_name} ({adminProfile.email}) • Managing all 13 internal tracks (including private SWE-100)
          </p>
        </div>

        <Link
          href="/portal"
          className="btn-press inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 font-mono text-xs font-bold text-white shrink-0"
        >
          <ArrowLeft className="w-4 h-4 text-[#E6AD3C]" />
          <span>STUDENT PORTAL VIEW</span>
        </Link>
      </section>

      {/* Notification Banner */}
      {toast && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-mono ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{toast.msg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 Console Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono text-xs">
        {[
          {
            id: 'applications' as const,
            label: 'Intake Queue',
            badge: pendingAppsCount,
            icon: Inbox,
          },
          {
            id: 'students' as const,
            label: 'Students & Vetting',
            badge: unvettedCount,
            icon: Users,
          },
          {
            id: 'content' as const,
            label: 'Classes & Homework',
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
              onClick={() => setTab(item.id)}
              className={`btn-press p-4 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all ${
                active
                  ? 'bg-[#12345B] text-white border-[#12345B] shadow-sm'
                  : 'bg-white text-[#12345B] border-[#D9E6F0] hover:border-[#1769AA]'
              }`}
            >
              <span className="flex items-center gap-2 font-bold">
                <Icon className={`w-4 h-4 ${active ? 'text-[#E6AD3C]' : 'text-[#1769AA]'}`} />
                <span>{item.label}</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  active ? 'bg-[#E6AD3C] text-[#12345B]' : 'bg-[#EEF7FC] text-[#1769AA]'
                }`}
              >
                {item.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: APPLICATIONS (/apply Sync) */}
      {tab === 'applications' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-extrabold text-[#12345B]">
              Diagnostic Applications (/apply Auto-Sync)
            </h2>
            <span className="font-mono text-xs text-[#64748B]">
              {applications.length} total • {pendingAppsCount} pending review
            </span>
          </div>

          {applications.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white border border-[#D9E6F0] text-center text-sm text-[#64748B]">
              No applications received yet. Submissions from <code className="font-mono">/apply</code> appear here automatically.
            </div>
          ) : (
            <div className="space-y-3">
              {applications.map((app) => (
                <article
                  key={app.id}
                  className="p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-[#12345B] text-[#E6AD3C] font-bold">
                        {app.ref_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold uppercase ${
                          app.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : app.status === 'rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {app.status}
                      </span>
                      <span className="text-[#64748B]">{app.intake_type}</span>
                      <span className="text-[#64748B]">• {formatDt(app.created_at)}</span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[#12345B]">
                      {app.full_name} — <span className="font-mono text-xs text-[#1769AA]">{app.email}</span>
                    </h3>
                    <p className="text-xs text-[#475569]">
                      <strong>Applied for:</strong> {app.program} ({app.faculty}) • <strong>Level:</strong> {app.experience || 'N/A'} • <strong>Phone:</strong> {app.phone || 'N/A'}
                    </p>
                    {app.goals && (
                      <p className="text-xs text-[#64748B] italic">&ldquo;{app.goals}&rdquo;</p>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 font-mono text-xs">
                    <select
                      value={appTrackChoices[app.id] || 'SWE-100'}
                      onChange={(e) =>
                        setAppTrackChoices((prev) => ({
                          ...prev,
                          [app.id]: e.target.value,
                        }))
                      }
                      className="px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] text-[#12345B]"
                    >
                      {ALL_TRACKS.map((t) => (
                        <option key={t.code} value={t.code}>
                          {t.code} — {t.title}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={busyKey === `app-${app.id}`}
                      onClick={() => handleAppDecision(app.id, 'approve')}
                      className="btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white font-bold disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#E6AD3C]" />
                      <span>Approve &amp; Whitelist</span>
                    </button>

                    {app.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyKey === `app-${app.id}`}
                        onClick={() => handleAppDecision(app.id, 'reject')}
                        className="btn-press inline-flex items-center justify-center gap-1 px-3 py-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 font-bold"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: STUDENTS & PRE-WHITELIST */}
      {tab === 'students' && (
        <div className="space-y-8">
          {/* Manual Pre-Whitelist Box */}
          <section className="p-6 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-4">
            <h2 className="font-display text-lg font-extrabold text-[#12345B]">
              Pre-Whitelist Vetted Student Email (Instant Unlock on Sign-Up)
            </h2>
            <form onSubmit={handleAddPreapprove} className="space-y-4 font-mono text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="email"
                  required
                  value={preEmail}
                  onChange={(e) => setPreEmail(e.target.value)}
                  placeholder="student@email.com *"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                />
                <input
                  type="text"
                  value={preName}
                  onChange={(e) => setPreName(e.target.value)}
                  placeholder="Full Name (optional)"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                />
                <select
                  value={preRole}
                  onChange={(e) => setPreRole(e.target.value as 'student' | 'admin')}
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                >
                  <option value="student">Role: Vetted Student</option>
                  <option value="admin">Role: Director Admin</option>
                </select>
              </div>

              <div className="space-y-2">
                <span className="block font-bold text-[#12345B]">
                  ASSIGN ENROLLED TRACKS (INCLUDES PRIVATE SWE-100):
                </span>
                <div className="flex flex-wrap gap-2">
                  {ALL_TRACKS.map((t) => {
                    const checked = preCodes.includes(t.code);
                    return (
                      <button
                        key={t.code}
                        type="button"
                        onClick={() => togglePreCode(t.code)}
                        className={`px-3 py-1.5 rounded-full border text-[11px] font-bold transition-colors ${
                          checked
                            ? 'bg-[#12345B] text-[#E6AD3C] border-[#12345B]'
                            : 'bg-[#FAFCFE] text-[#4A607A] border-[#D9E6F0] hover:border-[#1769AA]'
                        }`}
                      >
                        {t.code}
                        {t.trialOnly ? ' ★' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={busyKey === 'preapprove-add'}
                className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white font-bold"
              >
                <Plus className="w-4 h-4 text-[#E6AD3C]" />
                <span>PRE-WHITELIST EMAIL</span>
              </button>
            </form>

            {preapproved.length > 0 && (
              <div className="pt-4 border-t border-[#D9E6F0] space-y-2">
                <span className="font-mono text-[11px] font-bold text-[#64748B] block">
                  ACTIVE PRE-WHITELIST ({preapproved.length})
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {preapproved.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] flex items-center justify-between gap-2 text-xs font-mono"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#12345B] truncate">
                          {item.email}{' '}
                          <span className="text-[10px] text-[#1769AA] uppercase">({item.role})</span>
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate">
                          Tracks: {(item.program_codes || []).join(', ') || 'None'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey === `pre-del-${item.id}`}
                        onClick={() => handleDeletePreapprove(item.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                        aria-label={`Remove ${item.email}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Registered Student Accounts */}
          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-[#12345B]">
              Registered Portal Accounts ({profiles.length})
            </h2>
            {profiles.map((stu) => {
              const draft = studentEdits[stu.id] || {
                vetted: stu.vetted,
                role: stu.role,
                codes: [],
              };
              return (
                <div
                  key={stu.id}
                  className="p-5 rounded-2xl bg-white border border-[#D9E6F0] space-y-3 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display font-bold text-[#12345B]">
                          {stu.full_name || stu.email}
                        </h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
                            draft.vetted || draft.role === 'admin'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {draft.role === 'admin'
                            ? 'Admin'
                            : draft.vetted
                              ? 'Vetted'
                              : 'Pending Vetting'}
                        </span>
                      </div>
                      <p className="font-mono text-xs text-[#64748B]">{stu.email}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.vetted}
                          onChange={(e) =>
                            setStudentEdits((prev) => ({
                              ...prev,
                              [stu.id]: { ...draft, vetted: e.target.checked },
                            }))
                          }
                        />
                        <span className="font-bold text-[#12345B]">Vetted</span>
                      </label>

                      <select
                        value={draft.role}
                        onChange={(e) =>
                          setStudentEdits((prev) => ({
                            ...prev,
                            [stu.id]: {
                              ...draft,
                              role: e.target.value as 'student' | 'admin',
                            },
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[#FAFCFE] border border-[#D9E6F0]"
                      >
                        <option value="student">Student</option>
                        <option value="admin">Admin</option>
                      </select>

                      <button
                        type="button"
                        disabled={busyKey === `stu-${stu.id}`}
                        onClick={() => handleSaveStudent(stu.id)}
                        className="btn-press px-4 py-2 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white font-bold"
                      >
                        {busyKey === `stu-${stu.id}` ? 'Saving...' : 'Save Access'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#D9E6F0]/70 font-mono">
                    {ALL_TRACKS.map((t) => {
                      const active = draft.codes.includes(t.code);
                      return (
                        <button
                          key={t.code}
                          type="button"
                          onClick={() => toggleStudentCode(stu.id, t.code)}
                          className={`px-2.5 py-1 rounded-full border text-[11px] font-bold transition-colors ${
                            active
                              ? 'bg-[#EEF7FC] border-[#1769AA] text-[#12345B]'
                              : 'bg-white border-[#D9E6F0] text-[#64748B] hover:border-[#1769AA]'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {t.code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      )}

      {/* TAB 3: CONTENT MANAGER */}
      {tab === 'content' && (
        <div className="space-y-8">
          {/* 1. Online Class Links */}
          <section className="p-6 rounded-2xl bg-white border border-[#D9E6F0] space-y-5 shadow-2xs">
            <div className="flex items-center gap-2">
              <Video className="w-5 h-5 text-[#1769AA]" />
              <h2 className="font-display text-xl font-extrabold text-[#12345B]">
                Post Online Class Link
              </h2>
            </div>

            <form onSubmit={handleCreateSession} className="space-y-3 font-mono text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  value={sessCode}
                  onChange={(e) => setSessCode(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                >
                  {ALL_TRACKS.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.code} — {t.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={sessTitle}
                  onChange={(e) => setSessTitle(e.target.value)}
                  placeholder="Session title (e.g. Week 01 Live Coding Lab) *"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] md:col-span-2"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="url"
                  required
                  value={sessMeetingUrl}
                  onChange={(e) => setSessMeetingUrl(e.target.value)}
                  placeholder="https://meet.google.com/... or Zoom link *"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                />
                <input
                  type="url"
                  value={sessRecordingUrl}
                  onChange={(e) => setSessRecordingUrl(e.target.value)}
                  placeholder="Optional recording URL"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <input
                  type="datetime-local"
                  value={sessDate}
                  onChange={(e) => setSessDate(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                />
                <input
                  type="number"
                  min={15}
                  max={480}
                  value={sessDuration}
                  onChange={(e) => setSessDuration(e.target.value)}
                  placeholder="Duration mins"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                />
                <label className="inline-flex items-center gap-2 font-bold text-[#12345B]">
                  <input
                    type="checkbox"
                    checked={sessLive}
                    onChange={(e) => setSessLive(e.target.checked)}
                  />
                  <span>Mark LIVE NOW</span>
                </label>
              </div>

              <textarea
                rows={2}
                value={sessNotes}
                onChange={(e) => setSessNotes(e.target.value)}
                placeholder="Optional prep notes or agenda..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
              />

              <button
                type="submit"
                disabled={busyKey === 'sess-create'}
                className="btn-press px-5 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white font-bold"
              >
                {busyKey === 'sess-create' ? 'Publishing...' : 'PUBLISH CLASS LINK'}
              </button>
            </form>

            {sessions.length > 0 && (
              <div className="pt-4 border-t border-[#D9E6F0] space-y-2">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div>
                      <span className="px-2 py-0.5 rounded bg-[#12345B] text-[#E6AD3C] font-bold mr-2">
                        {s.program_code}
                      </span>
                      <strong className="text-[#12345B]">{s.title}</strong>
                      <span className="text-[#64748B] ml-2">({formatDt(s.scheduled_at)})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleLive(s)}
                        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-bold ${
                          s.is_live
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-white border border-[#D9E6F0] text-[#64748B]'
                        }`}
                      >
                        <Radio className="w-3 h-3" />
                        <span>{s.is_live ? 'LIVE' : 'Set Live'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(s.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                        aria-label="Delete session"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Homework & Projects */}
          <section className="p-6 rounded-2xl bg-white border border-[#D9E6F0] space-y-5 shadow-2xs">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#1769AA]" />
              <h2 className="font-display text-xl font-extrabold text-[#12345B]">
                Post Homework or Project
              </h2>
            </div>

            <form onSubmit={handleCreateAssignment} className="space-y-3 font-mono text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  value={assignCode}
                  onChange={(e) => setAssignCode(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                >
                  {ALL_TRACKS.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.code} — {t.title}
                    </option>
                  ))}
                </select>
                <select
                  value={assignType}
                  onChange={(e) => setAssignType(e.target.value as 'homework' | 'project')}
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                >
                  <option value="homework">Type: Homework</option>
                  <option value="project">Type: Project / Sprint</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={assignMaxScore}
                  onChange={(e) => setAssignMaxScore(e.target.value)}
                  placeholder="Max score (e.g. 100)"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  placeholder="Homework / Project title *"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] md:col-span-2"
                />
                <input
                  type="datetime-local"
                  value={assignDue}
                  onChange={(e) => setAssignDue(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                />
              </div>

              <input
                type="url"
                value={assignResourceUrl}
                onChange={(e) => setAssignResourceUrl(e.target.value)}
                placeholder="Optional starter repo / reference doc URL"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
              />

              <textarea
                rows={4}
                required
                value={assignInstructions}
                onChange={(e) => setAssignInstructions(e.target.value)}
                placeholder="Full instructions, acceptance criteria, and submission expectations... *"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
              />

              <button
                type="submit"
                disabled={busyKey === 'assign-create'}
                className="btn-press px-5 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white font-bold"
              >
                {busyKey === 'assign-create' ? 'Publishing...' : 'PUBLISH HOMEWORK / PROJECT'}
              </button>
            </form>

            {assignments.length > 0 && (
              <div className="pt-4 border-t border-[#D9E6F0] space-y-2">
                {assignments.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div>
                      <span className="px-2 py-0.5 rounded bg-[#12345B] text-[#E6AD3C] font-bold mr-2">
                        {a.program_code}
                      </span>
                      <span className="uppercase text-[10px] text-[#1769AA] font-bold mr-2">
                        [{a.type}]
                      </span>
                      <strong className="text-[#12345B]">{a.title}</strong>
                      <span className="text-[#64748B] ml-2">
                        • Max {a.max_score} pts • Due {formatDt(a.due_at)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAssignment(a.id)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                      aria-label="Delete assignment"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. Announcements */}
          <section className="p-6 rounded-2xl bg-white border border-[#D9E6F0] space-y-5 shadow-2xs">
            <div className="flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#1769AA]" />
              <h2 className="font-display text-xl font-extrabold text-[#12345B]">
                Post Announcement
              </h2>
            </div>

            <form onSubmit={handleCreateAnnouncement} className="space-y-3 font-mono text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  value={annCode}
                  onChange={(e) => setAnnCode(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                >
                  <option value="ALL">Audience: Studio-Wide (All Vetted Students)</option>
                  {ALL_TRACKS.map((t) => (
                    <option key={t.code} value={t.code}>
                      Track Only: {t.code} — {t.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Announcement headline *"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] md:col-span-2"
                />
              </div>

              <textarea
                rows={3}
                required
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Write cohort update, schedule change, or reminder... *"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 font-bold text-[#12345B]">
                  <input
                    type="checkbox"
                    checked={annPinned}
                    onChange={(e) => setAnnPinned(e.target.checked)}
                  />
                  <span>Pin to top of Student Portal</span>
                </label>

                <button
                  type="submit"
                  disabled={busyKey === 'ann-create'}
                  className="btn-press px-5 py-2.5 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white font-bold"
                >
                  {busyKey === 'ann-create' ? 'Publishing...' : 'PUBLISH ANNOUNCEMENT'}
                </button>
              </div>
            </form>

            {announcements.length > 0 && (
              <div className="pt-4 border-t border-[#D9E6F0] space-y-2">
                {announcements.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0] flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div>
                      <span className="px-2 py-0.5 rounded bg-[#12345B] text-[#E6AD3C] font-bold mr-2">
                        {a.program_code || 'STUDIO-WIDE'}
                      </span>
                      <strong className="text-[#12345B]">{a.title}</strong>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTogglePin(a)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold ${
                          a.pinned
                            ? 'bg-[#EEF7FC] text-[#1769AA] border border-[#1769AA]/30'
                            : 'bg-white border border-[#D9E6F0] text-[#64748B]'
                        }`}
                      >
                        <Pin className="w-3 h-3" />
                        <span>{a.pinned ? 'Pinned' : 'Pin'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAnnouncement(a.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                        aria-label="Delete announcement"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: GRADING QUEUE */}
      {tab === 'grading' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-extrabold text-[#12345B]">
              Student Submissions &amp; Grading
            </h2>
            <div className="flex items-center gap-2 font-mono text-xs">
              <button
                type="button"
                onClick={() => setGradeFilter('pending')}
                className={`px-3.5 py-1.5 rounded-full font-bold ${
                  gradeFilter === 'pending'
                    ? 'bg-[#12345B] text-white'
                    : 'bg-white border border-[#D9E6F0] text-[#4A607A]'
                }`}
              >
                Needs Review ({pendingGradesCount})
              </button>
              <button
                type="button"
                onClick={() => setGradeFilter('all')}
                className={`px-3.5 py-1.5 rounded-full font-bold ${
                  gradeFilter === 'all'
                    ? 'bg-[#12345B] text-white'
                    : 'bg-white border border-[#D9E6F0] text-[#4A607A]'
                }`}
              >
                All Submissions ({submissions.length})
              </button>
            </div>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white border border-[#D9E6F0] text-center text-sm text-[#64748B]">
              {gradeFilter === 'pending'
                ? 'All caught up — zero ungraded submissions right now!'
                : 'No student submissions have been uploaded yet.'}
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
                    className="p-5 rounded-2xl bg-white border border-[#D9E6F0] shadow-2xs space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-[#12345B] text-[#E6AD3C] font-bold">
                            {assignment?.program_code || 'TRACK'}
                          </span>
                          <span className="font-bold text-[#1769AA] uppercase">
                            {assignment?.type || 'work'}
                          </span>
                          <span className="text-[#64748B]">
                            Submitted {formatDt(sub.submitted_at)}
                          </span>
                        </div>
                        <h3 className="font-display text-base sm:text-lg font-bold text-[#12345B]">
                          {assignment?.title || 'Assignment'} —{' '}
                          <span className="text-[#1769AA]">
                            {student?.full_name || student?.email || sub.user_id}
                          </span>
                        </h3>
                        {student && (
                          <p className="font-mono text-xs text-[#64748B]">{student.email}</p>
                        )}
                      </div>

                      <span className="px-3 py-1 rounded-full bg-[#EEF7FC] border border-[#D9E6F0] font-mono text-[11px] font-bold uppercase text-[#12345B]">
                        {sub.status.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                      {sub.submission_url && (
                        <a
                          href={sub.submission_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EEF7FC] text-[#1769AA] font-bold hover:underline"
                        >
                          <span>Open Submitted Link</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {sub.file_path && sub.file_name && (
                        <button
                          type="button"
                          disabled={busyKey === `dl-${sub.id}`}
                          onClick={() => handleDownloadSubmission(sub.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAFCFE] border border-[#D9E6F0] hover:border-[#1769AA] text-[#12345B] font-bold"
                        >
                          <Download className="w-3.5 h-3.5 text-[#1769AA]" />
                          <span>
                            {sub.file_name} ({formatFileSize(sub.file_size_bytes || 0)})
                          </span>
                        </button>
                      )}
                    </div>

                    {sub.notes && (
                      <p className="text-xs sm:text-sm text-[#475569] bg-[#FAFCFE] p-3 rounded-xl border border-[#D9E6F0]">
                        {sub.notes}
                      </p>
                    )}

                    {/* Grading Controls */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-[#D9E6F0] font-mono text-xs">
                      <div className="md:col-span-2">
                        <label className="block font-bold text-[#12345B] mb-1">
                          SCORE (/{assignment?.max_score || 100})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={assignment?.max_score || 100}
                          value={draft.score}
                          onChange={(e) =>
                            setGradeDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, score: e.target.value },
                            }))
                          }
                          placeholder="e.g. 90"
                          className="w-full px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                        />
                      </div>

                      <div className="md:col-span-3">
                        <label className="block font-bold text-[#12345B] mb-1">STATUS</label>
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            setGradeDrafts((prev) => ({
                              ...prev,
                              [sub.id]: {
                                ...draft,
                                status: e.target.value as 'reviewed' | 'needs_revision',
                              },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                        >
                          <option value="reviewed">Reviewed / Passed</option>
                          <option value="needs_revision">Needs Revision</option>
                        </select>
                      </div>

                      <div className="md:col-span-5">
                        <label className="block font-bold text-[#12345B] mb-1">
                          DIRECTOR FEEDBACK
                        </label>
                        <input
                          type="text"
                          value={draft.feedback}
                          onChange={(e) =>
                            setGradeDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, feedback: e.target.value },
                            }))
                          }
                          placeholder="Concise engineering critique or next steps..."
                          className="w-full px-3 py-2 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]"
                        />
                      </div>

                      <div className="md:col-span-2 flex items-end">
                        <button
                          type="button"
                          disabled={busyKey === `grade-${sub.id}`}
                          onClick={() => handleSaveGrade(sub)}
                          className="btn-press w-full py-2.5 px-4 rounded-full bg-[#E6AD3C] hover:bg-[#F5C842] text-[#12345B] font-bold"
                        >
                          {busyKey === `grade-${sub.id}` ? 'Saving...' : 'Save Grade'}
                        </button>
                      </div>
                    </div>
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
