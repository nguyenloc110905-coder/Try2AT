import type { MetadataRoute } from 'next';
import { PUBLIC_PAGES, SITE_URL } from '../lib';
import { ACADEMY_TOPICS } from '../lib/academy-content';

export default function sitemap(): MetadataRoute.Sitemap {
  const guides = ACADEMY_TOPICS.map((topic) => `/guides/${topic.slug}`);
  return [...PUBLIC_PAGES, ...guides].map((path) => ({ url: new URL(path, SITE_URL).href }));
}
