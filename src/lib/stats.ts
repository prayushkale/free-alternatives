import { z } from 'zod';
import { httpsUrlSchema, slugSchema } from './schema.ts';

const isoDateTimeSchema = z.iso.datetime();

export const latestReleaseSchema = z
  .object({
    tag: z.string().trim().min(1).max(200),
    publishedAt: isoDateTimeSchema,
  })
  .strict();

export const repositoryStatsSchema = z.discriminatedUnion('status', [
  z
    .object({
      status: z.literal('ok'),
      repo: httpsUrlSchema,
      stars: z.number().int().nonnegative(),
      license: z.string().trim().min(1).max(80).nullable(),
      pushedAt: isoDateTimeSchema.nullable(),
      archived: z.boolean(),
      latestRelease: latestReleaseSchema.nullable(),
    })
    .strict(),
  z
    .object({
      status: z.literal('error'),
      repo: httpsUrlSchema,
      reason: z.enum(['not-found', 'request-failed']),
    })
    .strict(),
  z
    .object({
      status: z.literal('skipped'),
      repo: httpsUrlSchema,
      reason: z.enum(['not-github', 'offline-fixture-missing']),
    })
    .strict(),
]);

export const statsSchema = z
  .object({
    schemaVersion: z.literal(1),
    fetchedAt: isoDateTimeSchema,
    repositories: z.record(slugSchema, repositoryStatsSchema),
  })
  .strict();

export type LatestRelease = z.infer<typeof latestReleaseSchema>;
export type RepositoryStats = z.infer<typeof repositoryStatsSchema>;
export type Stats = z.infer<typeof statsSchema>;
