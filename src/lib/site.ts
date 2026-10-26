export const SITE_URL = 'https://freealternatives.prayush.dev';

export const SITE_NAME = 'Free Alternatives';

export const SITE_DESCRIPTION =
  'A cross-referenced index of free and open-source software that replaces paid tools. No trials, no seats, no card.';

export function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString();
}
