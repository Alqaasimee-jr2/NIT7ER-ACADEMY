'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
} from 'lucide-react';
import { N7BrandMark } from '@/components/N7BrandMark';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { isOwnerAdminEmail } from '@/lib/supabase/config';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'reset';

export function PortalAuthClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialModeParam = searchParams.get('mode');
  const nextPath = searchParams.get('next') || '/portal';
  const callbackError = searchParams.get('error');

  const initialMode: AuthMode =
    initialModeParam === 'signup'
      ? 'signup'
      : initialModeParam === 'reset'
        ? 'reset'
        : initialModeParam === 'forgot'
          ? 'forgot'
          : 'signin';

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(
    callbackError === 'auth_callback_failed'
      ? 'Your confirmation or recovery link has expired. Please try again.'
      : ''
  );
  const [successMsg, setSuccessMsg] = useState('');

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const origin =
        typeof window !== 'undefined'
          ? window.location.origin
          : process.env.NEXT_PUBLIC_SITE_URL || 'https://nit7er-academy.vercel.app';

      if (mode === 'signin') {
        const normalizedEmail = email.trim().toLowerCase();
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) throw error;

        const safeNext =
          nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/portal';
        const destination =
          safeNext === '/portal' && isOwnerAdminEmail(normalizedEmail)
            ? '/portal/admin'
            : safeNext;
        router.push(destination);
        router.refresh();
        return;
      }

      if (mode === 'signup') {
        if (!fullName.trim()) {
          throw new Error('Please enter your full legal name.');
        }
        if (password.length < 8) {
          throw new Error('Password must be at least 8 characters long.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            emailRedirectTo: `${origin}/auth/callback?next=/portal`,
            data: {
              full_name: fullName.trim(),
            },
          },
        });
        if (error) throw error;

        if (data.session) {
          router.push('/portal');
          router.refresh();
          return;
        }

        setSuccessMsg(
          'Account created! Check your email inbox for the confirmation link, then sign in. Pre-whitelisted students unlock automatically.'
        );
        return;
      }

      if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim().toLowerCase(),
          {
            redirectTo: `${origin}/auth/callback?next=/portal/login?mode=reset`,
          }
        );
        if (error) throw error;

        setSuccessMsg(
          'Password reset link sent. Check your inbox to choose a new password.'
        );
        return;
      }

      if (mode === 'reset') {
        if (password.length < 8) {
          throw new Error('New password must be at least 8 characters long.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;

        setSuccessMsg('Password updated. Opening your portal...');
        router.push('/portal');
        router.refresh();
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Authentication error. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F8FAFC] px-4 py-5 sm:px-6 sm:py-7">
      {/* Minimal Top Bar */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-[#0F172A] transition-colors py-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>NIT7ER Academy</span>
        </Link>

        <Link
          href="/apply"
          className="text-[13px] font-medium text-slate-500 hover:text-[#1769AA] transition-colors py-1.5"
        >
          Apply for cohort →
        </Link>
      </header>

      {/* Centered Auth Card */}
      <main className="w-full max-w-[400px] mx-auto my-8 sm:my-12 workspace-enter">
        <div className="text-center mb-6 space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] mx-auto">
            <N7BrandMark size="sm" variant="gold" />
          </div>
          <h1 className="font-display text-[22px] sm:text-[24px] font-bold text-[#0F172A] tracking-[-0.02em]">
            {mode === 'signin' && 'Sign in to Student Portal'}
            {mode === 'signup' && 'Create your student account'}
            {mode === 'forgot' && 'Reset your password'}
            {mode === 'reset' && 'Choose a new password'}
          </h1>
          <p className="text-[13.5px] text-slate-500 leading-relaxed">
            {mode === 'signin' &&
              'Access your enrolled classes, homework, projects, and feedback.'}
            {mode === 'signup' &&
              'Use the email from your intake application for instant unlock.'}
            {mode === 'forgot' &&
              'Enter your email and we’ll send you a secure reset link.'}
            {mode === 'reset' && 'Enter a strong password with at least 8 characters.'}
          </p>
        </div>

        <section className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_12px_32px_-12px_rgba(15,23,42,0.08)] space-y-5">
          {mode !== 'reset' && mode !== 'forgot' && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100/90 border border-slate-200/60"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => switchMode('signin')}
                className={`min-h-[38px] rounded-lg text-[13px] font-semibold transition-all ${
                  mode === 'signin'
                    ? 'bg-white text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`min-h-[38px] rounded-lg text-[13px] font-semibold transition-all ${
                  mode === 'signup'
                    ? 'bg-white text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Create account
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50/90 border border-red-200/80 flex items-start gap-2 text-[13px] text-red-700"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              aria-live="polite"
              className="p-3 rounded-xl bg-emerald-50/90 border border-emerald-200/80 flex items-start gap-2 text-[13px] text-emerald-800"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="portal-full-name"
                  className="block text-[13px] font-medium text-slate-700 mb-1.5"
                >
                  Full name
                </label>
                <input
                  id="portal-full-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Adebayo Ogunlesi"
                  className="portal-input w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200/90 text-[14px] text-[#0F172A] placeholder:text-slate-400"
                />
              </div>
            )}

            {mode !== 'reset' && (
              <div>
                <label
                  htmlFor="portal-email"
                  className="block text-[13px] font-medium text-slate-700 mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="portal-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="portal-input w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200/90 text-[14px] text-[#0F172A] placeholder:text-slate-400"
                />
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="portal-password"
                    className="block text-[13px] font-medium text-slate-700"
                  >
                    {mode === 'reset' ? 'New password' : 'Password'}
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[12px] font-medium text-slate-500 hover:text-[#1769AA] transition-colors"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="portal-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="portal-input w-full h-11 pl-3.5 pr-10 rounded-xl bg-white border border-slate-200/90 text-[14px] text-[#0F172A] placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1.5 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {(mode === 'signup' || mode === 'reset') && (
              <div>
                <label
                  htmlFor="portal-confirm-password"
                  className="block text-[13px] font-medium text-slate-700 mb-1.5"
                >
                  Confirm password
                </label>
                <input
                  id="portal-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="portal-input w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200/90 text-[14px] text-[#0F172A] placeholder:text-slate-400"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-press w-full h-11 mt-1 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#12345B] hover:bg-[#0D2847] text-white text-[14px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.12)] transition-colors disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>
                    {mode === 'signin' && 'Continue'}
                    {mode === 'signup' && 'Create account'}
                    {mode === 'forgot' && 'Send reset link'}
                    {mode === 'reset' && 'Update password'}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#E6AD3C]" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          {(mode === 'forgot' || mode === 'reset') && (
            <div className="pt-2 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="text-[13px] font-medium text-slate-500 hover:text-[#0F172A] py-1"
              >
                ← Back to sign in
              </button>
            </div>
          )}
        </section>

        <p className="mt-5 text-center text-[12px] text-slate-400 flex items-center justify-center gap-1.5">
          <Lock className="w-3 h-3" aria-hidden="true" />
          <span>Private workspace for vetted NIT7ER Academy students</span>
        </p>
      </main>

      <div aria-hidden="true" className="h-4" />
    </div>
  );
}
