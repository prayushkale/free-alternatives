# Design system

This document is normative. Every page, component, and later feature uses the tokens in
`src/styles/tokens.css`; no other file may contain a literal colour value. The rule is enforced by
`tests/design-tokens.test.ts`.

## Concept: the cross-reference ledger

The product has one job: show a paid product next to the free tool that replaces it. The visual
language borrows from printed cross-reference catalogs and invoices: ruled rows, a two-column swap
table, struck-through paid names, and monospaced prices. The search field is the first action on
the home page; the cross-reference ledger below it is the one memorable element. Everything around
them stays quiet.

The design is not a SaaS dashboard. There are no cards, gradients, soft shadows, illustrations, or
rounded-everything surfaces. Structure comes from rules and type, not decoration.

## Principles

1. **Show the swap.** The paid name and price stay visible next to the free replacement. Hiding the
   comparison would remove the point of the site.
2. **Spend boldness once.** The search field is the primary action and the hero ledger is loud.
   Navigation, catalog rows, and the footer are restrained so they win.
3. **Rules carry meaning.** A horizontal rule separates one catalog entry from the next; a vertical
   rule separates what you rent from what you own. Do not add rules as filler.
4. **Type does the identity work.** Newsreader gives the index an editorial, printed-reference
   voice. IBM Plex Sans and Mono make the metadata feel technical and readable.
5. **Free is a constraint, not a badge.** Never use "100% free" bursts, badges, or hype. The
   product earns trust by naming prices, licences, and trade-offs plainly.
6. **Accessibility is part of the design.** Visible keyboard focus, semantic headings and table
   headers, reduced motion support, and AA contrast are not optional polish.

## Colour

Literal values live only in `src/styles/tokens.css`. Components reference the custom properties. The
same file exposes the palette, type, spacing, and radius tokens to Tailwind through an `@theme`
block, so `bg-paper`, `text-ink`, `font-display`, and `text-lg` are token utilities, not new values.

### Base palette

| Token                    | Value     | Role                                                  | Contrast                |
| ------------------------ | --------- | ----------------------------------------------------- | ----------------------- |
| `--color-paper`          | `#f4f5f1` | Page background; the printed page                     | 15.80:1 with ink        |
| `--color-surface`        | `#fbfbf8` | Raised quiet surfaces, hover rows, tags, ledger panel | 16.68:1 with ink        |
| `--color-surface-raised` | `#ffffff` | Search input and suggestion panel layer               | —                       |
| `--color-ink`            | `#171b20` | Body text, headings, strong borders                   | 15.80:1 on paper        |
| `--color-ink-muted`      | `#5a6269` | Secondary copy, labels, metadata                      | 5.66:1 on paper         |
| `--color-rule`           | `#d4d7d1` | Hairline dividers and tag borders                     | 1.33:1, structural only |
| `--color-rule-strong`    | `#a9aea7` | Emphasised dividers where a hairline is too faint     | 2.06:1, structural only |

### Action

| Token                 | Value     | Role                                                               |
| --------------------- | --------- | ------------------------------------------------------------------ |
| `--color-accent`      | `#1f45c7` | Links on hover, primary focus, the wordmark slash, ledger top rule |
| `--color-accent-ink`  | `#ffffff` | Text on an accent background                                       |
| `--color-accent-wash` | `#e8ecfa` | Selected search option, active navigation item                     |
| `--color-focus`       | `#1f45c7` | Focus ring, 2px with 3px offset                                    |

Accent is for action and focus only. It never becomes a decorative wash across a section.

### Semantic status

| Token               | Value     | Role                                           |
| ------------------- | --------- | ---------------------------------------------- |
| `--color-free`      | `#0b6b4f` | Free/open-source metadata, free tag text       |
| `--color-free-wash` | `#e4efe9` | Free tag background                            |
| `--color-paid`      | `#9b3b2c` | Strikethrough line through a paid product name |
| `--color-paid-wash` | `#f4e7e3` | Reserved for a future "paid" comparison block  |

Status is never communicated by colour alone: paid names are also struck through, and free/licence
values are written as text.

