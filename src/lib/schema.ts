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

const replacementSchema = z.object({
  name: z.string().trim().min(1).max(60),
  price: z.string().trim().min(1).max(40),
});

export const alternativeSchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use kebab-case, for example "davinci-resolve"'),
  name: z.string().trim().min(1).max(60),
  tagline: z.string().trim().min(20).max(140),
  url: z.url({ protocol: /^https$/ }),
  repo: z.url({ protocol: /^https$/ }).optional(),
  category: z.enum(CATEGORIES),
  license: z.string().trim().min(1).max(40),
  platforms: z.array(z.enum(PLATFORMS)).min(1),
  replaces: z.array(replacementSchema).min(1),
  featured: z.boolean().default(false),
});

export const catalogSchema = z
  .object({
    schemaVersion: z.literal(1),
    updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use an ISO date (YYYY-MM-DD)'),
    items: z.array(alternativeSchema).min(1),
  })
  .superRefine((catalog, context) => {
    const seen = new Map<string, number>();

    catalog.items.forEach((item, index) => {
      const keys = [
        ['slug', item.slug],
        ['name', item.name],
        ['url', item.url],
      ] as const;

      for (const [field, value] of keys) {
        const key = `${field}:${value.toLowerCase()}`;
        const previous = seen.get(key);

        if (previous !== undefined) {
          context.addIssue({
            code: 'custom',
            message: `Duplicate ${field} "${value}" (also used by item ${previous})`,
            path: ['items', index, field],
          });
        }

        seen.set(key, index);
      }
    });
  });

export type Alternative = z.infer<typeof alternativeSchema>;
export type Catalog = z.infer<typeof catalogSchema>;
