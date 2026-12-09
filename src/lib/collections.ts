import { SITE, TAGS, type TagDefinition } from '../config/site';
import { formatYearRange, truncate } from './format';
import { decadeBlurb, getDecadesInUse, getTagsInUse, posters } from './posters';
import { slugify } from './slug';
import type { Poster } from '../types/poster';

export type CollectionKind = 'tag' | 'era';

export interface CollectionSummary {
  slug: string;
  kind: CollectionKind;
  title: string;
  eyebrow: string;
  description: string;
  intro: string;
  metaDescription: string;
  items: Poster[];
  yearRange: string;
  countryCount: number;
  providerCount: number;
  tag?: TagDefinition;
  era?: string;
}

let cachedCollections: CollectionSummary[] | null = null;

function statsSentence(items: Poster[]): string {
  const countries = new Set(items.map((item) => item.country)).size;
  const providers = new Set(items.map((item) => item.provider)).size;
  const years = formatYearRange(items.map((item) => item.year));
  return `This collection gathers ${items.length} works (${years}) across ${countries} ${
    countries === 1 ? 'country' : 'countries'
  } and ${providers} contributing ${providers === 1 ? 'institution' : 'institutions'}.`;
}

function makeCollection(input: {
  slug: string;
  kind: CollectionKind;
  title: string;
  eyebrow: string;
  description: string;
  items: Poster[];
  tag?: TagDefinition;
  era?: string;
}): CollectionSummary {
  const intro = `${input.description} ${statsSentence(input.items)}`;
  return {
    ...input,
    intro,
    metaDescription: truncate(intro, 158),
    yearRange: formatYearRange(input.items.map((item) => item.year)),
    countryCount: new Set(input.items.map((item) => item.country)).size,
    providerCount: new Set(input.items.map((item) => item.provider)).size,
  };
}

/** Tag and era collections with enough works to avoid thin pages. */
export function getCollections(): CollectionSummary[] {
  if (cachedCollections) return cachedCollections;

  const min = SITE.minItemsForCollection;
  const usedSlugs = new Set<string>();
  const collections: CollectionSummary[] = [];

  for (const tag of getTagsInUse()) {
    const items = posters.filter((item) => item.tags.includes(tag.name));
    if (items.length < min) continue;
    usedSlugs.add(tag.slug);
    collections.push(
      makeCollection({
        slug: tag.slug,
        kind: 'tag',
        title: tag.name,
        eyebrow: 'Category',
        description: tag.description,
        items,
        tag,
      }),
    );
  }

  for (const era of getDecadesInUse()) {
    const items = posters.filter((item) => item.decade === era);
    if (items.length < min) continue;
    const base = slugify(era);
    const slug = usedSlugs.has(base) ? `era-${base}` : base;
    usedSlugs.add(slug);
    collections.push(
      makeCollection({
        slug,
        kind: 'era',
        title: era,
        eyebrow: 'Era',
        description: decadeBlurb(era),
        items,
        era,
      }),
    );
  }

  cachedCollections = collections;
  return collections;
}

export function getCollectionBySlug(slug: string): CollectionSummary | undefined {
  return getCollections().find((collection) => collection.slug === slug);
}

export function getCollectionsByKind(kind: CollectionKind): CollectionSummary[] {
  return getCollections().filter((collection) => collection.kind === kind);
}

/** The generated collection for a tag name, if it has enough works to exist. */
export function getCollectionForTag(tagName: string): CollectionSummary | undefined {
  const tag = TAGS.find((entry) => entry.name === tagName);
  return tag ? getCollectionBySlug(tag.slug) : undefined;
}

/** The generated collection for an era label, if it has enough works to exist. */
export function getCollectionForEra(era: string): CollectionSummary | undefined {
  return getCollections().find((collection) => collection.kind === 'era' && collection.era === era);
}

/** Cross-links between collections that share the most works. */
export function getRelatedCollections(collection: CollectionSummary, limit = 4): CollectionSummary[] {
  const ids = new Set(collection.items.map((item) => item.id));
  return getCollections()
    .filter((candidate) => candidate.slug !== collection.slug)
    .map((candidate) => ({
      candidate,
      shared: candidate.items.filter((item) => ids.has(item.id)).length,
    }))
    .sort((a, b) => b.shared - a.shared || a.candidate.title.localeCompare(b.candidate.title))
    .slice(0, limit)
    .map(({ candidate }) => candidate);
}
