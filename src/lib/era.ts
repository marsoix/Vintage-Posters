/** Chronological sort that understands decades, centuries and fallback buckets. */
export function eraSortValue(era: string): number {
  const decade = era.match(/^(\d{4})s$/);
  if (decade) return Number(decade[1]);
  const century = era.match(/^(\d{1,2})(?:st|nd|rd|th) Century$/);
  if (century) return (Number(century[1]) - 1) * 100;
  if (era === 'Early Prints') return -1000;
  if (era === 'Undated') return 99999;
  return 5000;
}
