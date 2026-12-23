import { cacheLife } from 'next/cache';
import { getCohortSnapshot, type CohortSnapshot } from '@/data/academyData';

export async function getLiveCohortSnapshot(): Promise<CohortSnapshot> {
  'use cache';
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  return getCohortSnapshot(new Date());
}
