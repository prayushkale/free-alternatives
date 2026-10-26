import type { PricingModel } from './filter-values';
import { LICENSE_GROUP_LICENSES, type ClassifiedLicenseGroup } from './license-groups';

export const RANKING_FACTORS = ['openness', 'activity', 'traction', 'coverage', 'cost'] as const;

export type RankingFactor = (typeof RANKING_FACTORS)[number];

export type RankingWeights = Record<RankingFactor, number>;

export type RankingConfig = {
  weights: RankingWeights;
  openness: {
    licenseShare: number;
    selfHostShare: number;
    licenseScores: Record<ClassifiedLicenseGroup, number>;
    licenseGroups: Record<ClassifiedLicenseGroup, readonly string[]>;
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
  openness: {
    licenseShare: 0.7,
    selfHostShare: 0.3,
    licenseScores: {
      open: 1,
      'source-available': 0.4,
      'free-tier': 0.2,
      proprietary: 0.1,
    },
    licenseGroups: LICENSE_GROUP_LICENSES,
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
