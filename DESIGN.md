# Design system

This document is normative. Every page, component, and later feature uses the tokens in
`src/styles/tokens.css`; no other file may contain a literal colour value (`#hex`, `rgb()`, or
`hsl()`). The rule is enforced by `tests/design-tokens.test.ts`.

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

Literal colour values live only in `src/styles/tokens.css`. That file defines one light palette on
`:root` and one dark palette on `[data-theme='dark']`, then exposes the semantic names to Tailwind
through a `@theme` block. Components use either the utility (`bg-surface`, `text-text-muted`)
or the custom property (`var(--color-surface)`); they never use a raw palette value.

### Theme contract

- The visitor's preference has three states: `system` (default), `light`, and `dark`. It is stored
  in `localStorage` under `free-alternatives.theme`; that is the only browser storage the site uses.
- A blocking inline script in the document head resolves the preference before first paint: a
  stored `light` or `dark` value wins, otherwise `prefers-color-scheme` decides. It sets
  `data-theme` on `<html>`, so a stored dark choice paints dark with no flash of the light theme.
- The server-rendered document carries `data-theme="light"` as the no-JavaScript fallback. `:root`
  defines the light values; `[data-theme='dark']` overrides only the semantic colour values.
- `ThemeToggle` is the shell's only client component. It cycles system → light → dark, writes the
  preference, applies the resolved theme immediately, and listens for `prefers-color-scheme` changes
  while the preference is `system`. Its visible label and accessible name reflect the current state.
- The switch itself is pure CSS: changing the attribute changes the computed colours without a
  rebuild. There is no runtime theming service, account, or server call.
- The same semantic name resolves in both modes, so components never branch on the theme.
- `color-scheme` follows the theme so native controls and scrollbars match.

### Surfaces, text, and borders

| Token                    | Light     | Dark      | Role                                        | Tailwind utility    |
| ------------------------ | --------- | --------- | ------------------------------------------- | ------------------- |
| `--color-surface`        | `#f4f5f1` | `#101317` | Page background; the printed page           | `bg-surface`        |
| `--color-surface-subtle` | `#fbfbf8` | `#161a1f` | Quiet raised rows, ledger panel, hover      | `bg-surface-subtle` |
| `--color-surface-raised` | `#ffffff` | `#1c2228` | Search input and suggestion panel layer     | `bg-surface-raised` |
| `--color-text`           | `#171b20` | `#e8eae6` | Body text, headings, strong borders         | `text-text`         |
| `--color-text-muted`     | `#5a6269` | `#a7aea8` | Secondary copy, labels, metadata            | `text-text-muted`   |
| `--color-border`         | `#7d837b` | `#6b747a` | Hairline dividers, tag borders, input rules | `border-border`     |

`--color-border` is a real boundary, not decoration: it clears 3:1 against every surface. There is
no lighter decorative-only divider token; if a rule is drawn, it must be visible.

### Action

| Token                     | Light     | Dark      | Role                                                           | Tailwind utility       |
| ------------------------- | --------- | --------- | -------------------------------------------------------------- | ---------------------- |
| `--color-accent`          | `#1f45c7` | `#8fb0ff` | Links on hover, primary focus, wordmark slash, ledger top rule | `text-accent`          |
| `--color-accent-contrast` | `#ffffff` | `#0d1424` | Text on an accent background                                   | `text-accent-contrast` |
| `--color-accent-wash`     | `#e8ecfa` | `#1b2947` | Selected search option, active navigation item                 | `bg-accent-wash`       |
| `--color-focus-ring`      | `#1f45c7` | `#a9c2ff` | Focus ring colour; `--focus-outline` is `2px solid` this token | `outline-focus-ring`   |

Accent is for action and focus only. It never becomes a decorative wash across a section.

### Semantic status

| Token                  | Light     | Dark      | Role                                     | Tailwind utility  |
| ---------------------- | --------- | --------- | ---------------------------------------- | ----------------- |
| `--color-success`      | `#0b6b4f` | `#5fd3a3` | Free/open-source metadata, free tag text | `text-success`    |
| `--color-success-wash` | `#e4efe9` | `#123029` | Free tag background                      | `bg-success-wash` |
| `--color-warning`      | `#7a5200` | `#f0c06a` | Reserved for caution status              | `text-warning`    |
| `--color-warning-wash` | `#f7ecd2` | `#3a2c12` | Reserved for caution blocks              | `bg-warning-wash` |
| `--color-danger`       | `#9b3b2c` | `#ff9a8a` | Paid product strikethrough, error status | `text-danger`     |
| `--color-danger-wash`  | `#f4e7e3` | `#3a1d19` | Reserved for error blocks                | `bg-danger-wash`  |

Status is never communicated by colour alone: paid names are also struck through, and free/licence
values are written as text.

### Contrast evidence

Ratios use the WCAG relative-luminance formula. `tests/design-tokens.test.ts` recomputes every pair
from the token file, so this table cannot drift silently.