Contrast checks: accent on paper 7.01:1, free on free-wash 5.52:1, paid on paper 6.28:1. All text
pairs meet WCAG AA for normal text.

## Type

Three self-hosted families are loaded from Fontsource at build time. There is no font CDN request at
runtime.

| Token            | Family                                                       | Role                                               |
| ---------------- | ------------------------------------------------------------ | -------------------------------------------------- |
| `--font-display` | Newsreader Variable, then Iowan Old Style, Palatino, Georgia | H1–H3, wordmark, alternative names in the ledger   |
| `--font-body`    | IBM Plex Sans, then Avenir Next, Segoe UI, system-ui         | Body copy, buttons, navigation                     |
| `--font-mono`    | IBM Plex Mono, then ui-monospace, SFMono-Regular, Menlo      | Prices, licences, counts, kickers, metadata labels |

One editorial face and one technical family. Do not introduce a third personality.

### Scale

The scale is fluid at display sizes and fixed at reading sizes. It is a set of roles, not a menu.

| Token            | Size                                    | Use                                         |
| ---------------- | --------------------------------------- | ------------------------------------------- |
| `--text-2xs`     | 0.6875rem / 11px                        | Licences, kickers, footer metadata, labels  |
| `--text-xs`      | 0.75rem / 12px                          | Small labels, section metadata              |
| `--text-sm`      | 0.875rem / 14px                         | Prices, taglines, buttons, catalog metadata |
| `--text-base`    | 1rem / 16px                             | Body copy                                   |
| `--text-md`      | 1.125rem / 18px                         | Hero lede, ledger alternative names         |
| `--text-lg`      | clamp(1.25rem, 1.15rem + 0.4vw, 1.5rem) | Wordmark, catalog names, ledger title       |
| `--text-xl`      | clamp(1.5rem, 1.3rem + 0.8vw, 1.95rem)  | Rule headings, footer wordmark              |
| `--text-2xl`     | clamp(1.9rem, 1.55rem + 1.4vw, 2.75rem) | Section headings                            |
| `--text-3xl`     | clamp(2.4rem, 1.85rem + 2.2vw, 3.75rem) | Error-page headline, home H1 below 46rem    |
| `--text-display` | clamp(3.1rem, 2.15rem + 4.3vw, 6.4rem)  | Home-page H1 only                           |

### Leading, weight, tracking

| Token               | Value   | Use                                    |
| ------------------- | ------- | -------------------------------------- |
| `--leading-tight`   | 0.98    | Display H1                             |
| `--leading-snug`    | 1.16    | H2/H3                                  |
| `--leading-normal`  | 1.55    | Body and metadata                      |
| `--leading-relaxed` | 1.7     | Kickers and short labels               |
| `--weight-regular`  | 400     | Body, display headings                 |
| `--weight-medium`   | 500     | Buttons, wordmark slash, table headers |
| `--weight-semibold` | 600     | Reserved; do not use for display text  |
| `--tracking-tight`  | -0.03em | Display and headings                   |
| `--tracking-normal` | 0       | Body                                   |
| `--tracking-wide`   | 0.02em  | Monospaced kickers only                |

Display headings stay at weight 400. Bolding a headline to create emphasis is a tell; use scale and
space instead. Line length is capped by `--measure` (68ch); supporting copy is narrower (34–62ch).

## Spacing

All spacing is a multiple of 4px. Do not invent values between steps.

| Token       | Value | Token        | Value |
| ----------- | ----- | ------------ | ----- |
| `--space-1` | 4px   | `--space-8`  | 32px  |
| `--space-2` | 8px   | `--space-10` | 40px  |
| `--space-3` | 12px  | `--space-12` | 48px  |
| `--space-4` | 16px  | `--space-16` | 64px  |
| `--space-5` | 20px  | `--space-20` | 80px  |
| `--space-6` | 24px  | `--space-24` | 96px  |

Layout tokens:

