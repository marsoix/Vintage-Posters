import { SITE } from '../config/site';
import type { Poster } from '../types/poster';
<<<<<<< HEAD
import type { BlogArticle } from './blog';
import { BLOG_DESCRIPTION, BLOG_TITLE } from './blog';
=======
>>>>>>> 53965b2e3717387850c5253cba2cb0236da439ac
import type { CollectionSummary } from './collections';
import { collectionPath, posterPath, truncate } from './format';

export function absoluteUrl(pathOrUrl: string): string {
  try {
    return new URL(pathOrUrl, SITE.url).toString();
  } catch {
    return pathOrUrl;
  }
}

export function pageTitle(title?: string): string {
  if (!title || title === SITE.name) return SITE.name;
  return `${title} · ${SITE.name}`;
}

export function posterMetaDescription(item: Poster): string {
  if (item.description) return truncate(item.description, 158);
  const year = item.year ? ` (${item.year})` : '';
  return truncate(
    `${item.title}${year}, a vintage poster from ${item.country}. Browse the full record, license and related works.`,
    158,
  );
}

/** Escape `<` so metadata containing `</script>` cannot break an inline JSON-LD block. */
export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE.name,
    alternateName: SITE.shortName,
    url: SITE.url,
    description: SITE.description,
    inLanguage: 'en',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE.url}/?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function posterJsonLd(item: Poster, canonical: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'VisualArtwork',
    '@id': `${canonical}#artwork`,
    name: item.title,
    description: item.description || undefined,
    url: canonical,
    image: absoluteUrl(item.fullImage),
    thumbnailUrl: absoluteUrl(item.thumbnail),
    dateCreated: item.year ? String(item.year) : undefined,
    temporalCoverage: item.decade,
    artform: 'Poster',
    genre: item.tags,
    keywords: item.tags.join(', '),
    identifier: item.id,
    contributor: {
      '@type': 'Organization',
      name: item.provider,
    },
    license: item.rights.url,
    copyrightNotice: item.rights.label,
    sameAs: item.sourceUrl,
    isPartOf: {
      '@type': 'WebSite',
      name: SITE.name,
      url: SITE.url,
    },
  };
}

export function collectionJsonLd(collection: CollectionSummary, canonical: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${canonical}#collection`,
    name: `${collection.title} Vintage Posters`,
    description: collection.metaDescription,
    url: canonical,
    isPartOf: {
      '@type': 'WebSite',
      name: SITE.name,
      url: SITE.url,
    },
    about: collection.tag
      ? { '@type': 'Thing', name: collection.tag.name, description: collection.tag.description }
      : { '@type': 'Thing', name: collection.era, description: collection.description },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: collection.items.length,
      itemListElement: collection.items.slice(0, 24).map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: absoluteUrl(posterPath(item.id)),
        name: item.title,
        image: absoluteUrl(item.thumbnail),
      })),
    },
  };
}

export function breadcrumbJsonLd(crumbs: Array<{ name: string; href: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.href),
    })),
  };
}

export function collectionsIndexJsonLd(canonical: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${canonical}#collections`,
    name: 'Curated Collections',
    description: 'Browse the Vintage Posters & Ads Archive by category and era.',
    url: canonical,
    isPartOf: { '@type': 'WebSite', name: SITE.name, url: SITE.url },
  };
}

export function aboutJsonLd(canonical: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    '@id': `${canonical}#about`,
    name: `About · ${SITE.name}`,
    description: SITE.description,
    url: canonical,
    isPartOf: { '@type': 'WebSite', name: SITE.name, url: SITE.url },
  };
}

export function tagCollectionHref(slug: string): string {
  return collectionPath(slug);
}
<<<<<<< HEAD

/* -------------------------------------------------------------------------- */
/* Journal (blog) structured data                                              */
/* -------------------------------------------------------------------------- */

const PUBLISHER = {
  '@type': 'Organization',
  name: SITE.name,
  url: SITE.url,
  logo: {
    '@type': 'ImageObject',
    url: absoluteUrl('/favicon.svg'),
  },
};

export function blogIndexJsonLd(
  canonical: string,
  posts: Array<{ article: BlogArticle; url: string; image: string }>,
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': `${canonical}#blog`,
    name: `${BLOG_TITLE} · ${SITE.name}`,
    description: BLOG_DESCRIPTION,
    url: canonical,
    inLanguage: 'en',
    publisher: PUBLISHER,
    blogPost: posts.map(({ article, url, image }) => ({
      '@type': 'BlogPosting',
      '@id': `${url}#article`,
      headline: article.fullTitle,
      description: article.excerpt,
      url,
      datePublished: article.published,
      dateModified: article.published,
      inLanguage: 'en',
      image: absoluteUrl(image),
      author: {
        '@type': 'Person',
        name: article.author.name,
        jobTitle: article.author.role,
      },
    })),
  };
}

export function articleJsonLd(
  article: BlogArticle,
  canonical: string,
  options: { images: string[]; wordCount?: number; section?: string },
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    '@id': `${canonical}#article`,
    headline: article.fullTitle,
    description: article.excerpt,
    url: canonical,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonical,
    },
    image: options.images.map((image) => absoluteUrl(image)),
    datePublished: article.published,
    dateModified: article.published,
    inLanguage: 'en',
    articleSection: options.section ?? article.topic,
    keywords: article.keywords.join(', '),
    wordCount: options.wordCount,
    author: {
      '@type': 'Person',
      name: article.author.name,
      jobTitle: article.author.role,
      description: article.author.bio,
    },
    publisher: PUBLISHER,
    isPartOf: {
      '@type': 'Blog',
      '@id': `${absoluteUrl('/blog/')}#blog`,
      name: `${BLOG_TITLE} · ${SITE.name}`,
      url: absoluteUrl('/blog/'),
    },
    about: article.keywords.slice(0, 4).map((keyword) => ({ '@type': 'Thing', name: keyword })),
    isAccessibleForFree: true,
    potentialAction: {
      '@type': 'ReadAction',
      target: [canonical],
    },
  };
}
=======
>>>>>>> 53965b2e3717387850c5253cba2cb0236da439ac