| Pair                         | Light   | Dark    | Requirement |
| ---------------------------- | ------- | ------- | ----------- |
| Text on surface              | 15.80:1 | 15.38:1 | 4.5:1       |
| Text on subtle surface       | 16.68:1 | 14.43:1 | 4.5:1       |
| Text on raised surface       | 17.30:1 | 13.25:1 | 4.5:1       |
| Text on accent wash          | 14.67:1 | 11.92:1 | 4.5:1       |
| Muted text on surface        | 5.66:1  | 8.22:1  | 4.5:1       |
| Muted text on subtle surface | 5.98:1  | 7.71:1  | 4.5:1       |
| Muted text on raised surface | 6.20:1  | 7.08:1  | 4.5:1       |
| Muted text on accent wash    | 5.26:1  | 6.37:1  | 4.5:1       |
| Border on surface            | 3.55:1  | 3.91:1  | 3:1         |
| Border on subtle surface     | 3.75:1  | 3.67:1  | 3:1         |
| Border on raised surface     | 3.89:1  | 3.37:1  | 3:1         |
| Accent on surface            | 7.01:1  | 8.71:1  | 4.5:1       |
| Accent on raised surface     | 7.68:1  | 7.50:1  | 4.5:1       |
| Accent contrast on accent    | 7.68:1  | 8.60:1  | 4.5:1       |
| Focus ring on surface        | 7.01:1  | 10.51:1 | 3:1         |
| Success on surface           | 5.94:1  | 10.05:1 | 4.5:1       |
| Success on success wash      | 5.52:1  | 7.65:1  | 4.5:1       |
| Warning on surface           | 6.32:1  | 11.04:1 | 4.5:1       |
| Warning on warning wash      | 5.89:1  | 8.04:1  | 4.5:1       |
| Danger on surface            | 6.28:1  | 9.08:1  | 4.5:1       |
| Danger on danger wash        | 5.69:1  | 7.48:1  | 4.5:1       |

The lowest body pair is muted text on surface at 5.66:1 in light; the lowest UI boundary is the
border on surface at 3.55:1 in light. Both clear AA.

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

| Token               | Value                      | Use                                                         |
| ------------------- | -------------------------- | ----------------------------------------------------------- |
| `--radius-none`     | 0                          | Ledger inner rules, table cells                             |
| `--radius-sm`       | 2px                        | Buttons, tags, ledger panel                                 |
| `--radius-md`       | 4px                        | Reserved for future form controls                           |
| `--radius-pill`     | 999px                      | Reserved; not used in the current shell                     |
| `--border-hairline` | 1px solid `--color-border` | Row dividers, tag borders, column rules                     |
| `--border-strong`   | 2px solid `--color-text`   | Header underline, section heads, button outline, footer top |

No box shadows. Depth is expressed by the surface layers and by border weight. Pills are not a
default; a tag is a small rectangle with a 2px radius.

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

- `--focus-outline` is `2px solid var(--color-focus-ring)`; `--focus-offset` is 3px.
- `:focus-visible` applies globally. Never remove an outline without replacing it.

### Theme toggle

- A real `<button type="button">` in the header on every route.
- Content: a 16px line icon (monitor for system, sun for light, moon for dark) and the visible state
  label `System`, `Light`, or `Dark`. Below 40rem the label is hidden and the control is a 44×44
  icon button; the accessible name always states the current mode and the mode it switches to.
- Default: transparent background, muted text and icon, hairline border, 2px radius.
- Hover: surface-subtle background, text colour.
- Active: 1px downward translate, matching the other buttons.
- Focus: the global 2px focus ring with 3px offset.
- State: the `aria-label` names the current mode and the next one. A visually hidden `role="status"`
  announces the change after activation. The button is never colour-only: the icon and label change
  with the mode.

### Skip link

- Default: off-screen above the header, text-colour background, surface-colour text.
- Focus: slides into the top-left with `transform: translateY(0)`.
- It is the first focusable element on every page.

### Primary button (`.button--primary`)

| State    | Treatment                                                                                                                              |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Default  | Text-colour background, surface-colour text, 2px text-colour border, 2px radius, 46px minimum height                                   |
| Hover    | Accent background and border, accent-contrast text                                                                                     |
| Active   | 1px downward translate                                                                                                                 |
| Focus    | Global 2px focus ring with 3px offset                                                                                                  |
| Disabled | Not implemented. When needed: surface background, muted text, hairline border, no hover, `cursor: not-allowed`, `aria-disabled="true"` |

### Ghost button (`.button--ghost`)

| State   | Treatment                                                        |
| ------- | ---------------------------------------------------------------- |
| Default | Transparent background, text-colour text, 2px text-colour border |
| Hover   | Surface-subtle background, text-colour text                      |
| Active  | 1px downward translate                                           |
| Focus   | Global focus ring                                                |

### Text link

- Default: inherited text colour, 1px underline, 0.2em offset.
- Hover: accent colour, underline retained.
- Focus: global focus ring.
- External links currently open in the same tab; there is no icon-only affordance.

