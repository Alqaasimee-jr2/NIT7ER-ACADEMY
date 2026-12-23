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
    <div className="p-5 sm:p-6 bg-white border border-[#D9E6F0] rounded-2xl text-left space-y-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-[#EEF7FC] border border-[#D9E6F0] flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-display text-base font-bold text-[#12345B]">
              Official Tuition Bank Transfer
            </h3>
            {programLabel && (
              <p className="text-xs text-[#475569]">{programLabel}</p>
            )}
          </div>
        </div>

        {tuitionLabel && (
          <span className="px-3 py-1 rounded-full bg-[#E6AD3C]/20 border border-[#E6AD3C]/60 text-sm font-bold text-[#12345B]">
            Tuition: {tuitionLabel}
          </span>
        )}
      </div>

      <p className="text-sm text-[#475569] leading-relaxed">{subtitle}</p>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#FAFCFE] border border-[#D9E6F0]">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
            Bank Name
          </dt>
          <dd className="text-sm font-bold text-[#12345B] mt-0.5">
            {TUITION_PAYMENT_DETAILS.bankName}
          </dd>
        </div>

        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
            Account Name
          </dt>
          <dd className="text-sm font-bold text-[#12345B] mt-0.5">
            {TUITION_PAYMENT_DETAILS.accountName}
          </dd>
        </div>

        <div className="sm:col-span-2 pt-2 border-t border-[#D9E6F0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              Account Number
            </dt>
            <dd className="font-mono text-xl sm:text-2xl font-extrabold tracking-widest text-[#12345B] mt-0.5">
              {TUITION_PAYMENT_DETAILS.accountNumber}
            </dd>
          </div>

          <button
            type="button"
            onClick={handleCopyAccount}
            aria-label="Copy GTBank account number 0937272100"
            className={`btn-press min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold transition-colors border ${
              copied
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-[#EEF7FC] border-[#1769AA]/30 text-[#12345B] hover:border-[#1769AA] hover:bg-white'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Account Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
                <span>Copy Account No.</span>
              </>
            )}
          </button>
        </div>
      </dl>

      <p className="sr-only" aria-live="polite">
        {copied ? 'GTBank account number 0937272100 copied to clipboard.' : ''}
      </p>

      {referenceCode && (
        <p className="text-xs text-[#475569]">
          Tip: Include your reference code{' '}
          <strong className="font-mono text-[#12345B]">{referenceCode}</strong>{' '}
          in your transfer remark or WhatsApp message so we verify your payment faster.
        </p>
      )}
    </div>
  );
}
