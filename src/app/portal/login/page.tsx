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
        <div className="max-w-lg mx-auto py-20 text-center font-mono text-xs text-[#64748B]">
          LOADING STUDENT PORTAL...
        </div>
      }
    >
      <PortalLoginGate />
    </Suspense>
  );
}
