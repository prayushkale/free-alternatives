export const MAX_SUGGESTIONS = 8;

export type SearchItem = {
  slug: string;
  name: string;
  description: string;
  category: string;
  license: string;
  platforms: readonly string[];
  replacedTools: readonly { name: string }[];
};

export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function scoreItem(item: SearchItem, tokens: string[], query: string): number {
  const name = normalize(item.name);
  const description = normalize(item.description);
  const category = normalize(item.category);
  const replaced = item.replacedTools.map((tool) => normalize(tool.name));
  const other = [
    description,
    category,
    normalize(item.license),
    normalize(item.platforms.join(' ')),
    ...replaced,
  ].join(' ');

  if (!tokens.every((token) => `${name} ${other}`.includes(token))) {
    return 0;
  }

  if (name === query) return 100;
  if (name.startsWith(query)) return 90;
  if (name.split(/\s+/).some((word) => word.startsWith(query))) return 80;
  if (name.includes(query)) return 70;
  if (replaced.includes(query)) return 60;
  if (replaced.some((replacement) => replacement.includes(query))) return 50;
  if (category === query) return 40;
  if (description.includes(query)) return 30;
  if (other.includes(query)) return 20;

  return 10;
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
    .sort(
      (a, b) =>
        b.score - a.score || a.item.name.localeCompare(b.item.name, 'en', { sensitivity: 'base' }),
    )
    .slice(0, limit)
    .map(({ item }) => item);
}
