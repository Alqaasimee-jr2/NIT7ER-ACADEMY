import React, { Suspense } from 'react';
import { getPortalAuthContext } from '@/lib/portal/auth';
import { PortalSetupGuide } from '@/components/portal/PortalSetupGuide';
import { PortalAuthClient } from '@/components/portal/PortalAuthClient';

async function PortalLoginGate() {
  const ctx = await getPortalAuthContext();

  if (!ctx.configured) {
    return <PortalSetupGuide />;
  }

  return <PortalAuthClient />;
}

export default function PortalLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
          <div className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#12345B] animate-spin" />
        </div>
      }
    >
      <PortalLoginGate />
    </Suspense>
  );
}
