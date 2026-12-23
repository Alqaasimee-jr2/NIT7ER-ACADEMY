import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Database, KeyRound, ArrowRight } from 'lucide-react';
import { N7BrandMark } from '@/components/N7BrandMark';

export function PortalSetupGuide() {
  return (
    <div className="max-w-3xl mx-auto py-8 space-y-6">
      <section className="technical-border curve-asymmetric p-6 sm:p-10 bg-white border border-[#D9E6F0] shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <N7BrandMark size="md" variant="gold" />
          <div>
            <span className="label-mono text-[10px] text-[#1769AA] font-bold block">
              {'PORTAL ENVIRONMENT // SETUP CHECKLIST'}
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#12345B]">
              Connect Supabase to Activate NIT7ER Portal
            </h1>
          </div>
        </div>

        <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
          The Student &amp; Director LMS Portal is ready in this codebase, but the Supabase environment variables are not set on this deployment yet. Complete these quick steps to activate live student sign-in, vetting, class links, homework, and 4 MB project uploads:
        </p>

        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#FAFCFE] border border-[#D9E6F0] space-y-2">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#12345B]">
              <KeyRound className="w-4 h-4 text-[#1769AA]" />
              <span>1. Add Environment Variables (Vercel Project Settings &amp; .env.local)</span>
            </div>
            <pre className="p-3 rounded-xl bg-[#12345B] text-[#EEF7FC] font-mono text-xs overflow-x-auto leading-relaxed">
{`NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-or-anon-key>
PORTAL_ADMIN_EMAILS=qaasimkids6@gmail.com
NEXT_PUBLIC_SITE_URL=https://nit7er-academy.vercel.app`}
            </pre>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAFCFE] border border-[#D9E6F0] space-y-2">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#12345B]">
              <Database className="w-4 h-4 text-[#1769AA]" />
              <span>2. Run the LMS SQL Migration in Supabase SQL Editor</span>
            </div>
            <p className="text-xs sm:text-sm text-[#475569]">
              Execute <code className="px-1.5 py-0.5 rounded bg-[#EEF7FC] text-[#12345B] font-mono text-xs">supabase/migrations/20261223_portal_lms.sql</code> once inside your Supabase SQL Editor. It creates all 8 tables, Row Level Security policies, automatic pre-whitelist vetting, the 4 MB private upload bucket, and seeds <code className="px-1.5 py-0.5 rounded bg-[#EEF7FC] text-[#12345B] font-mono text-xs">qaasimkids6@gmail.com</code> as Director Admin.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#EEF7FC]/70 border border-[#D9E6F0] flex items-start gap-2.5 text-xs sm:text-sm text-[#475569]">
            <ShieldCheck className="w-4 h-4 text-[#1769AA] shrink-0 mt-0.5" />
            <span>
              In Supabase Auth → URL Configuration, add <code className="font-mono text-xs text-[#12345B]">https://nit7er-academy.vercel.app/auth/callback</code> to Redirect URLs, then redeploy.
            </span>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap gap-3">
          <Link
            href="/"
            className="btn-press inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#12345B] hover:bg-[#1769AA] text-white font-mono text-xs font-bold transition-colors"
          >
            <span>Return to Academy Home</span>
            <ArrowRight className="w-4 h-4 text-[#E6AD3C]" />
          </Link>
        </div>
      </section>
    </div>
  );
}
