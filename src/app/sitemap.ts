import type { MetadataRoute } from 'next';
import { getPublicFaculties, LAB_PROJECTS } from '@/data/academyData';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://nit7er-academy.vercel.app';
  const now = new Date();
  const currentDate = now.toISOString();
  const publicFaculties = getPublicFaculties(now);

  // Core Pages
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/programs`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    {
      url: `${baseUrl}/labs`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/apply`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/flow7`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/team`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.75,
    },
  ];

  // Dedicated routes for 4 faculties
  const facultyRoutes: MetadataRoute.Sitemap = publicFaculties.map((fac) => ({
    url: `${baseUrl}/programs/${fac.id}`,
    lastModified: currentDate,
    changeFrequency: 'weekly',
    priority: 0.9,
  }));

  // Dedicated routes for all currently public specialized programs
  const programRoutes: MetadataRoute.Sitemap = publicFaculties.flatMap((fac) =>
    fac.programs.map((prog) => ({
      url: `${baseUrl}/programs/${fac.id}/${prog.id}`,
      lastModified: currentDate,
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    }))
  );

  // Dedicated routes for all 6 studio lab case studies
  const labRoutes: MetadataRoute.Sitemap = LAB_PROJECTS.map((lab) => ({
    url: `${baseUrl}/labs/${lab.id}`,
    lastModified: currentDate,
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  return [...staticRoutes, ...facultyRoutes, ...programRoutes, ...labRoutes];
}