- `--container`: 74rem maximum content width.
- `--measure`: 68ch maximum reading line.
- `--gutter`: page inset, fluid from 20px to 48px.
- `--header-height`: 4.75rem.
- `--section-gap`: vertical rhythm between major sections, fluid from 64px to 112px.
- `--z-popover`: 20, the search suggestion layer, above the page and below the skip link.

## Shape, border, elevation

| Token               | Value                    | Use                                                         |
| ------------------- | ------------------------ | ----------------------------------------------------------- |
| `--radius-none`     | 0                        | Ledger inner rules, table cells                             |
| `--radius-sm`       | 2px                      | Buttons, tags, ledger panel                                 |
| `--radius-md`       | 4px                      | Reserved for future form controls                           |
| `--radius-pill`     | 999px                    | Reserved; not used in the current shell                     |
| `--border-hairline` | 1px solid `--color-rule` | Row dividers, tag borders, column rules                     |
| `--border-strong`   | 2px solid `--color-ink`  | Header underline, section heads, button outline, footer top |

No box shadows. Depth is expressed by the paper/surface difference and by border weight. Pills are
not a default; a tag is a small rectangle with a 2px radius.

## Motion

| Token               | Value                          | Use                                         |
| ------------------- | ------------------------------ | ------------------------------------------- |
| `--duration-fast`   | 120ms                          | Colour, background, and outline changes     |
| `--duration-medium` | 240ms                          | Reserved for a future deliberate transition |
| `--ease-out`        | cubic-bezier(0.2, 0.8, 0.2, 1) | All transitions                             |

Motion is limited to colour changes and a 1px press on buttons. There are no page-load animations,
scroll reveals, or hover lifts. `prefers-reduced-motion: reduce` disables smooth scrolling and
collapses transition durations to 0.01ms.

## Component tokens and states

### Focus

- `--focus-ring` is `2px solid var(--color-focus)`; `--focus-offset` is 3px.
- `:focus-visible` applies globally. Never remove an outline without replacing it.

### Skip link

- Default: off-screen above the header, ink background, paper text.
- Focus: slides into the top-left with `transform: translateY(0)`.
- It is the first focusable element on every page.

### Primary button (`.button--primary`)

| State    | Treatment                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Default  | Ink background, paper text, 2px ink border, 2px radius, 46px minimum height                                                          |
| Hover    | Accent background and border, accent-ink text                                                                                        |
| Active   | 1px downward translate                                                                                                               |
| Focus    | Global 2px focus ring with 3px offset                                                                                                |
| Disabled | Not implemented. When needed: paper background, muted text, hairline border, no hover, `cursor: not-allowed`, `aria-disabled="true"` |

### Ghost button (`.button--ghost`)

| State   | Treatment                                        |
| ------- | ------------------------------------------------ |
| Default | Transparent background, ink text, 2px ink border |
| Hover   | Surface background, ink text                     |
| Active  | 1px downward translate                           |
| Focus   | Global focus ring                                |

### Text link

- Default: inherited ink, 1px underline, 0.2em offset.
- Hover: accent colour, underline retained.
- Focus: global focus ring.
- External links currently open in the same tab; there is no icon-only affordance.

### Tag (`.tag`)

- Default: surface background, hairline rule border, muted mono text at 11px, 2px radius.
- Free variant (`.tag--free`): free-wash background, free text, free border. Used for the
  `Free tier` licence label on a proprietary tool; it is not a generic "everything is free" badge.
- Tags are not interactive; they have no hover or focus state.

### Price

- Prices are ink at 14px in IBM Plex Mono, never muted and never 11px.
- The price is the payload of the swap, so it must be scannable at arm's length on a phone.
- Keep the 2px paid-colour strike on the product name, not on the price.

### Catalog row

The whole row is the link target. The name link stretches over the row with an absolutely positioned
`::after`, which also gives the primary action a large tap target.

| State        | Treatment                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------ |
| Default      | Paper background, hairline bottom divider                                                                    |
| Hover        | Surface background, no lift or shadow                                                                        |
| Focus within | Surface background; the focused link draws the global ring                                                   |
| Empty        | Not applicable yet. A future empty search result must state what was searched and offer a clear reset action |

