import type { Poster } from '../types/poster';
import type { CollectionSummary } from './collections';

/**
 * Amazon Associates (US) configuration.
 *
 * Searches are built from the archive's English taxonomy rather than the record
 * title: many titles are in Dutch, Estonian or French and would return zero
 * results on Amazon.com. Every link carries the associate tag and is rendered
 * with `target="_blank"` + `rel="sponsored nofollow noopener noreferrer"`.
 */
export const AMAZON_ASSOCIATE_TAG = 'lizardbros-20';

export const AMAZON_AFFILIATE_DISCLOSURE =
  'As an Amazon Associate I earn from qualifying purchases.';

const AMAZON_SEARCH_ENDPOINT = 'https://www.amazon.com/s';

/** Amazon-friendly English search themes for every archive category. */
const CATEGORY_SEARCH_TERMS: Record<string, string> = {
  Travel: 'travel',
  'Theater & Cinema': 'cinema',
  Advertising: 'advertising',
  Exhibition: 'exhibition',
  'Art Nouveau': 'art nouveau',
  'War & Propaganda': 'propaganda',
  'Food & Drink': 'food and drink',
  Fashion: 'fashion',
  Aviation: 'aviation',
  Automobile: 'automobile',
  Maritime: 'maritime',
  Music: 'music',
  Sports: 'sports',
  'Architecture & Interiors': 'architecture',
  'Print & Graphic Design': 'graphic design',
};

/** Generic fallback subjects that still describe the archive. */
const GENERIC_SUBJECT = 'graphic design';

function cleanSubject(value: string): string {
  return value
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Build a tagged Amazon.com search URL with the search term URL-encoded. */
export function amazonSearchUrl(term: string): string {
  const normalized = term.replace(/\s+/g, ' ').trim();
  const encoded = encodeURIComponent(normalized).replace(/%20/g, '+');
  return `${AMAZON_SEARCH_ENDPOINT}?k=${encoded}&tag=${AMAZON_ASSOCIATE_TAG}`;
}

/**
 * Short English subject for a poster: its most specific category, a clean era,
 * or the country. The poster title is deliberately ignored.
 */
export function posterSearchSubject(item: Poster): string {
  const specificTag = item.tags.find(
    (tag) => tag !== 'Print & Graphic Design' && CATEGORY_SEARCH_TERMS[tag],
  );
  if (specificTag) return CATEGORY_SEARCH_TERMS[specificTag];

  const mappedTag = item.tags.find((tag) => CATEGORY_SEARCH_TERMS[tag]);
  if (mappedTag) return CATEGORY_SEARCH_TERMS[mappedTag];

  const fallbackTag = item.tags.find((tag) => tag.trim().length > 0);
  if (fallbackTag) return cleanSubject(fallbackTag) || GENERIC_SUBJECT;

  if (item.decade && item.decade !== 'Undated') return cleanSubject(item.decade);
  if (item.country) return cleanSubject(item.country);

  return GENERIC_SUBJECT;
}

export interface AmazonEditionLink {
  number: string;
  title: string;
  subtitle: string;
  searchTerm: string;
  href: string;
}

/** The three contextual purchase cards shown on every poster record. */
export function posterEditionLinks(item: Poster): AmazonEditionLink[] {
  const subject = posterSearchSubject(item);
  const wallPrintTerm = `${subject} vintage poster wall art print`;
  const framesTerm = 'vintage poster frame 24x36 wall art';
  const booksTerm = `${subject} vintage posters graphic design book`;

  return [
    {
      number: '01',
      title: 'Archival Wall Print',
      subtitle: 'Retro poster & canvas reproductions',
      searchTerm: wallPrintTerm,
      href: amazonSearchUrl(wallPrintTerm),
    },
    {
      number: '02',
      title: 'Gallery Frames & Hangers',
      subtitle: 'Poster frames & wooden magnetic hangers',
      searchTerm: framesTerm,
      href: amazonSearchUrl(framesTerm),
    },
    {
      number: '03',
      title: 'Poster & Design Books',
      subtitle: 'Vintage advertising & graphic design history',
      searchTerm: booksTerm,
      href: amazonSearchUrl(booksTerm),
    },
  ];
}

/** Contextual subject for a collection page: its category or era. */
export function collectionSearchSubject(collection: CollectionSummary): string {
  if (collection.tag) {
    return CATEGORY_SEARCH_TERMS[collection.tag.name] ?? cleanSubject(collection.tag.name);
  }
  if (collection.era) return cleanSubject(collection.era);
  return cleanSubject(collection.title) || GENERIC_SUBJECT;
}

/** Tagged Amazon link used by the "Bring this collection to your wall" block. */
export function collectionAmazonLink(collection: CollectionSummary): {
  subject: string;
  searchTerm: string;
  href: string;
} {
  const subject = collectionSearchSubject(collection);
  const searchTerm = `${subject} vintage poster wall art print`;
  return { subject, searchTerm, href: amazonSearchUrl(searchTerm) };
}
