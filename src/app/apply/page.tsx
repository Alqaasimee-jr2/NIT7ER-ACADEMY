import React, { Suspense } from 'react';
import { FACULTIES } from '@/data/academyData';
import { getLiveCohortSnapshot } from '@/lib/cohortServer';
import { ApplicationPortalClient } from '@/components/apply/ApplicationPortalClient';

export default async function ApplyPage() {
  const snapshot = await getLiveCohortSnapshot();
  const publicIds = new Set(
    snapshot.publicFaculties.flatMap((f) => f.programs.map((p) => p.id))
  );
  const closedTrialIds = FACULTIES.flatMap((f) =>
    f.programs.filter((p) => p.trialOnly && !publicIds.has(p.id)).map((p) => p.id)
  );

  return (
    <Suspense
      fallback={
        <div className="text-center py-20 font-mono text-xs text-[#64748B]">
          LOADING PORTAL...
        </div>
      }
    >
      <ApplicationPortalClient
        faculties={snapshot.publicFaculties}
        registrationOpen={snapshot.registrationOpen}
        closedTrialIds={closedTrialIds}
      />
    </Suspense>
  );
}
