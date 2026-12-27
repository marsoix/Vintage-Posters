export interface PosterRights {
  /** Official license URL. */
  url: string;
  /** Human-readable label, e.g. "Public Domain", "CC0" or "CC BY 4.0". */
  label: string;
}

export interface Poster {
  /** Clean, URL-safe identifier used by /poster/[id]/. */
  id: string;
  title: string;
  description: string;
  year: number | null;
  /** Human-readable era bucket, e.g. "1920s", "19th Century" or "Undated". */
  decade: string;
  country: string;
  /** Contributing institution or museum (Europeana dataProvider). */
  provider: string;
  thumbnail: string;
  fullImage: string;
  sourceUrl: string;
  rights: PosterRights;
  tags: string[];
}

/** Interface copy consumed by the client-side gallery island. */
export interface GalleryUi {
  searchPlaceholder: string;
  searchLabel: string;
  filtersLabel: string;
  filterTag: string;
  filterDecade: string;
  filterCountry: string;
  filterLicense: string;
  allTags: string;
  allDecades: string;
  allCountries: string;
  allLicenses: string;
  activeFilters: string;
  clearFilters: string;
  works: string;
  of: string;
  loadMore: string;
  noResultsTitle: string;
  noResultsBody: string;
  quickView: string;
  save: string;
  viewDetails: string;
  openSource: string;
  close: string;
}
