'use client';

import React from 'react';
import { usePathname } from 'next/navigation';

interface SiteShellProps {
  navbar: React.ReactNode;
  marquee: React.ReactNode;
  footer: React.ReactNode;
  scrollToTop: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Separates the distraction-free Portal App Shell (/portal*) from the public
 * NIT7ER Academy marketing chrome (Navbar, MarqueeTicker, Footer).
 */
export function SiteShell({
  navbar,
  marquee,
  footer,
  scrollToTop,
  children,
}: SiteShellProps) {
  const pathname = usePathname();
  const isPortalRoute = pathname === '/portal' || pathname?.startsWith('/portal/');

  if (isPortalRoute) {
    return (
      <div className="min-h-screen w-full bg-[#F8FAFC] text-[#0F172A] flex flex-col">
        {children}
      </div>
    );
  }

  return (
    <>
      {navbar}
      {marquee}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-10 xl:px-12 py-8 sm:py-12 lg:py-16 space-y-14 sm:space-y-20">
        {children}
      </main>
      {footer}
      {scrollToTop}
    </>
  );
}
