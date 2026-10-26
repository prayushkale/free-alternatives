import { z } from 'zod';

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

export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use kebab-case, for example "davinci-resolve"');

export const capabilityTagSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use kebab-case, for example "real-time-collaboration"');

function addDuplicateTagIssues(tags: readonly string[], context: z.RefinementCtx) {
  const seen = new Set<string>();

  tags.forEach((tag, index) => {
    if (seen.has(tag)) {
      context.addIssue({
        code: 'custom',
        message: `Duplicate capability "${tag}"`,
        path: [index],
      });
    }

    seen.add(tag);
  });
}

export const capabilitiesSchema = z
  .array(capabilityTagSchema)
  .min(2, 'Declare at least 2 capabilities')
  .max(8, 'Declare at most 8 capabilities')
  .superRefine(addDuplicateTagIssues);

export const coversSchema = z
  .array(capabilityTagSchema)
  .min(1, 'Declare at least 1 capability, or omit the field')
  .superRefine(addDuplicateTagIssues);

export const httpsUrlSchema = z.url({ protocol: /^https$/ });

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use an ISO date (YYYY-MM-DD)');

const listPriceSchema = z
  .string()
  .trim()
  .regex(
    /^(?:from )?\$\d{1,3}(?:,\d{3})*(?:\.\d{2})?(?:\/(?:mo|user\/mo|seat\/mo))?$/,
    'Use a USD list price such as "$16/mo" or "from $249.95"',
  );

export const pricingSchema = z
  .object({
    amount: listPriceSchema,
    currency: z.literal('USD'),
  })
  .strict();

export const paidToolSchema = z
  .object({
    slug: slugSchema,
    name: z.string().trim().min(1).max(80),
    aliases: z.array(z.string().trim().min(1).max(80)).default([]),
    category: z.enum(CATEGORIES),
    vendor: z.string().trim().min(1).max(80),
    pricing: pricingSchema,
    description: z.string().trim().min(20).max(200),
    capabilities: capabilitiesSchema.optional(),
  })
  .strict();

export const alternativeSchema = z
  .object({
    slug: slugSchema,
    name: z.string().trim().min(1).max(60),
    website: httpsUrlSchema,
    repo: httpsUrlSchema.optional(),
    license: z.string().trim().min(1).max(40),
    platforms: z.array(z.enum(PLATFORMS)).min(1),
    selfHostable: z.boolean(),
    pricingModel: z.enum(PRICING_MODELS),
    language: z.string().trim().min(1).max(40),
    description: z.string().trim().min(20).max(280),
    sourceUrl: httpsUrlSchema,
    verifiedAt: isoDateSchema,
    replaces: z.array(slugSchema).min(1),
    covers: coversSchema.optional(),
    featured: z.boolean().default(false),
  })
  .strict();

type UniqueField = {
  label: string;
  value: string;
  path: (string | number)[];
};

function addDuplicateIssues(fields: readonly UniqueField[], context: z.RefinementCtx) {
  const seen = new Map<string, UniqueField>();

  fields.forEach((field) => {
    const key = `${field.label}:${field.value.toLowerCase()}`;
    const previous = seen.get(key);

    if (previous) {
      context.addIssue({
        code: 'custom',
        message: `Duplicate ${field.label} "${field.value}" (also used by ${previous.path.join(
          '.',
        )})`,
        path: field.path,
      });
    }

    seen.set(key, field);
  });
}

export const catalogSchema = z
  .object({
    schemaVersion: z.literal(3),
    updatedAt: isoDateSchema,
    paidTools: z.array(paidToolSchema).min(1),
    alternatives: z.array(alternativeSchema).min(1),
  })
  .strict()
  .superRefine((catalog, context) => {
    const paidToolsBySlug = new Map(catalog.paidTools.map((tool) => [tool.slug, tool]));
    const referencedSlugs = new Set<string>();

    const uniqueFields: UniqueField[] = [
      ...catalog.paidTools.flatMap((tool, index) => [
        { label: 'paid tool slug', value: tool.slug, path: ['paidTools', index, 'slug'] },
        { label: 'paid tool name', value: tool.name, path: ['paidTools', index, 'name'] },
      ]),
      ...catalog.alternatives.flatMap((alternative, index) => [
        {
          label: 'alternative slug',
          value: alternative.slug,
          path: ['alternatives', index, 'slug'],
        },
        {
          label: 'alternative name',
          value: alternative.name,
          path: ['alternatives', index, 'name'],
        },
        {
          label: 'alternative website',
          value: alternative.website,
          path: ['alternatives', index, 'website'],
        },
      ]),
    ];

    addDuplicateIssues(uniqueFields, context);

    catalog.alternatives.forEach((alternative, alternativeIndex) => {
      const replacementSlugs = new Set<string>();
      const categories = new Set<string>();
      const declaredCapabilities = new Set<string>();

      alternative.replaces.forEach((slug, replacementIndex) => {
        const paidTool = paidToolsBySlug.get(slug);

        if (!paidTool) {
          context.addIssue({
            code: 'custom',
            message: `Unknown paid tool "${slug}"`,
            path: ['alternatives', alternativeIndex, 'replaces', replacementIndex],
          });
          return;
        }

        if (replacementSlugs.has(slug)) {
          context.addIssue({
            code: 'custom',
            message: `Duplicate replacement "${slug}"`,
            path: ['alternatives', alternativeIndex, 'replaces', replacementIndex],
          });
        }

        replacementSlugs.add(slug);
        referencedSlugs.add(slug);
        categories.add(paidTool.category);

        for (const capability of paidTool.capabilities ?? []) {
          declaredCapabilities.add(capability);
        }
      });

      if (categories.size > 1) {
        context.addIssue({
          code: 'custom',
          message: `Replacements for "${alternative.slug}" span multiple categories`,
          path: ['alternatives', alternativeIndex, 'replaces'],
        });
      }

      alternative.covers?.forEach((capability, capabilityIndex) => {
        if (!declaredCapabilities.has(capability)) {
          context.addIssue({
            code: 'custom',
            message: `Capability "${capability}" is not declared by any paid tool this alternative replaces`,
            path: ['alternatives', alternativeIndex, 'covers', capabilityIndex],
          });
        }
      });
    });

    catalog.paidTools.forEach((paidTool, index) => {
      if (!referencedSlugs.has(paidTool.slug)) {
        context.addIssue({
          code: 'custom',
          message: `Paid tool "${paidTool.slug}" is not replaced by any alternative`,
          path: ['paidTools', index, 'slug'],
        });
      }
    });
  });

export type Category = (typeof CATEGORIES)[number];
export type Platform = (typeof PLATFORMS)[number];
export type PricingModel = (typeof PRICING_MODELS)[number];
export type Pricing = z.infer<typeof pricingSchema>;
export type PaidTool = z.infer<typeof paidToolSchema>;
export type Alternative = z.infer<typeof alternativeSchema>;
export type Catalog = z.infer<typeof catalogSchema>;
