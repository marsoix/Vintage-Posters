import rawAssets from '../data/blog-assets.json';

export interface BlogAsset {
  key: string;
  file: string;
  width: number;
  height: number;
  title: string;
  artist: string;
  date: string;
  institution: string;
  medium: string;
  license: string;
  licenseUrl: string;
  source: string;
  sourceUrl: string;
  recordUrl?: string;
  credit: string;
  caption: string;
  alt: string;
}

export type BlogSlug =
  | 'golden-age-of-travel-posters'
  | 'art-deco-vs-art-nouveau-posters'
  | 'mid-century-modern-swiss-style-posters'
  | 'lithography-early-advertising-art';

export interface BlogAuthor {
  name: string;
  role: string;
  location: string;
  bio: string;
  initials: string;
}

export interface BlogTone {
  /** Card / accent colour on the journal index */
  accent: string;
  /** Deep contrast colour */
  deep: string;
  /** Tinted background for the index artwork panel */
  soft: string;
  /** Text colour that sits on `accent` */
  onAccent: string;
}

export interface BlogArticle {
  slug: BlogSlug;
  order: number;
  /** Short label used in navigation, cards and breadcrumbs */
  cardTitle: string;
  /** Full headline used in the article H1, metadata and structured data */
  fullTitle: string;
  /** One-sentence pitch used on cards and in meta descriptions */
  excerpt: string;
  /** Longer editorial deck shown under the headline */
  deck: string;
  topic: string;
  author: BlogAuthor;
  published: string;
  publishedLabel: string;
  readingMinutes: number;
  heroKey: string;
  keywords: string[];
  tone: BlogTone;
}

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));

const articleSeed: Omit<BlogArticle, 'publishedLabel'>[] = [
  {
    slug: 'golden-age-of-travel-posters',
    order: 1,
    cardTitle: 'The Golden Age of Travel Posters',
    fullTitle:
      'The Golden Age of Travel Posters (1920s–1950s): How Rail, Ocean Liners and Airlines Turned Tourism into Geometric Art',
    excerpt:
      'Between the 1920s and the 1950s, a ticket to elsewhere became a rectangle of flat colour and fast diagonals. A route map through the posters that taught the world to travel with its eyes.',
    deck: 'Steamship funnels, cutaway aeroplanes and desert railways: how a generation of commercial artists compressed the whole world into a few square feet of ink.',
    topic: 'Travel & Tourism',
    author: {
      name: 'Lena Voss',
      role: 'Travel editor & poster collector',
      location: 'Rotterdam',
      bio: 'Lena Voss spent nine years planning intercontinental routes for a Dutch airline before trading timetables for archives. She collects KLM and Red Star Line ephemera and writes about how travel was sold to the twentieth century.',
      initials: 'LV',
    },
    published: '2026-11-06',
    readingMinutes: 11,
    heroKey: 'red-star-line',
    keywords: [
      'travel posters',
      'golden age of travel',
      'Art Deco travel',
      'ocean liner posters',
      'airline posters',
      'railway posters',
      'vintage tourism advertising',
    ],
    tone: {
      accent: '#e4572e',
      deep: '#0e2238',
      soft: '#f3d9c8',
      onAccent: '#fff8ef',
    },
  },
  {
    slug: 'art-deco-vs-art-nouveau-posters',
    order: 2,
    cardTitle: 'Art Deco vs. Art Nouveau',
    fullTitle: 'Art Deco vs. Art Nouveau in Vintage Posters: A Quick Visual Guide',
    excerpt:
      'One line grows like a vine; the other snaps like a ruler. A field guide to telling the two great decorative styles apart — in sixty seconds or a long afternoon.',
    deck: 'Whiplash curves, peacock feathers and dreamy maidens on one side; streamlined liners, checkerboards and machine-age glamour on the other. Here is how to tell them apart at a glance.',
    topic: 'Style Guide',
    author: {
      name: 'Margot Delacroix',
      role: 'Decorative-arts curator & print dealer',
      location: 'Brussels',
      bio: 'Margot Delacroix has catalogued Belle Époque and interwar posters for museums and auction houses in Paris and Brussels. She writes the “Eye Test” column on telling stylistic twins apart.',
      initials: 'MD',
    },
    published: '2026-11-20',
    readingMinutes: 9,
    heroKey: 'toorop-delftsche-slaolie',
    keywords: [
      'Art Deco posters',
      'Art Nouveau posters',
      'Jugendstil',
      'vintage poster styles',
      'Alphonse Mucha',
      'Jan Toorop',
      'poster collecting guide',
    ],
    tone: {
      accent: '#8a9a6b',
      deep: '#15130f',
      soft: '#e4e7d4',
      onAccent: '#15130f',
    },
  },
  {
    slug: 'mid-century-modern-swiss-style-posters',
    order: 3,
    cardTitle: 'Mid-Century Modern & Swiss Style',
    fullTitle:
      'Mid-Century Modern & Swiss Style Posters: From Classic Illustration to Clean Typography and Minimal Design',
    excerpt:
      'How a generation of designers traded painted romance for grids, grotesque type and radical restraint — and why the poster has never looked so confident since.',
    deck: 'From David Klein’s neon Manhattan to Josef Müller-Brockmann’s orange bands: two postwar languages of the poster, and what happens when illustration hands the microphone to typography.',
    topic: 'Graphic Design',
    author: {
      name: 'Jonas Keller',
      role: 'Graphic designer & typography teacher',
      location: 'Basel',
      bio: 'Jonas Keller teaches typography and grid theory in Basel, where the posters in this essay are part of his daily walk to work. He writes about systems, restraint and the occasional beautiful accident.',
      initials: 'JK',
    },
    published: '2026-12-04',
    readingMinutes: 13,
    heroKey: 'muller-brockmann-1957',
    keywords: [
      'Swiss Style posters',
      'International Typographic Style',
      'mid-century modern posters',
      'Josef Müller-Brockmann',
      'Armin Hofmann',
      'Emil Ruder',
      'typographic posters',
    ],
    tone: {
      accent: '#d92f24',
      deep: '#101010',
      soft: '#e6e4df',
      onAccent: '#ffffff',
    },
  },
  {
    slug: 'lithography-early-advertising-art',
    order: 4,
    cardTitle: 'How Lithography Shaped Early Advertising Art',
    fullTitle:
      'How Lithography Shaped Early Advertising Art: Flat Colours, Textures and the Birth of the Modern Poster',
    excerpt:
      'Before the poster could shout from a Paris hoarding, it had to be invented on a slab of limestone. A printmaker’s tour through grease, water, stone and the first great colour advertisements.',
    deck: 'Senefelder’s happy accident, Chéret’s fireworks and Toulouse-Lautrec’s crayon: the practical magic that turned the street into a gallery.',
    topic: 'Print & Process',
    author: {
      name: 'Priya Raman',
      role: 'Printmaker & print historian',
      location: 'London',
      bio: 'Priya Raman is a lithographer and print historian who splits her time between a communal studio in east London and the study room of a print collection. She is happiest when her hands are stained with ink.',
      initials: 'PR',
    },
    published: '2026-12-18',
    readingMinutes: 15,
    heroKey: 'lautrec-moulin-rouge',
    keywords: [
      'lithography history',
      'chromolithography',
      'early advertising art',
      'Toulouse-Lautrec posters',
      'Jules Chéret',
      'vintage poster printing',
      'birth of the modern poster',
    ],
    tone: {
      accent: '#c8326e',
      deep: '#1d1a17',
      soft: '#f2dbe4',
      onAccent: '#ffffff',
    },
  },
];

