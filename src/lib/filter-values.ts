export const CATEGORIES = [
  'design',
  'media',
  'office',
  'productivity',
  'security',
  'storage',
  'analytics',
  'automation',
  'development',
  'engineering',
  'communication',
  'education',
] as const;

export const PLATFORMS = [
  'web',
  'macos',
  'windows',
  'linux',
  'ios',
  'android',
  'self-hosted',
] as const;

export const PRICING_MODELS = ['free', 'freemium', 'open-core', 'paid-support'] as const;

export type Category = (typeof CATEGORIES)[number];
export type Platform = (typeof PLATFORMS)[number];
export type PricingModel = (typeof PRICING_MODELS)[number];