### Tag (`.tag`)

- Default: surface-subtle background, hairline border, muted mono text at 11px, 2px radius.
- Free variant (`.tag--free`): success-wash background, success text, success border. Used for the
  `Free tier` licence label on a proprietary tool; it is not a generic "everything is free" badge.
- Tags are not interactive; they have no hover or focus state.

### Price

- Prices are text colour at 14px in IBM Plex Mono, never muted and never 11px.
- The price is the payload of the swap, so it must be scannable at arm's length on a phone.
- Keep the 2px danger-colour strike on the product name, not on the price.

### Catalog row

The whole row is the link target. The name link stretches over the row with an absolutely positioned
`::after`, which also gives the primary action a large tap target.

| State        | Treatment                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------ |
| Default      | Surface background, hairline bottom divider                                                                  |
| Hover        | Surface-subtle background, no lift or shadow                                                                 |
| Focus within | Surface-subtle background; the focused link draws the global ring                                            |
| Empty        | Not applicable yet. A future empty search result must state what was searched and offer a clear reset action |

### Ranked alternative list

A paid tool page lists its alternatives as a ruled `<ol>`, not a card grid: rank number, name, and
score share a head row, metadata sits under a hairline rule, and the outbound links form the footer
of each row.

- Head: a mono 11px muted rank number, the tool name in the display face at `--text-lg`, and the
  score right-aligned in mono at `--text-sm` with a muted `/100` suffix. Below 46rem the score wraps
  under the name and the rank column narrows to 2rem.
- Metadata: a `--border-hairline` top rule, then a definition grid of licence, platforms,
  self-hostable yes/no, repository activity, stars when available, and last verified date. Labels
  are mono 11px muted; values are 14px text.
- Links: mono 11px text links with a 44px minimum target, separated by 20px. Site and source are
  always present; repo and report-an-issue appear only when the catalog has a URL for them.
- No shadow, lift, or rounded card surface. Rows are separated by a hairline and end with a closing
  rule at the container edge.

### Comparison picker and table

- The picker is a `<fieldset>` with a visible `<legend>`, one checkbox row per alternative, and a
  44px minimum target. The checkbox uses `accent-color: var(--color-accent)`; the name is 14px body
  text and the licence a muted mono label.
- The action row holds a mono count ("2 of 3 selected"), the primary button "Compare selected" once
  two are selected, and a text "Clear" action while any are selected. A fourth selection is refused
  with a `role="alert"` message in the danger colour; the remaining checkboxes are not disabled, so
  the control stays focusable and explains itself.
- The comparison table is a real `<table>` with a visually hidden `<caption>`, one
  `<th scope="col">` per tool, and one `<th scope="row">` per attribute. The wrapper is
  surface-subtle with a 2px text-colour border and hairline row and column rules. Narrow screens
  scroll the table inside its wrapper instead of the page.
- Rows: ranking score, licence, self-hostable, platforms, pricing model, GitHub stars, last
  activity, language, last verified.
- Best value: marked only when every selected tool has a comparable number for that row and the
  values are not all equal. The best cell uses success-wash plus a bordered "Best" label, so the
  signal is never colour-only.
- Unknown: a missing value renders the word "Unknown" in muted italic, never an empty cell. The
  section note explains that unknown means the catalog has no repository metadata for that field.
- The selection is encoded in the URL as `?compare=<slug>,<slug>` in catalog order and restored on
  load.

### Search combobox

- The home hero centres a `<form role="search">`: a visually hidden `<label>`, an
  `<input role="combobox" aria-autocomplete="list">`, and a `<div role="listbox">` holding at most
  eight suggestions.
- Input: surface-raised background, 2px text-colour border, 2px radius, at least 60px tall, with the
  placeholder "Search a tool or the paid app it replaces".
- Panel: absolutely positioned below the input, so opening suggestions never shifts the page. 2px
  text-colour border, surface-raised background, no shadow, maximum height `min(24rem, 55vh)` with
  scrolling.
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
- Surface-subtle background, 2px text-colour border, 8px accent top rule, 2px radius.
- Table headers are mono, 11px, muted, and use `<th scope="col">`. Cells are separated by hairline
  vertical and horizontal rules.
- Paid names are muted with a 2px danger-colour strikethrough. Prices are text colour at 14px. Free
  replacement names use the display face.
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

- All body and metadata text meets WCAG AA (4.5:1). The lowest text pair is muted text on surface at
  5.66:1 in light mode.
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

1. Add or change the value in `src/styles/tokens.css`: light values on `:root`, dark values on
   `[data-theme='dark']`, and the semantic mapping in `@theme` when it should become a
   Tailwind utility.
2. Document both values, the role, and the Tailwind utility in this file.
3. If it is required by the shell, add it to the required list in `tests/design-tokens.test.ts`.
4. Use the semantic token; do not write a literal colour anywhere else.
5. Run `npm run verify`.
