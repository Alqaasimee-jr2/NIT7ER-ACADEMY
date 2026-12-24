'use client';

import React, { useState } from 'react';
import { Building2, Check, Copy } from 'lucide-react';
import { TUITION_PAYMENT_DETAILS } from '@/data/academyData';

interface BankTransferCardProps {
  tuitionLabel?: string;
  programLabel?: string;
  referenceCode?: string;
  subtitle?: string;
}

export function BankTransferCard({
  tuitionLabel,
  programLabel,
  referenceCode,
  subtitle = 'Transfer your tuition directly to the official NIT7ER Academy GTBank account below, then share your receipt on WhatsApp for instant verification.',
}: BankTransferCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(TUITION_PAYMENT_DETAILS.accountNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback copy for older browsers
      const el = document.createElement('textarea');
      el.value = TUITION_PAYMENT_DETAILS.accountNumber;
      el.setAttribute('readonly', '');
      el.style.position = 'absolute';
      el.style.left = '-9999px';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="p-5 bg-white border border-slate-200/90 rounded-2xl text-left space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200/80 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 text-[#12345B]" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-display text-[15px] font-bold text-[#0F172A] tracking-[-0.01em]">
              Official Tuition Bank Transfer
            </h3>
            {programLabel && (
              <p className="text-xs text-slate-500">{programLabel}</p>
            )}
          </div>
        </div>

        {tuitionLabel && (
          <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-xs font-semibold text-amber-950 tabular-nums">
            {tuitionLabel}
          </span>
        )}
      </div>

      <p className="text-[13px] text-slate-600 leading-relaxed">{subtitle}</p>

      <dl className="divide-y divide-slate-200/80 rounded-xl bg-slate-50/75 border border-slate-200/80">
        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
          <div className="px-4 py-3">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Bank
            </dt>
            <dd className="text-[13px] font-semibold text-[#0F172A] mt-0.5">
              {TUITION_PAYMENT_DETAILS.bankName}
            </dd>
          </div>

          <div className="px-4 py-3">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Account Name
            </dt>
            <dd className="text-[13px] font-semibold text-[#0F172A] mt-0.5">
              {TUITION_PAYMENT_DETAILS.accountName}
            </dd>
          </div>
        </div>

        <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Account Number
            </dt>
            <dd className="font-mono text-xl font-bold tracking-[0.14em] text-[#0F172A] tabular-nums mt-0.5">
              {TUITION_PAYMENT_DETAILS.accountNumber}
            </dd>
          </div>

          <button
            type="button"
            onClick={handleCopyAccount}
            aria-label="Copy GTBank account number 0937272100"
            className={`btn-press min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-semibold transition-all border ${
              copied
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-white border-slate-200 text-[#0F172A] hover:border-slate-300 hover:bg-slate-50 shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </dl>

      <p className="sr-only" aria-live="polite">
        {copied ? 'GTBank account number 0937272100 copied to clipboard.' : ''}
      </p>

      {referenceCode && (
        <p className="text-xs text-slate-500">
          Include reference{' '}
          <strong className="font-mono font-semibold text-[#0F172A]">{referenceCode}</strong>{' '}
          in your transfer remark or WhatsApp message for faster verification.
        </p>
      )}
    </div>
  );
}