export const BLOG_ARTICLES: BlogArticle[] = articleSeed
  .map((article) => ({ ...article, publishedLabel: formatDate(article.published) }))
  .sort((a, b) => a.order - b.order);

export const BLOG_TITLE = 'The Journal';
export const BLOG_DESCRIPTION =
  'Essays on vintage posters, advertising art and print culture — four working writers, four distinct voices, illustrated with openly licensed images from Europeana, the Art Institute of Chicago and Wikimedia Commons.';

const assetTable = (rawAssets as unknown as { articles: Record<string, Record<string, BlogAsset>> })
  .articles;

export function blogPostPath(slug: BlogSlug): string {
  return `/blog/${slug}/`;
}

export function getArticle(slug: BlogSlug): BlogArticle {
  const article = BLOG_ARTICLES.find((entry) => entry.slug === slug);
  if (!article) throw new Error(`Unknown blog article: ${slug}`);
  return article;
}

export function getOtherArticles(slug: BlogSlug): BlogArticle[] {
  const current = getArticle(slug);
  return [1, 2, 3].map((offset) => {
    const index = BLOG_ARTICLES.findIndex((entry) => entry.slug === slug);
    return BLOG_ARTICLES[(index + offset) % BLOG_ARTICLES.length];
  }).filter((entry) => entry.slug !== current.slug);
}

/** All image records for an article, keyed by their manifest `key`. */
export function getArticleAssets(slug: BlogSlug): Record<string, BlogAsset> {
  const assets = assetTable[slug];
  if (!assets) throw new Error(`No blog assets recorded for ${slug}. Run "npm run fetch:blog".`);
  return assets;
}

/** A single verified image record; throws at build time if a key is missing. */
export function getBlogAsset(slug: BlogSlug, key: string): BlogAsset {
  const asset = getArticleAssets(slug)[key];
  if (!asset) throw new Error(`Missing blog asset "${key}" for ${slug}. Run "npm run fetch:blog -- --force".`);
  return asset;
}

export function getHeroAsset(article: BlogArticle): BlogAsset {
  return getBlogAsset(article.slug, article.heroKey);
}

/** Distinct data sources used by an article, in a stable order. */
export function getArticleSources(slug: BlogSlug): string[] {
  const assets = Object.values(getArticleAssets(slug));
  const order = ['Europeana', 'Art Institute of Chicago', 'Wikimedia Commons'];
  const used = new Set(assets.map((asset) => asset.source));
  return order.filter((source) => used.has(source));
}

/** All image records of an article as an array, in manifest (editorial) order. */
export function listArticleAssets(slug: BlogSlug): BlogAsset[] {
  return Object.values(getArticleAssets(slug));
}
