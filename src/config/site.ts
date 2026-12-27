import taxonomyData from '../data/taxonomy.json';

export interface NavItem {
  label: string;
  href: string;
}

export interface TagDefinition {
  name: string;
  slug: string;
  description: string;
}

/**
 * Canonical URL comes from `site` in astro.config.mjs at build time.
 * Set the SITE_URL environment variable on Cloudflare Pages (or edit the
 * fallback in astro.config.mjs) and everything else follows.
 */
const siteUrl = (import.meta.env.SITE || 'https://vintageposters.online').replace(/\/$/, '');

/**
 * Single source of truth for the site's identity, navigation and interface copy.
 * To reuse this project for another cultural-data niche, change this file and
 * replace src/data/items.json. Nothing else in the UI needs to change.
 */
export const SITE = {
  name: 'Vintage Posters & Ads Archive',
  shortName: 'Vintage Posters',
  tagline: 'Printed ephemera from the golden age of the poster.',
  description:
    'A curated archive of vintage posters, advertisements and printed ephemera from open European cultural heritage collections. Browse by era, country, category and license.',
  url: siteUrl,
  locale: 'en_US',
  language: 'en',
  themeColor: '#a5411f',
  ogImage: '/samples/biscuits-champagne-lefevre-utile-1896.jpg',
  twitterHandle: '',
  pinterestVerification: '',
  itemsPerPage: 12,
  minItemsForCollection: 2,
  nav: [
    { label: 'Gallery', href: '/' },
    { label: 'Collections', href: '/collections/' },
<<<<<<< HEAD
    { label: 'Blog', href: '/blog/' },
=======
>>>>>>> 53965b2e3717387850c5253cba2cb0236da439ac
    { label: 'About', href: '/about/' },
  ] as NavItem[],
  /** Main editorial copy, kept here so the homepage can be re-themed in one file. */
  copy: {
    heroEyebrow: 'Open cultural heritage · Est. 2026',
    headerKicker: 'Posters & Advertisements',
    openHeritage: 'Open heritage',
    heroTitleBefore: 'The',
    heroTitleAccent: 'vintage',
    heroTitleAfter: 'poster archive.',
    heroPrimaryCta: 'Browse the archive',
    heroSecondaryCta: 'Curated collections',
    popularLabel: 'Popular',
    allCollections: 'All collections',
    galleryEyebrow: 'The archive',
    galleryTitle: 'Browse every poster',
    galleryIntro:
      'Search by title, institution or keyword. Combine category, era, country and license filters to narrow the archive.',
    collectionsEyebrow: 'Curated paths',
    collectionsTitle: 'Collections to wander',
<<<<<<< HEAD
    blogEyebrow: 'The journal',
    blogTitle: 'Four voices on the vintage poster',
    blogIntro:
      'A travel editor, a decorative-arts curator, a Swiss typographer and a printmaker each take one corner of poster history — with their own page design, pace and point of view.',
    blogAllLabel: 'Read the journal',
=======
>>>>>>> 53965b2e3717387850c5253cba2cb0236da439ac
    aboutEyebrow: 'About the archive',
    aboutTitle: 'A reusable template for cultural-data micron niches.',
    readMore: 'Read more about the project',
    statWorks: 'Works',
    statCountries: 'Countries',
    statYears: 'Years',
  },
  ui: {
    searchPlaceholder: 'Search title, institution or keyword…',
    searchLabel: 'Search the archive',
    filtersLabel: 'Refine the archive',
    filterTag: 'Category',
    filterDecade: 'Era',
    filterCountry: 'Country',
    filterLicense: 'License',
    allTags: 'All categories',
    allDecades: 'All eras',
    allCountries: 'All countries',
    allLicenses: 'All licenses',
    activeFilters: 'Active',
    clearFilters: 'Clear filters',
    works: 'works',
    of: 'of',
    loadMore: 'Load more posters',
    noResultsTitle: 'No posters match those filters',
    noResultsBody: 'Try a broader search or clear the filters to see the whole archive.',
    quickView: 'Quick view',
    save: 'Save',
    viewDetails: 'View full record',
    openSource: 'Open source record',
    relatedTitle: 'Related vintage posters',
    backToArchive: 'Back to the archive',
    close: 'Close',
    skipToContent: 'Skip to content',
  },
} as const;

/** Tag metadata lives in src/data/taxonomy.json so the extractor can share it. */
export const TAGS: TagDefinition[] = taxonomyData.tags.map(({ name, slug, description }) => ({
  name,
  slug,
  description,
}));

/** Curated intros for era collections. Unknown eras get an auto-generated intro. */
export const DECADE_BLURBS: Record<string, string> = {
  '19th Century':
    'The birth of the modern poster: lithography, illustrated magazines and the first star illustrators turned the street into a gallery.',
  '1900s':
    'A new century of mass print, when Art Nouveau reached its peak and advertising agencies began to think in campaigns.',
  '1910s':
    'War, speed and spectacle collide in posters made for recruitment, cinema, exhibitions and the first great age of aviation.',
  '1920s':
    'Art Deco geometry, jazz-age nightlife and bold commercial illustration made the 1920s one of the most collectible decades of poster design.',
  '1930s':
    'Streamlined forms and saturated color carried the poster through the Depression, with travel, film and consumer advertising leading the way.',
  '1940s':
    'Wartime information design and postwar optimism meet in a decade of practical, high-contrast graphic work.',
  '1950s':
    'Mid-century modernism, mass tourism and the rise of the advertising art director reshaped the printed image.',
  '1960s':
    'Psychedelic color and revivalist nostalgia coexisted as the poster became a countercultural medium.',
  '18th Century':
    'Early printed notices and engraved announcements, made before color lithography transformed the poster into an art form.',
  'Early Prints':
    'Rare printed ephemera from the earliest centuries of European print culture.',
  Undated:
    'Works whose date is not recorded in the source metadata, gathered here for further research.',
};

export const LICENSE_ORDER = [
  'CC0',
  'Public Domain',
  'CC BY',
  'CC BY-SA',
  'CC BY-NC',
  'Open License',
] as const;
