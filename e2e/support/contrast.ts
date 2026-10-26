import type { Page } from '@playwright/test';

export type Rgb = {
  red: number;
  green: number;
  blue: number;
  alpha: number;
};

export type TextSample = {
  selector: string;
  text: string;
  colour: string;
  background: string;
  fontSize: number;
  fontWeight: number;
};

const cssColour = /^rgba?\(([^)]+)\)$/;

export function parseCssColour(value: string): Rgb {
  const match = cssColour.exec(value.trim());

  if (!match) {
    throw new Error(`Expected an rgb() or rgba() colour, received "${value}"`);
  }

  const channels = (match[1] ?? '')
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map((channel) => Number.parseFloat(channel));

  const [red, green, blue, alpha = 1] = channels;

  if (red === undefined || green === undefined || blue === undefined) {
    throw new Error(`Expected three colour channels, received "${value}"`);
  }

  return { red, green, blue, alpha };
}

export function compositeOver(top: Rgb, bottom: Rgb): Rgb {
  const alpha = top.alpha + bottom.alpha * (1 - top.alpha);

  if (alpha === 0) {
    return { red: 0, green: 0, blue: 0, alpha: 0 };
  }

  const blend = (topChannel: number, bottomChannel: number) =>
    (topChannel * top.alpha + bottomChannel * bottom.alpha * (1 - top.alpha)) / alpha;

  return {
    red: blend(top.red, bottom.red),
    green: blend(top.green, bottom.green),
    blue: blend(top.blue, bottom.blue),
    alpha,
  };
}

function linearise(channel: number): number {
  const value = channel / 255;

  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(colour: Rgb): number {
  return (
    0.2126 * linearise(colour.red) +
    0.7152 * linearise(colour.green) +
    0.0722 * linearise(colour.blue)
  );
}

export function contrastRatio(foreground: Rgb, background: Rgb): number {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background));
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background));

  return (lighter + 0.05) / (darker + 0.05);
}

/** WCAG 1.4.3: large text is 24px, or 18.66px when bold. */
export function minimumContrast(sample: Pick<TextSample, 'fontSize' | 'fontWeight'>): number {
  const large = sample.fontSize >= 24 || (sample.fontSize >= 18.66 && sample.fontWeight >= 700);

  return large ? 3 : 4.5;
}

export function measureContrast(colour: string, background: string): number {
  const backgroundColour = parseCssColour(background);
  const foregroundColour = parseCssColour(colour);

  return contrastRatio(
    foregroundColour.alpha < 1
      ? compositeOver(foregroundColour, backgroundColour)
      : foregroundColour,
    backgroundColour,
  );
}

export function textContrastFailures(samples: TextSample[]): string[] {
  return samples.flatMap((sample) => {
    const ratio = measureContrast(sample.colour, sample.background);
    const minimum = minimumContrast(sample);

    if (ratio >= minimum) {
      return [];
    }

    return [
      `${sample.selector} "${sample.text}" is ${ratio.toFixed(2)}:1 on ${sample.background}, expected ${minimum}:1`,
    ];
  });
}

/**
 * Collects one representative sample per distinct foreground/background/type combination for every
 * element that renders its own text, resolving the background by walking up to the first opaque
 * ancestor layer.
 */
export async function collectTextSamples(page: Page, root?: string): Promise<TextSample[]> {
  return page.evaluate((rootSelector) => {
    type Colour = { red: number; green: number; blue: number; alpha: number };

    function parse(value: string): Colour | null {
      const match = /^rgba?\(([^)]+)\)$/.exec(value.trim());

      if (!match) {
        return null;
      }

      const channels = (match[1] ?? '')
        .split(/[\s,/]+/)
        .filter(Boolean)
        .map((channel) => Number.parseFloat(channel));
      const [red = 0, green = 0, blue = 0, alpha = 1] = channels;

      return { red, green, blue, alpha };
    }

    function composite(top: Colour, bottom: Colour): Colour {
      const alpha = top.alpha + bottom.alpha * (1 - top.alpha);

      if (alpha === 0) {
        return { red: 0, green: 0, blue: 0, alpha: 0 };
      }

      const blend = (topChannel: number, bottomChannel: number) =>
        (topChannel * top.alpha + bottomChannel * bottom.alpha * (1 - top.alpha)) / alpha;

      return {
        red: blend(top.red, bottom.red),
        green: blend(top.green, bottom.green),
        blue: blend(top.blue, bottom.blue),
        alpha,
      };
    }

    function backgroundOf(element: Element): string {
      const layers: Colour[] = [];

      for (let node: Element | null = element; node; node = node.parentElement) {
        const colour = parse(getComputedStyle(node).backgroundColor);

        if (!colour || colour.alpha === 0) {
          continue;
        }

        layers.push(colour);

        if (colour.alpha === 1) {
          break;
        }
      }

      let result: Colour = { red: 255, green: 255, blue: 255, alpha: 1 };

      for (let index = layers.length - 1; index >= 0; index -= 1) {
        result = composite(layers[index] as Colour, result);
      }

      return `rgb(${Math.round(result.red)}, ${Math.round(result.green)}, ${Math.round(result.blue)})`;
    }

    function describe(element: Element): string {
      const className = element.getAttribute('class');
      const suffix = className ? `.${className.split(/\s+/).join('.')}` : '';

      return `${element.tagName.toLowerCase()}${suffix}`;
    }

    const scope = rootSelector ? document.querySelector(rootSelector) : document.body;

    if (!scope) {
      throw new Error(`No element matches ${rootSelector}`);
    }

    const excluded =
      'svg, .visually-hidden, .skip-link, [hidden], script, style, [aria-hidden="true"]';
    const samples: Array<{
      selector: string;
      text: string;
      colour: string;
      background: string;
      fontSize: number;
      fontWeight: number;
    }> = [];
    const seen = new Set<string>();

    for (const element of scope.querySelectorAll('*')) {
      if (element.closest(excluded)) {
        continue;
      }

      const text = Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!text) {
        continue;
      }

      const box = element.getBoundingClientRect();

      if (box.width < 2 || box.height < 2) {
        continue;
      }

      const style = getComputedStyle(element);

      if (
        style.visibility === 'hidden' ||
        style.display === 'none' ||
        Number(style.opacity) === 0
      ) {
        continue;
      }

      const colour = style.color;
      const background = backgroundOf(element);
      const fontSize = Number.parseFloat(style.fontSize);
      const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
      const key = [colour, background, fontSize, fontWeight].join('|');

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      samples.push({
        selector: describe(element),
        text: text.slice(0, 60),
        colour,
        background,
        fontSize,
        fontWeight,
      });
    }

    return samples;
  }, root);
}
