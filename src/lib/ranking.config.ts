import type { PricingModel } from './schema';

export const RANKING_FACTORS = ['openness', 'activity', 'traction', 'coverage', 'cost'] as const;

export type RankingFactor = (typeof RANKING_FACTORS)[number];

export type RankingWeights = Record<RankingFactor, number>;

export type LicenseGroup = 'open' | 'source-available' | 'free-tier' | 'proprietary' | 'unknown';

export type RankingConfig = {
  weights: RankingWeights;
  missingFactorRatio: number;
  openness: {
    licenseShare: number;
    selfHostShare: number;
    licenseScores: Record<LicenseGroup, number>;
    licenseGroups: Record<Exclude<LicenseGroup, 'unknown'>, readonly string[]>;
  };
  activity: {
    fullCreditWithinDays: number;
    zeroCreditAfterDays: number;
    archivedRatio: number;
  };
  traction: {
    starCap: number;
    archivedMultiplier: number;
  };
  cost: {
    pricingModelScores: Record<PricingModel, number>;
  };
};

export const RANKING_CONFIG: RankingConfig = {
  weights: {
    openness: 25,
    activity: 25,
    traction: 20,
    coverage: 20,
    cost: 10,
  },
  missingFactorRatio: 0.5,
  openness: {
    licenseShare: 0.7,
    selfHostShare: 0.3,
    licenseScores: {
      open: 1,
      'source-available': 0.4,
      'free-tier': 0.2,
      proprietary: 0.1,
      unknown: 0.5,
    },
    licenseGroups: {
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
    },
  },
  activity: {
    fullCreditWithinDays: 90,
    zeroCreditAfterDays: 730,
    archivedRatio: 0.25,
  },
  traction: {
    starCap: 50_000,
    archivedMultiplier: 0.5,
  },
  cost: {
    pricingModelScores: {
      free: 1,
      'open-core': 0.85,
      'paid-support': 0.7,
      freemium: 0.5,
    },
  },
};
