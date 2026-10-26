const dateFormatter = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const scoreFormatter = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });

export function formatDate(isoDate: string): string {
  const value = isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate;

  return dateFormatter.format(new Date(value));
}

export function formatScore(score: number): string {
  return scoreFormatter.format(score);
}
