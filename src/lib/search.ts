import type { CatalogEntry } from './catalog';

export const MAX_SUGGESTIONS = 8;
export const MAX_NEAREST_SUGGESTIONS = 3;

export type SearchTool = {
  name: string;
  aliases?: readonly string[];
};

export type SearchItem = {
  slug: string;
  name: string;
  description: string;
  category: string;
  license: string;
  platforms: readonly string[];
  replacedTools: readonly SearchTool[];
};

export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildSearchIndex(entries: readonly CatalogEntry[]): SearchItem[] {
  return entries.map((entry) => ({
    slug: entry.slug,
    name: entry.name,
    description: entry.description,
    category: entry.category,
    license: entry.license,
    platforms: entry.platforms,
    replacedTools: entry.replacedTools.map((tool) => ({
      name: tool.name,
      aliases: tool.aliases,
    })),
  }));
}

type RatedField = {
  value: string;
  weight: number;
};

const FIELD_WEIGHTS = {
  name: 120,
  replaced: 90,
  replacedAlias: 88,
  category: 50,
  description: 30,
  metadata: 20,
} as const;

function fieldsFor(item: SearchItem): RatedField[] {
  const fields: RatedField[] = [{ value: normalize(item.name), weight: FIELD_WEIGHTS.name }];

  for (const tool of item.replacedTools) {
    fields.push({ value: normalize(tool.name), weight: FIELD_WEIGHTS.replaced });

    for (const alias of tool.aliases ?? []) {
      fields.push({ value: normalize(alias), weight: FIELD_WEIGHTS.replacedAlias });
    }
  }

  fields.push({ value: normalize(item.category), weight: FIELD_WEIGHTS.category });
  fields.push({ value: normalize(item.description), weight: FIELD_WEIGHTS.description });
  fields.push({
    value: normalize([item.license, ...item.platforms].join(' ')),
    weight: FIELD_WEIGHTS.metadata,
  });

  return fields;
}

function editDistanceWithin(left: string, right: string, maxDistance: number): number | null {
  if (Math.abs(left.length - right.length) > maxDistance) {
    return null;
  }

  if (left === right) {
    return 0;
  }

  if (maxDistance <= 0) {
    return null;
  }

  let beforePrevious: number[] = [];
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  let current = new Array<number>(right.length + 1).fill(0);

  for (let i = 1; i <= left.length; i += 1) {
    current[0] = i;

    for (let j = 1; j <= right.length; j += 1) {
      const substitution = (previous[j - 1] ?? 0) + (left[i - 1] === right[j - 1] ? 0 : 1);
      const insertion = (previous[j] ?? 0) + 1;
      const deletion = (current[j - 1] ?? 0) + 1;

      let distance = Math.min(substitution, insertion, deletion);

      if (i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1]) {
        distance = Math.min(distance, (beforePrevious[j - 2] ?? 0) + 1);
      }

      current[j] = distance;
    }

    beforePrevious = previous;
    previous = current;
    current = new Array<number>(right.length + 1).fill(0);
  }

  const distance = previous[right.length] ?? maxDistance + 1;

  return distance <= maxDistance ? distance : null;
}

function maxTyposFor(token: string, relaxed: boolean): number {
  if (token.length < 3) {
    return 0;
  }

  if (relaxed) {
    if (token.length >= 7) return 3;
    if (token.length >= 4) return 2;
    return 1;
  }

  return token.length >= 4 ? 2 : 1;
}

function matchQuality(field: string, token: string, maxTypos: number): number {
  if (!field || !token) {
    return 0;
  }

  const words = field.split(' ').filter(Boolean);
  const compact = words.join('');

  if (field === token || compact === token) return 1;
  if (words.includes(token)) return 0.95;
  if (field.startsWith(token) || compact.startsWith(token)) return 0.9;
  if (words.some((word) => word.startsWith(token))) return 0.86;
  if (field.includes(token) || compact.includes(token)) return 0.78;

  if (maxTypos === 0) {
    return 0;
  }

  let best = 0;
  const candidates = compact.length > 1 ? [...words, compact] : words;

  for (const word of candidates) {
    const distance = editDistanceWithin(token, word, maxTypos);

    if (distance === null) {
      continue;
    }

    const similarity = 1 - distance / Math.max(token.length, word.length);

    best = Math.max(best, 0.5 + 0.35 * similarity);
  }

  return best;
}

function bestTokenScore(fields: readonly RatedField[], token: string, relaxed: boolean): number {
  const maxTypos = maxTyposFor(token, relaxed);
  let best = 0;

  for (const field of fields) {
    const quality = matchQuality(field.value, token, maxTypos);

    if (quality > 0) {
      best = Math.max(best, field.weight * quality);
    }
  }

  return best;
}

function scoreItem(item: SearchItem, tokens: readonly string[], query: string): number {
  const fields = fieldsFor(item);
  let total = 0;

  for (const token of tokens) {
    const score = bestTokenScore(fields, token, false);

    if (score === 0) {
      return 0;
    }

    total += score;
  }

  const name = normalize(item.name);
  const compactName = name.replace(/ /g, '');
  const replaced = item.replacedTools.flatMap((tool) => [
    normalize(tool.name),
    ...(tool.aliases ?? []).map(normalize),
  ]);
  const compactReplaced = replaced.map((value) => value.replace(/ /g, ''));

  if (name === query || compactName === query) total += 200;
  else if (name.startsWith(query) || compactName.startsWith(query)) total += 120;
  else if (name.includes(query) || compactName.includes(query)) total += 60;

  if (replaced.includes(query) || compactReplaced.includes(query)) total += 100;

  return total;
}

function suggestionScore(item: SearchItem, tokens: readonly string[]): number {
  const fields = fieldsFor(item);
  let total = 0;
  let hasContentMatch = false;

  for (const token of tokens) {
    const score = bestTokenScore(fields, token, true);

    if (score === 0) {
      continue;
    }

    total += score;

    if (token.length >= 3) {
      hasContentMatch = true;
    }
  }

  return hasContentMatch ? total : 0;
}

function byRelevance<T extends SearchItem>(
  a: { item: T; score: number },
  b: { item: T; score: number },
) {
  return b.score - a.score || a.item.name.localeCompare(b.item.name, 'en', { sensitivity: 'base' });
}

export function searchAlternatives<T extends SearchItem>(
  query: string,
  items: readonly T[],
  limit = MAX_SUGGESTIONS,
): T[] {
  const normalizedQuery = normalize(query);

  if (!normalizedQuery) {
    return [];
  }

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);

  return items
    .map((item) => ({ item, score: scoreItem(item, tokens, normalizedQuery) }))
    .filter(({ score }) => score > 0)
    .sort(byRelevance)
    .slice(0, limit)
    .map(({ item }) => item);
}

export function suggestAlternatives<T extends SearchItem>(
  query: string,
  items: readonly T[],
  limit = MAX_NEAREST_SUGGESTIONS,
): T[] {
  const normalizedQuery = normalize(query);

  if (!normalizedQuery) {
    return [];
  }

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);

  return items
    .map((item) => ({ item, score: suggestionScore(item, tokens) }))
    .filter(({ score }) => score > 0)
    .sort(byRelevance)
    .slice(0, limit)
    .map(({ item }) => item);
}
