/** Share helpers used by Astro pages and the React gallery. */

export function absoluteMediaUrl(siteUrl: string, mediaUrl: string): string {
  if (/^https?:\/\//i.test(mediaUrl)) return mediaUrl;
  return `${siteUrl.replace(/\/$/, '')}${mediaUrl.startsWith('/') ? '' : '/'}${mediaUrl}`;
}

export function posterPageUrl(siteUrl: string, id: string): string {
  return `${siteUrl.replace(/\/$/, '')}/poster/${id}/`;
}

export function pinterestPinUrl(input: {
  pageUrl: string;
  mediaUrl: string;
  description: string;
}): string {
  const params = new URLSearchParams({
    url: input.pageUrl,
    media: input.mediaUrl,
    description: input.description,
  });
  return `https://www.pinterest.com/pin/create/button/?${params.toString()}`;
}
