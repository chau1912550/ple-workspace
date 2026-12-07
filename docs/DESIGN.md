# team-web v3 — design rules (from the design-taste-frontend skill, rules that apply to app UIs)

The page is a calm, dense, professional work tool (think Linear / GitHub Projects level of polish), not a marketing site:
no hero, no photographs, no effects, no scroll animation. Dark and light themes, following `prefers-color-scheme`, with
a manual toggle stored in `localStorage`.

## Tokens (put in `:root` of `css/app.css`; use only these)
- Spacing: 4, 8, 12, 16, 24, 32, 48, 64 px. 12-column grid, 24px gap (12px below 640px). Content max width 1280px.
- Radius family "soft": 8px (controls), 12px (cards, inputs), 20px (dialogs). Nested radius = outer − padding, ≥ 6px.
- Type: system UI stack (`ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif`),
  mono `ui-monospace, "SFMono-Regular", Consolas, monospace`. Body 16px/1.6; small 14px; label 13px weight 500; h1 28px
  (24 on phones), h2 20px, h3 16px weight 600; stat 38px (28 on phones). Nothing under 13px.
- Colour (OKLCH, no violet: no hue between 270° and 330°):
  - light: bg `oklch(98.5% 0.003 250)`, surface `#fff`, surface-2 `oklch(96.5% 0.004 250)`, line `oklch(91% 0.006 250)`,
    text `oklch(22% 0.015 255)`, muted `oklch(48% 0.012 255)`.
  - dark: bg `oklch(16% 0.008 255)`, surface `oklch(20% 0.009 255)`, surface-2 `oklch(24% 0.01 255)`, line
    `oklch(30% 0.012 255)`, text `oklch(94% 0.005 255)`, muted `oklch(72% 0.01 255)`.
  - accent (actions, focus): blue `oklch(58% 0.17 255)` light / `oklch(70% 0.15 255)` dark. Status: ok green
    `oklch(62% 0.15 150)`, warn amber `oklch(75% 0.15 75)`, bad red `oklch(60% 0.19 25)`. Discipline dots: E amber, M
    teal `oklch(65% 0.11 195)`, C green, S slate blue `oklch(60% 0.08 240)`.
  - Contrast: text ≥ 7:1, muted ≥ 4.5:1, accent and focus ≥ 3:1 on their ground.
- Motion: only transform, opacity and colour animate. Easing `cubic-bezier(.2,.8,.2,1)`; hover in 150ms, out 120ms,
  press 90ms, panel open 200ms, close 120ms, tab indicator 240ms. Under `prefers-reduced-motion: reduce` nothing moves
  (colour changes only).

## Components
- Header 72px (56px phones), fixed; skip link first in tab order. Left nav 240px on ≥ 1024px.
- Buttons 44px tall (48px on phones in action bars), label = verb + object (1–5 words). **One primary button per view**;
  every other button uses the one secondary style; at most 2 buttons in a row. No ghost buttons, no glass, no gradients.
  Hover (only `(hover: hover) and (pointer: fine)`): lift 1px; press: scale .985 and sink 1px.
- Inputs 48px, 16px text, label above the field (visible), help text below, errors shown on submit with
  `aria-invalid` + `aria-describedby`, focus the first invalid field, keep what was typed.
- Focus ring: 2px accent outline, 2px offset, shown instantly, never hidden under the header.
- Cards: one card style (surface, 1px line, radius 12, padding 16–24). A linked card lifts 2px on hover. Never a card
  inside a card that holds text; at most two boxes deep.
- Tabs: underline indicator; content never hidden in accordions (use tabs or full lists).
- Tables: sticky header, zebra off, row hover tint, numbers right-aligned in tabular figures.
- Badges: neutral by default; colour only for status (ok/warn/bad) and discipline dots. Not every chip gets accent.
- Empty states: one sentence on what goes here + the one action to fill it.
- Toasts: bottom-right (bottom full width on phones), 4 s, `role="status"`.
- Charts: inline SVG, accent for the main series, muted for the rest, labels in 13px, axis titles in Vietnamese.

## Copy (Vietnamese, sentence case)
- Buttons: verb + object ("Nộp vào kho", "Lưu phiếu", "Tạo thẻ", "Đặt lại mật khẩu"). Never "Xem thêm", "Khám phá",
  "Nhấn vào đây".
- No filler, no self-praise, no placeholder text (no TODO, lorem ipsum, sample names). Dates `dd/mm/yyyy HH:mm`.

## Never
Violet or lavender; glass blur; ghost buttons; scroll-triggered fades or parallax; carousels; tilt; magnetic buttons;
accordions hiding content; text under 13px; more than one primary button per view; emojis as icons (use simple inline
SVG icons, 20px, `currentColor`).
