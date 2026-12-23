'use client';

import React, { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import confetti from 'canvas-confetti';
import {
  COHORT_SCHEDULE,
  getProgramTuitionLabelNgn,
  type Faculty,
} from '@/data/academyData';
import { BankTransferCard } from '@/components/portal/BankTransferCard';
import {
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  MessageCircle,
  Send,
  ShieldCheck,
  AlertCircle,
  Award,
} from 'lucide-react';
import { N7BrandMark } from '@/components/N7BrandMark';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';

interface ApplicationPortalClientProps {
  faculties: Faculty[];
  registrationOpen: boolean;
  closedTrialIds: string[];
}

export function ApplicationPortalClient(props: ApplicationPortalClientProps) {
  const searchParams = useSearchParams();
  const trackParam = searchParams.get('track');
  const programParam = searchParams.get('program');

  return (
    <ApplicationPortalForm
      key={`${trackParam ?? ''}:${programParam ?? ''}`}
      {...props}
      trackParam={trackParam}
      programParam={programParam}
    />
  );
}

interface ApplicationPortalFormProps extends ApplicationPortalClientProps {
  trackParam: string | null;
  programParam: string | null;
}

function ApplicationPortalForm({
  faculties,
  registrationOpen,
  closedTrialIds,
  trackParam,
  programParam,
}: ApplicationPortalFormProps) {
  const totalPrograms = faculties.reduce((acc, f) => acc + f.programs.length, 0);
  const requestedClosedTrial = Boolean(
    programParam && closedTrialIds.includes(programParam)
  );

  const matchedFacByProgram = programParam
    ? faculties.find((f) => f.programs.some((p) => p.id === programParam))
    : undefined;
  const initialFaculty =
    trackParam && faculties.some((f) => f.id === trackParam)
      ? trackParam
      : matchedFacByProgram
        ? matchedFacByProgram.id
        : faculties[0].id;
  const initialFacObj =
    faculties.find((f) => f.id === initialFaculty) || faculties[0];
  const initialProgram =
    programParam && initialFacObj.programs.some((p) => p.id === programParam)
      ? programParam
      : initialFacObj.programs[0]?.id || '';

  const [step, setStep] = useState<number>(1);
  const [faculty, setFaculty] = useState<string>(initialFaculty);
  const [programId, setProgramId] = useState<string>(initialProgram);

  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [experience, setExperience] = useState<string>('Intermediate Builder');
  const [goals, setGoals] = useState<string>('');
  const [portfolioUrl, setPortfolioUrl] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [submissionResult, setSubmissionResult] = useState<{
    success: boolean;
    refCode: string;
    intakeType?: string;
  } | null>(null);

  const selectedFacultyObj =
    faculties.find((f) => f.id === faculty) || faculties[0];
  const selectedProgramObj =
    selectedFacultyObj.programs.find((p) => p.id === programId) ||
    selectedFacultyObj.programs[0];

  const handleFacultySelect = (fId: string) => {
    setFaculty(fId);
    const targetFac = faculties.find((f) => f.id === fId) || faculties[0];
    setProgramId(targetFac.programs[0]?.id || '');
  };

  const handleNext = () => {
    setErrorMsg('');
    if (step === 1 && !faculty) {
      setErrorMsg('Please select an academic faculty to proceed.');
      return;
    }
    if (step === 2) {
      if (!fullName.trim() || !email.trim()) {
        setErrorMsg('Please provide both your Full Name and Email address.');
        return;
      }
      if (!email.includes('@')) {
        setErrorMsg('Please enter a valid email address.');
        return;
      }
    }
    setStep((prev) => prev + 1);
  };

  const handleBack = () => {
    setErrorMsg('');
    setStep((prev) => prev - 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          faculty: selectedFacultyObj.title,
          programId: selectedProgramObj?.id || '',
          program: selectedProgramObj
            ? `${selectedProgramObj.code}: ${selectedProgramObj.title}`
            : 'Comprehensive Faculty Track',
          fullName,
          email,
          phone,
          experience,
          goals,
          portfolioUrl,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit application.');
      }

      setSubmissionResult({
        success: true,
        refCode: data.refCode,
        intakeType: data.intakeType,
      });

      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
      });
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('An unexpected error occurred. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isWaitlistSubmission =
    !registrationOpen || submissionResult?.intakeType === 'next-cohort-waitlist';

  const selectedTuitionLabel = selectedProgramObj
    ? getProgramTuitionLabelNgn(selectedProgramObj.code)
    : undefined;

  const whatsappText = encodeURIComponent(
    `Hello NIT7ER Academy! I have completed my ${
      isWaitlistSubmission ? 'next-cohort waitlist registration' : 'January 20 cohort intake application'
    }.\n\n` +
      `• Reference: ${submissionResult?.refCode || 'N/A'}\n` +
      `• Name: ${fullName}\n` +
      `• Faculty: ${selectedFacultyObj.title}\n` +
      `• Track: ${selectedProgramObj ? `${selectedProgramObj.code} - ${selectedProgramObj.title}` : 'Comprehensive Track'}\n` +
      (selectedTuitionLabel && !isWaitlistSubmission ? `• Tuition Fee: ${selectedTuitionLabel}\n` : '') +
      `• Experience: ${experience}\n` +
      `• Email: ${email}\n` +
      `• Phone: ${phone || 'N/A'}\n\n` +
      (isWaitlistSubmission
        ? `I would like to confirm my waitlist spot with Director Abdullah Qaasim-Falade.`
        : `I am attaching/sending my GTBank tuition transfer receipt to activate my Student Portal account.`)
  );

  return (
    <div className="max-w-4xl mx-auto space-y-8 sm:space-y-10">
      <Breadcrumbs
        items={[
          { label: 'Admissions & Catalog', href: '/programs' },
          { label: registrationOpen ? 'Cohort Application' : 'Next Cohort Waitlist' },
        ]}
      />

      {/* Header */}
      <div className="text-center space-y-3.5">
        <N7BrandMark size="xl" variant="gold" className="mx-auto" />
        <div className="inline-flex items-center gap-2 px-3.5 py-1 bg-[#EEF7FC] border border-[#D9E6F0] rounded-full text-xs font-mono">
          <span
            className={`w-2 h-2 rounded-full pulse-ring ${
              registrationOpen ? 'bg-[#1769AA]' : 'bg-[#E6AD3C]'
            }`}
          ></span>
          <span className="font-bold text-[#12345B]">
            {registrationOpen ? COHORT_SCHEDULE.openBadge : COHORT_SCHEDULE.closedBadge}
          </span>
        </div>
        <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#12345B] tracking-tight">
          {registrationOpen
            ? 'Cohort Application & Diagnostic Intake'
            : 'Next Cohort Waitlist & Diagnostic Intake'}
        </h1>
        <p className="text-sm sm:text-base text-[#475569] max-w-xl mx-auto">
          {registrationOpen
            ? `Apply for one of our ${totalPrograms} specialized program tracks. All cohorts are open for registration through ${COHORT_SCHEDULE.registrationCloses}; classes begin ${COHORT_SCHEDULE.classesStart}.`
            : `Registration for the ${COHORT_SCHEDULE.classesStart} cohort closed on ${COHORT_SCHEDULE.registrationCloses}. Select any of our ${totalPrograms} core tracks below to join the priority waitlist for the next intake.`}
        </p>
      </div>

      {/* Closed Trial Run Deep-Link Notice */}
      {requestedClosedTrial && !submissionResult && (
        <div className="p-4 sm:p-5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3 text-xs sm:text-sm text-amber-950">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-mono font-bold text-amber-900">
              ONE-OFF FRESHMAN TRIAL RUN CLOSED ({COHORT_SCHEDULE.registrationCloses.toUpperCase()})
            </p>
            <p className="leading-relaxed">
              Registration for the one-off <strong className="font-semibold">SWE-100: AI-Optimized Programming &amp; Coding</strong> trial cohort has ended and ongoing access is limited to registered, vetted students. You can still join the next-cohort waitlist for any of our {totalPrograms} core Academy tracks below.
            </p>
          </div>
        </div>
      )}

      {/* Success State */}
      {submissionResult ? (
        <div className="technical-border curve-asymmetric p-6 sm:p-10 bg-white text-center space-y-6 border border-[#D9E6F0] shadow-sm">
          <div className="w-14 h-14 bg-[#12345B] text-[#E6AD3C] rounded-full flex items-center justify-center mx-auto shadow-sm">
            <CheckCircle2 className="w-7 h-7" />
          </div>

          <div className="space-y-1.5">
            <span className="label-mono px-3 py-0.5 bg-[#EEF7FC] text-[#1769AA] rounded-full border border-[#D9E6F0] inline-block font-bold">
              {isWaitlistSubmission
                ? 'WAITLIST REGISTRATION LOGGED'
                : 'REGISTRATION LOGGED & VERIFIED'}
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#12345B] tracking-tight pt-1">
              {isWaitlistSubmission
                ? 'Added to Next Cohort Priority Waitlist'
                : 'Application Successfully Queued'}
            </h2>
            <p className="text-sm sm:text-base text-[#475569] max-w-md mx-auto">
              {isWaitlistSubmission
                ? 'Your candidate profile is locked into the priority waitlist for the next NIT7ER Academy intake. Keep your institutional reference code below:'
                : 'Your candidate profile has been logged in our January 20 cohort intake queue. Keep your institutional reference code below:'}
            </p>
          </div>

          <div className="p-4 bg-[#EEF7FC]/70 border border-[#D9E6F0] rounded-2xl inline-block text-center max-w-xs mx-auto shadow-2xs">
            <span className="label-mono text-[10px] text-[#64748B] block">
              APPLICATION REFERENCE
            </span>
            <span className="text-2xl font-mono font-bold tracking-widest text-[#12345B]">
              {submissionResult.refCode}
            </span>
          </div>

          <div className="p-5 bg-[#FAFCFE] border border-[#D9E6F0] rounded-2xl text-left max-w-lg mx-auto space-y-2 text-xs sm:text-sm font-mono">
            <span className="label-mono text-[10px] text-[#64748B] block">ENROLLMENT SELECTION</span>
            <div className="text-[#12345B] font-bold">
              {selectedFacultyObj.badge}: {selectedFacultyObj.title}
            </div>
            <div className="text-[#1769AA]">
              Track: {selectedProgramObj?.code} — {selectedProgramObj?.title}
            </div>
            <div className="text-[#64748B] pt-1">
              Candidate: {fullName} ({email})
            </div>
          </div>

          {!isWaitlistSubmission && (
            <div className="max-w-lg mx-auto">
              <BankTransferCard
                tuitionLabel={selectedTuitionLabel}
                programLabel={
                  selectedProgramObj
                    ? `${selectedProgramObj.code} — ${selectedProgramObj.title}`
                    : selectedFacultyObj.title
                }
                referenceCode={submissionResult.refCode}
                subtitle="Step 1: Transfer your tuition to the official GTBank account below. Step 2: Tap the WhatsApp button underneath to send your transfer receipt and Reference Code for Student Portal activation."
              />
            </div>
          )}

          <div className="p-6 bg-[#EEF7FC]/60 border border-[#D9E6F0] rounded-2xl text-left max-w-lg mx-auto space-y-3.5 shadow-2xs">
            <h4 className="label-mono text-[#12345B] flex items-center gap-1.5 font-bold">
              <MessageCircle className="w-4 h-4 text-[#1769AA]" />
              <span>
                {isWaitlistSubmission
                  ? 'RECOMMENDED: 1-TAP WHATSAPP CONFIRMATION'
                  : 'STEP 2: SEND RECEIPT & CONFIRM ON WHATSAPP'}
              </span>
            </h4>
            <p className="text-sm text-[#475569] leading-relaxed">
              {isWaitlistSubmission
                ? 'Tap below to send your pre-formatted waitlist reference directly to Director Abdullah Qaasim-Falade on WhatsApp:'
                : 'After completing your GTBank transfer, tap below to send your Reference Code and payment receipt on WhatsApp so we whitelist your email and unlock your Student Portal:'}
            </p>
            <a
              href={`https://wa.me/2347070763135?text=${whatsappText}`}
              target="_blank"
              rel="noreferrer"
              className="btn-press min-h-[48px] inline-flex items-center justify-center gap-2.5 w-full px-5 py-3.5 bg-[#12345B] hover:bg-[#1769AA] text-white text-sm font-bold rounded-full shadow-md transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-[#E6AD3C]" />
              <span>
                {isWaitlistSubmission
                  ? 'Confirm Waitlist on WhatsApp'
                  : 'Send Payment Receipt on WhatsApp'}
              </span>
            </a>
          </div>
        </div>
      ) : (
        /* Multi-Step Form */
        <div className="technical-border curve-asymmetric p-6 sm:p-8 lg:p-10 bg-white space-y-8 border border-[#D9E6F0] shadow-sm">
          {/* Progress Indicator */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs sm:text-sm font-bold text-[#64748B]">
              <span>[STEP 0{step} OF 03]</span>
              <span className="text-[#12345B]">
                {step === 1 && 'CHOOSE FACULTY & PROGRAM TRACK'}
                {step === 2 && 'PERSONAL & CONTACT DETAILS'}
                {step === 3 && 'EXPERIENCE & CAPSTONE GOAL'}
              </span>
            </div>
            <div className="w-full bg-[#EEF7FC] border border-[#D9E6F0] h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-[#1769AA] to-[#E6AD3C] h-full rounded-full transition-all duration-300"
                style={{ width: `${(step / 3) * 100}%` }}
              ></div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs sm:text-sm font-mono font-bold text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* STEP 1: Faculty & Program Selection */}
          {step === 1 && (
            <div className="space-y-8">
              <div className="space-y-4">
                <span className="label-mono block text-[#12345B]">
                  01. Select Foundational Academic Faculty
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {faculties.map((fac) => {
                    const isSelected = fac.id === faculty;
                    return (
                      <button
                        type="button"
                        key={fac.id}
                        onClick={() => handleFacultySelect(fac.id)}
                        className={`btn-press p-5 border text-left transition-all space-y-2 rounded-2xl ${
                          isSelected
                            ? 'border-[#12345B] bg-[#EEF7FC] ring-2 ring-[#12345B] shadow-2xs'
                            : 'border-[#D9E6F0] bg-white hover:border-[#1769AA]'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-xs">
                          <span className="font-bold text-[#1769AA]">
                            FACULTY {fac.number}
                          </span>
                          {isSelected && <span className="w-2.5 h-2.5 rounded-full bg-[#12345B]"></span>}
                        </div>
                        <h4 className="font-display font-bold text-base text-[#12345B] leading-snug">
                          {fac.title}
                        </h4>
                        <p className="text-xs sm:text-sm text-[#475569] line-clamp-2 leading-relaxed">
                          {fac.subtitle}
                        </p>
                        <span className="text-xs font-mono font-semibold text-[#1769AA] block pt-1">
                          {fac.programs.length} Specialized Tracks
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sub-Selection: Specialized Program Track */}
              <div className="space-y-4 pt-5 border-t border-[#D9E6F0]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="label-mono block text-[#12345B]">
                    Select Specialized Program Track in Faculty {selectedFacultyObj.number}
                  </span>
                  {selectedProgramObj && (
                    <Link
                      href={`/programs/${selectedFacultyObj.id}/${selectedProgramObj.id}`}
                      className="text-xs font-mono font-bold text-[#1769AA] hover:text-[#12345B] inline-flex items-center gap-1"
                    >
                      <span>Inspect {selectedProgramObj.code} Syllabus</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#E6AD3C]" />
                    </Link>
                  )}
                </div>

                <div className="space-y-3">
                  {selectedFacultyObj.programs.map((prog) => {
                    const isProgSelected = prog.id === programId;
                    return (
                      <button
                        type="button"
                        key={prog.id}
                        onClick={() => setProgramId(prog.id)}
                        className={`btn-press w-full p-5 border text-left rounded-2xl transition-all space-y-2 ${
                          isProgSelected
                            ? 'border-[#1769AA] bg-[#EEF7FC]/70 ring-1 ring-[#1769AA] shadow-2xs'
                            : 'border-[#D9E6F0] bg-white hover:border-[#1769AA]/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="label-mono px-2.5 py-0.5 bg-[#12345B] text-white rounded-md text-[10px]">
                              {prog.code}
                            </span>
                            <span className="font-display text-sm sm:text-base font-bold text-[#12345B]">
                              {prog.title}
                            </span>
                            {prog.tuitionOverride && (
                              <span className="px-2.5 py-0.5 bg-[#E6AD3C]/20 border border-[#E6AD3C]/50 text-[#12345B] rounded-full font-mono font-bold text-[10px]">
                                {prog.tuitionOverride.ngn} · {prog.tuitionOverride.badge}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs font-mono text-[#64748B]">
                            <span>{prog.duration}</span>
                            <span>•</span>
                            <span className="px-2 py-0.5 bg-white border border-[#D9E6F0] rounded-md">
                              {prog.level}
                            </span>
                            {isProgSelected && (
                              <span className="w-2.5 h-2.5 rounded-full bg-[#1769AA]"></span>
                            )}
                          </div>
                        </div>

                        <p className="text-xs sm:text-sm text-[#475569]">
                          {prog.tagline}
                        </p>

                        <div className="flex items-center gap-1.5 text-xs font-mono font-medium text-[#1769AA] pt-1">
                          <Award className="w-3.5 h-3.5 text-[#E6AD3C] shrink-0" />
                          <span>Capstone: {prog.capstoneProject.title}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Personal Details */}
          {step === 2 && (
            <div className="space-y-4">
              <span className="label-mono block text-[#12345B]">
                02. Candidate Information
              </span>
              <div className="space-y-3 font-mono">
                <div>
                  <label className="block text-xs font-bold text-[#12345B] mb-1">
                    FULL LEGAL NAME *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Adebayo Ogunlesi"
                    className="w-full px-4 py-2.5 bg-[#FAFCFE] border border-[#D9E6F0] rounded-xl text-xs sm:text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA] focus:ring-1 focus:ring-[#1769AA]/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#12345B] mb-1">
                    EMAIL ADDRESS *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@domain.com"
                    className="w-full px-4 py-2.5 bg-[#FAFCFE] border border-[#D9E6F0] rounded-xl text-xs sm:text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA] focus:ring-1 focus:ring-[#1769AA]/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#12345B] mb-1">
                    WHATSAPP PHONE NUMBER (WITH COUNTRY CODE)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+234 901 234 5678"
                    className="w-full px-4 py-2.5 bg-[#FAFCFE] border border-[#D9E6F0] rounded-xl text-xs sm:text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA] focus:ring-1 focus:ring-[#1769AA]/20"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Goals & Experience */}
          {step === 3 && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <span className="label-mono block text-[#12345B]">
                03. Diagnostic Alignment &amp; Goals
              </span>

              {/* Selected Track Confirmation */}
              <div className="p-3.5 bg-[#EEF7FC]/70 border border-[#D9E6F0] rounded-xl space-y-1 font-mono text-xs">
                <span className="label-mono text-[9px] text-[#64748B] block">SELECTED TRACK</span>
                <div className="text-[#12345B] font-bold">
                  {selectedFacultyObj.badge}: {selectedFacultyObj.title}
                </div>
                <div className="text-[#1769AA]">
                  Track: {selectedProgramObj?.code} — {selectedProgramObj?.title} ({selectedProgramObj?.duration})
                </div>
              </div>

              <div className="space-y-3 font-mono">
                <div>
                  <label className="block text-xs font-bold text-[#12345B] mb-1">
                    CURRENT EXPERIENCE LEVEL
                  </label>
                  <select
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    className="w-full px-4 py-2.5 bg-[#FAFCFE] border border-[#D9E6F0] rounded-xl text-xs text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                  >
                    <option value="Self-Taught Beginner">Self-Taught Beginner (Foundational concepts)</option>
                    <option value="Intermediate Builder">Intermediate Builder (Can ship with guidance)</option>
                    <option value="Experienced Professional">Experienced Professional (Upskilling &amp; Systems)</option>
                    <option value="Founder / Entrepreneur">Founder / Solo Entrepreneur</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#12345B] mb-1">
                    INTENDED CAPSTONE DELIVERABLE OR MOTIVATION
                  </label>
                  <textarea
                    rows={3}
                    value={goals}
                    onChange={(e) => setGoals(e.target.value)}
                    placeholder={`Describe your goals for ${selectedProgramObj ? selectedProgramObj.title : 'this track'}...`}
                    className="w-full px-4 py-2.5 bg-[#FAFCFE] border border-[#D9E6F0] rounded-xl text-xs sm:text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                  ></textarea>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#12345B] mb-1">
                    PORTFOLIO, GITHUB, OR WORK SAMPLE (OPTIONAL)
                  </label>
                  <input
                    type="url"
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    placeholder="https://github.com/yourhandle or portfolio"
                    className="w-full px-4 py-2.5 bg-[#FAFCFE] border border-[#D9E6F0] rounded-xl text-xs sm:text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                  />
                </div>
              </div>

              <div className="p-3.5 bg-[#EEF7FC]/70 border border-[#D9E6F0] rounded-xl text-xs text-[#64748B] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#1769AA] shrink-0" />
                <span>
                  By submitting, you commit to NIT7ER Academy’s daily execution standards, reality telemetry, and public capstone defense.
                </span>
              </div>
            </form>
          )}

          {/* Navigation Controls */}
          <div className="pt-4 border-t border-[#D9E6F0] flex flex-wrap items-center justify-between gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={handleBack}
                disabled={isSubmitting}
                className="btn-press inline-flex items-center gap-1.5 px-4 py-2 border border-[#D9E6F0] rounded-full text-xs font-mono font-bold text-[#64748B] hover:text-[#12345B] hover:bg-[#EEF7FC] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>PREVIOUS</span>
              </button>
            ) : (
              <div></div>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="btn-press inline-flex items-center gap-2 px-6 py-2.5 bg-[#12345B] text-white text-xs sm:text-sm font-mono font-bold rounded-full hover:bg-[#1769AA] transition-colors shadow-sm ml-auto"
              >
                <span>CONTINUE</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#E6AD3C]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="btn-press inline-flex items-center gap-2 px-6 py-2.5 bg-[#E6AD3C] hover:bg-[#F5C842] text-[#12345B] text-xs sm:text-sm font-mono font-bold rounded-full transition-colors disabled:opacity-50 shadow-sm ml-auto"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isSubmitting
                    ? 'REGISTERING...'
                    : registrationOpen
                      ? 'SUBMIT APPLICATION'
                      : 'JOIN NEXT COHORT WAITLIST'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
