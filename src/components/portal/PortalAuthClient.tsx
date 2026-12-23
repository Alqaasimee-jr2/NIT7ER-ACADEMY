'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Lock,
  Mail,
  User,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { N7BrandMark } from '@/components/N7BrandMark';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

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
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (error) throw error;

        const safeNext =
          nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/portal';
        router.push(safeNext);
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
          'Account created! Check your email inbox for the confirmation link, then sign in. If your email was pre-whitelisted by the Director, your cohort tracks unlock automatically.'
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
          'Password reset link dispatched. Check your email inbox to set a new password.'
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

        setSuccessMsg('Password updated cleanly. Redirecting to your Student Portal...');
        router.push('/portal');
        router.refresh();
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Authentication error. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-8">
      <Breadcrumbs items={[{ label: 'Student Portal Sign-In' }]} />

      <div className="text-center space-y-3">
        <N7BrandMark size="xl" variant="gold" className="mx-auto" />
        <div className="inline-flex items-center gap-2 px-3.5 py-1 bg-[#EEF7FC] border border-[#D9E6F0] rounded-full text-xs font-mono">
          <span className="w-2 h-2 rounded-full bg-[#1769AA] pulse-ring" />
          <span className="font-bold text-[#12345B]">
            {'NIT7ER LMS // STUDENT & DIRECTOR PORTAL'}
          </span>
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#12345B] tracking-tight">
          {mode === 'signin' && 'Sign In to Your Cohort Portal'}
          {mode === 'signup' && 'Create Student Portal Account'}
          {mode === 'forgot' && 'Reset Portal Password'}
          {mode === 'reset' && 'Set a New Password'}
        </h1>
        <p className="text-sm text-[#475569] max-w-md mx-auto">
          Access online class links, homework briefs, projects, 4 MB file submissions, and Director feedback for your enrolled NIT7ER Academy track.
        </p>
      </div>

      <section className="technical-border curve-asymmetric p-6 sm:p-8 bg-white border border-[#D9E6F0] shadow-sm space-y-6">
        {mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#EEF7FC] border border-[#D9E6F0]">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`py-2.5 px-3 rounded-xl font-mono text-xs font-bold transition-all ${
                mode === 'signin'
                  ? 'bg-[#12345B] text-white shadow-xs'
                  : 'text-[#4A607A] hover:text-[#12345B]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`py-2.5 px-3 rounded-xl font-mono text-xs font-bold transition-all ${
                mode === 'signup'
                  ? 'bg-[#12345B] text-white shadow-xs'
                  : 'text-[#4A607A] hover:text-[#12345B]'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs sm:text-sm font-mono text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-xs sm:text-sm text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 font-mono">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-bold text-[#12345B] mb-1">
                FULL LEGAL NAME *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#1769AA] absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Adebayo Ogunlesi"
                  className="w-full pl-10 pr-4 py-2.5 bg-[#FAFCFE] border border-[#D9E6F0] rounded-xl text-xs sm:text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                />
              </div>
            </div>
          )}

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-bold text-[#12345B] mb-1">
                EMAIL ADDRESS *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#1769AA] absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full pl-10 pr-4 py-2.5 bg-[#FAFCFE] border border-[#D9E6F0] rounded-xl text-xs sm:text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                />
              </div>
              {mode === 'signup' && (
                <p className="text-[11px] font-sans text-[#64748B] mt-1">
                  Use the exact email you submitted on your intake application for instant pre-whitelist verification.
                </p>
              )}
            </div>
          )}

          {mode !== 'forgot' && (
            <div>
              <label className="block text-xs font-bold text-[#12345B] mb-1">
                {mode === 'reset' ? 'NEW PASSWORD *' : 'PASSWORD *'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#1769AA] absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full pl-10 pr-4 py-2.5 bg-[#FAFCFE] border border-[#D9E6F0] rounded-xl text-xs sm:text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                />
              </div>
            </div>
          )}

          {(mode === 'signup' || mode === 'reset') && (
            <div>
              <label className="block text-xs font-bold text-[#12345B] mb-1">
                CONFIRM PASSWORD *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#1769AA] absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full pl-10 pr-4 py-2.5 bg-[#FAFCFE] border border-[#D9E6F0] rounded-xl text-xs sm:text-sm text-[#1F2937] focus:outline-none focus:border-[#1769AA]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-press w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[#12345B] hover:bg-[#1769AA] text-white text-xs sm:text-sm font-bold rounded-full shadow-sm transition-colors disabled:opacity-60"
          >
            <span>
              {loading
                ? 'VERIFYING...'
                : mode === 'signin'
                  ? 'SIGN IN TO PORTAL'
                  : mode === 'signup'
                    ? 'CREATE PORTAL ACCOUNT'
                    : mode === 'forgot'
                      ? 'SEND PASSWORD RESET LINK'
                      : 'UPDATE PASSWORD'}
            </span>
            <ArrowRight className="w-4 h-4 text-[#E6AD3C]" />
          </button>
        </form>

        <div className="pt-3 border-t border-[#D9E6F0] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          {mode === 'signin' ? (
            <button
              type="button"
              onClick={() => switchMode('forgot')}
              className="text-[#1769AA] hover:text-[#12345B] font-semibold"
            >
              Forgot password?
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="text-[#1769AA] hover:text-[#12345B] font-semibold"
            >
              ← Back to Sign In
            </button>
          )}
          <Link href="/apply" className="text-[#4A607A] hover:text-[#12345B]">
            Not enrolled yet? Apply →
          </Link>
        </div>

        <div className="p-3.5 rounded-xl bg-[#EEF7FC]/70 border border-[#D9E6F0] flex items-start gap-2 text-xs text-[#4A607A]">
          <ShieldCheck className="w-4 h-4 text-[#1769AA] shrink-0 mt-0.5" />
          <span>
            Portal access is restricted to registered, vetted students. New sign-ups not yet pre-whitelisted wait in verification until approved by a Studio Director.
          </span>
        </div>
      </section>
    </div>
  );
}
