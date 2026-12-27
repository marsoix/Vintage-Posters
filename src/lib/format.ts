/** Small shared formatting helpers used by pages and components. */

export function formatYear(year: number | null | undefined): string {
  return year ? String(year) : 'Undated';
}

export function formatCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatYearRange(years: Array<number | null>): string {
  const known = years.filter((year): year is number => typeof year === 'number');
  if (known.length === 0) return 'Undated';
  const min = Math.min(...known);
  const max = Math.max(...known);
  return min === max ? String(min) : `${min}–${max}`;
}

export function posterPath(id: string): string {
  return `/poster/${id}/`;
}

export function collectionPath(slug: string): string {
  return `/collections/${slug}/`;
}

export function truncate(value: string, max = 160): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > 40 ? lastSpace : max).trimEnd()}…`;
}
