import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Student Portal | NIT7ER Academy',
  description: 'Private cohort workspace for registered and vetted NIT7ER Academy students.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
