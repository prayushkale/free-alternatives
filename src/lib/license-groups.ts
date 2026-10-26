export const LICENSE_GROUPS = [
  'open',
  'source-available',
  'free-tier',
  'proprietary',
  'unknown',
] as const;

export type LicenseGroup = (typeof LICENSE_GROUPS)[number];

export const CLASSIFIED_LICENSE_GROUPS = [
  'open',
  'source-available',
  'free-tier',
  'proprietary',
] as const;

export type ClassifiedLicenseGroup = (typeof CLASSIFIED_LICENSE_GROUPS)[number];

export const LICENSE_GROUP_LICENSES: Record<ClassifiedLicenseGroup, readonly string[]> = {
  open: [
    '0bsd',
    'agpl-3.0',
    'apache-2.0',
    'artistic-2.0',
    'bsd-2-clause',
    'bsd-3-clause',
    'cc0-1.0',
    'epl-2.0',
    'eupl-1.2',
    'gpl-2.0',
    'gpl-3.0',
    'isc',
    'lgpl-2.0',
    'lgpl-2.1',
    'lgpl-3.0',
    'mit',
    'mpl-2.0',
    'unlicense',
    'wtfpl',
    'zlib',
  ],
  'source-available': [
    'business source license',
    'commons clause',
    'elastic license',
    'fair use',
    'sspl-1.0',
    'sustainable use',
  ],
  'free-tier': ['free tier'],
  proprietary: ['proprietary'],
};

export function licenseGroupFor(
  license: string,
  groups: Record<ClassifiedLicenseGroup, readonly string[]> = LICENSE_GROUP_LICENSES,
): LicenseGroup {
  const normalized = normalizeLicense(license);

  for (const group of CLASSIFIED_LICENSE_GROUPS) {
    if (groups[group].includes(normalized)) {
      return group;
    }
  }

  return 'unknown';
}

function normalizeLicense(license: string): string {
  return license
    .trim()
    .toLowerCase()
    .replace(/\+$/, '')
    .replace(/-(?:only|or-later)$/, '')
    .replace(/\s+/g, ' ');
}
