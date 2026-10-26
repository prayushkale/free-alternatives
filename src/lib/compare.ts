import type { PricingModel } from './filter-values';

export const COMPARE_LIMIT = 3;
export const COMPARE_MIN = 2;
export const COMPARE_PARAM = 'compare';
export const UNKNOWN_VALUE = 'Unknown';

export type CompareTool = {
  slug: string;
  name: string;
  website: string;
  license: string;
  platforms: readonly string[];
  selfHostable: boolean;
  pricingModel: PricingModel;
  language: string;
  lastVerified: string;
  score: number;
  scoreLabel: string;
  activity?: string;
  activityTime?: number;
  stars?: number;
  starsLabel?: string;
};

export type CompareCell = {
  slug: string;
  text: string;
  unknown: boolean;
  best: boolean;
};

export type CompareRow = {
  key: string;
  label: string;
  cells: CompareCell[];
};

type RowValue = {
  text: string;
  value?: number;
  unknown?: boolean;
};

type RowSpec = {
  key: string;
  label: string;
  highlight: boolean;
  read: (tool: CompareTool) => RowValue;
};

const ROWS: readonly RowSpec[] = [
  {
    key: 'score',
    label: 'Ranking score',
    highlight: true,
    read: (tool) => ({ text: `${tool.scoreLabel}/100`, value: tool.score }),
  },
  {
    key: 'licence',
    label: 'Licence',
    highlight: false,
    read: (tool) => ({ text: tool.license }),
  },
  {
    key: 'self-hostable',
    label: 'Self-hostable',
    highlight: true,
    read: (tool) => ({ text: tool.selfHostable ? 'Yes' : 'No', value: tool.selfHostable ? 1 : 0 }),
  },
  {
    key: 'platforms',
    label: 'Platforms',
    highlight: false,
    read: (tool) => ({ text: tool.platforms.join(', ') }),
  },
  {
    key: 'pricing',
    label: 'Pricing model',
    highlight: false,
    read: (tool) => ({ text: tool.pricingModel }),
  },
  {
    key: 'stars',
    label: 'GitHub stars',
    highlight: true,
    read: (tool) =>
      tool.stars === undefined || tool.starsLabel === undefined
        ? { text: UNKNOWN_VALUE, unknown: true }
        : { text: tool.starsLabel, value: tool.stars },
  },
  {
    key: 'activity',
    label: 'Last activity',
    highlight: true,
    read: (tool) =>
      tool.activity === undefined || tool.activityTime === undefined
        ? { text: UNKNOWN_VALUE, unknown: true }
        : { text: tool.activity, value: tool.activityTime },
  },
  {
    key: 'language',
    label: 'Language',
    highlight: false,
    read: (tool) => ({ text: tool.language }),
  },
  {
    key: 'verified',
    label: 'Last verified',
    highlight: false,
    read: (tool) => ({ text: tool.lastVerified }),
  },
];

type MeasuredCell = CompareCell & { value?: number };

export function buildCompareRows(tools: readonly CompareTool[]): CompareRow[] {
  return ROWS.map((row) => {
    const measured: MeasuredCell[] = tools.map((tool) => {
      const value = row.read(tool);
      const missing = value.unknown === true || value.text.trim().length === 0;

      return {
        slug: tool.slug,
        text: missing ? UNKNOWN_VALUE : value.text,
        unknown: missing,
        best: false,
        value: missing ? undefined : value.value,
      };
    });

    const best = row.highlight ? bestSlugs(measured) : new Set<string>();

    return {
      key: row.key,
      label: row.label,
      cells: measured.map((cell) => ({
        slug: cell.slug,
        text: cell.text,
        unknown: cell.unknown,
        best: best.has(cell.slug),
      })),
    };
  });
}

function bestSlugs(cells: readonly MeasuredCell[]): Set<string> {
  if (cells.length < COMPARE_MIN) {
    return new Set();
  }

  if (cells.some((cell) => cell.value === undefined)) {
    return new Set();
  }

  const values = cells.flatMap((cell) => (cell.value === undefined ? [] : [cell.value]));
  const distinct = new Set(values);

  if (distinct.size < 2) {
    return new Set();
  }

  const best = Math.max(...values);

  return new Set(cells.filter((cell) => cell.value === best).map((cell) => cell.slug));
}

export function parseCompareParam(
  value: string | null | undefined,
  order: readonly string[],
): string[] {
  if (!value) {
    return [];
  }

  const known = new Set(order);
  const selected = new Set<string>();

  for (const part of value.split(',')) {
    const slug = part.trim();

    if (!known.has(slug) || selected.has(slug)) {
      continue;
    }

    selected.add(slug);

    if (selected.size === COMPARE_LIMIT) {
      break;
    }
  }

  return order.filter((slug) => selected.has(slug));
}

export function toggleCompare(
  selected: readonly string[],
  slug: string,
  order: readonly string[],
): { selected: string[]; rejected: boolean } {
  if (selected.includes(slug)) {
    return { selected: selected.filter((item) => item !== slug), rejected: false };
  }

  if (selected.length >= COMPARE_LIMIT) {
    return { selected: [...selected], rejected: true };
  }

  const next = new Set([...selected, slug]);

  return { selected: order.filter((item) => next.has(item)), rejected: false };
}

export function compareUrl(current: string, selected: readonly string[]): string {
  const url = new URL(current);

  if (selected.length > 0) {
    url.searchParams.set(COMPARE_PARAM, selected.slice(0, COMPARE_LIMIT).join(','));
  } else {
    url.searchParams.delete(COMPARE_PARAM);
  }

  url.search = url.search.replaceAll('%2C', ',');

  return url.toString();
}
