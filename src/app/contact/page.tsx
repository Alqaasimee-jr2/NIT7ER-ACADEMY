import React, { Suspense } from 'react';
import { getLiveCohortSnapshot } from '@/lib/cohortServer';
import { ContactDeskClient } from '@/components/contact/ContactDeskClient';

export default async function ContactPage() {
  const { registrationOpen } = await getLiveCohortSnapshot();

  return (
    <Suspense
      fallback={
        <div className="text-center py-20 font-mono text-xs text-[#64748B]">
          LOADING COMMUNICATIONS DESK...
        </div>
      }
    >
      <ContactDeskClient registrationOpen={registrationOpen} />
    </Suspense>
  );
}