### Search combobox

- The home hero centres a `<form role="search">`: a visually hidden `<label>`, an
  `<input role="combobox" aria-autocomplete="list">`, and a `<div role="listbox">` holding at most
  eight suggestions.
- Input: surface-raised background, 2px ink border, 2px radius, at least 60px tall, with the
  placeholder "Search a tool or the paid app it replaces".
- Panel: absolutely positioned below the input, so opening suggestions never shifts the page. 2px
  ink border, surface-raised background, no shadow, maximum height `min(24rem, 55vh)` with scrolling.
- Option: tool name in the display face, tagline in body copy, and category, licence, and replaced
  product in mono metadata. Hover and `aria-selected` use accent-wash. Focus stays in the input,
  which points at the active option with `aria-activedescendant`.
- Keyboard: ArrowDown and ArrowUp move through suggestions, Enter opens the active tool, Escape
  closes the panel and returns focus to the input.
- Empty state: popular searches, popular tools, and category shortcuts stay in the flow below the
  field; the suggestion panel overlays them. It is `inert` while the panel is open so covered links
  are not focusable.
- No results: state what was searched and offer a clear search action.

### Ledger panel

- A `<section aria-labelledby>` with a visible h2 and a visually hidden `<caption>` for the table; it
  is a landmark region, not a decorative aside.
- Surface background, 2px ink border, 8px accent top rule, 2px radius.
- Table headers are mono, 11px, muted, and use `<th scope="col">`. Cells are separated by hairline
  vertical and horizontal rules.
- Paid names are muted with a 2px paid-colour strikethrough. Prices are ink at 14px. Free replacement
  names use the display face.
- No hover state on rows: the ledger is a reference, not a control.

### Section head

- `--border-strong` bottom rule.
- Kicker above the title, metadata right-aligned on desktop and left-aligned below 46rem.

## Layout

- Single column. The home hero is centred on the search field; the ledger and catalog stay left
  aligned.
- Home hero: kicker, H1, one-sentence lede, search combobox, and a mono note, capped at 52rem and
  centred. The cross-reference ledger follows in a 52rem column.
- Below 46rem the hero tightens: smaller lede, tighter spacing, and less top padding so the search
  field enters the first viewport on a phone.
- Catalog: three columns (identity, meta, replacements). At 62rem it becomes two columns with
  replacements spanning the row; at 46rem it becomes a single column.
- Row dividers, section rules, and the catalog's closing rule all share the container edge. Do not
  bleed a divider past the container.
- Constraints section: three equal columns above 46rem, then stacked.
- Sticky headers, sidebars, and card grids are not part of the design.

## Accessibility floor

- All body and metadata text meets WCAG AA (4.5:1). The lowest text pair is muted ink on paper at
  5.66:1.
- Colour is never the only signal: paid names are struck through, and licence/category values are
  written out.
- Table headers use `<th scope="col">`; the catalog is a list, not a fake table.
- One `<h1>` per page; heading levels do not skip.
- Motion respects `prefers-reduced-motion`.
- Interactive targets are at least 44×44px where practical; buttons are 46px tall.
- The site works without JavaScript. Search enhances the full static catalog; it never replaces it.

## Content rules

- Sentence case everywhere. No all-caps labels, no exclamation marks, no hype.
- Buttons say what happens: "Browse the index", "Back to the index".
- Metadata labels are plain: "Replaces", "Cross-reference", "Updated".
- Prices include the period and currency: `$16/mo`, `$10/user/mo`, `from $109/mo`, `from $249.95`.
- Licence values use an SPDX identifier where one exists; use "Free tier" only for a proprietary
  product with a genuinely free tier.
- Errors state what happened and what to do next; they do not apologise.

## Changing the system

1. Add or change the value in `src/styles/tokens.css`, inside `@theme` when it should become a
   Tailwind utility, otherwise inside `:root`.
2. Document the token and its role in this file.
3. If it is required by the shell, add it to the required list in `tests/design-tokens.test.ts`.
4. Use the token; do not write a literal colour anywhere else.
5. Run `npm run verify`.
