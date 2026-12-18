/**
 * Central site metadata used for SEO, Open Graph / Twitter cards, the sitemap,
 * and the `llms.txt` AEO file.
 *
 * `url` is the canonical production origin — update it to the deployed
 * Verdant domain once one exists (localhost until then).
 * It is used to build absolute URLs for og:image / twitter:image and the sitemap.
 */
export const siteConfig = {
  name: 'Verdant',
  // Canonical production URL — update when the production domain is provisioned.
  url: 'http://localhost:3000',
  description:
    'Verdant cloud dashboard: read-only finance overview, transactions, analytics, and budgets synced from the mobile app.',
  // Path (relative to the site root) of the Open Graph / Twitter share image.
  ogImage: '/favicon.svg',
  keywords: ['Verdant', 'finance dashboard', 'budget tracker', 'TanStack Start', 'shadcn/ui'],
  links: {}
} as const;

export type SiteConfig = typeof siteConfig;
