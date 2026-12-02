# Design System

## 1. Design principles

```text
Calm before decorative
Hierarchy before color
Density with air
One accent per surface
System feedback over animation
```

## 2. Brand direction

The product should feel like a serious editorial operations tool, not a sci-fi dashboard.

```text
Warm neutral canvas
Graphite ink
Indigo primary
Teal health
Amber attention
Restrained red
Fine borders
Soft elevation
```

## 3. Typography

| Role | Family | Weight | Size | Line height |
|---|---|---|---|---|
| Display | Instrument Sans / Noto Sans SC | 600 | 40 | 44 px |
| Page title (`text-page`) | Instrument Sans / Noto Sans SC | 600 | 24 | 30 px |
| Metric value (`.jz-metric`) | Instrument Sans, tabular | 600 | 28 (32 from 1440) | 32 / 36 px |
| Section title (`text-section`) | Inter / Noto Sans SC | 600 | 16 | 22 px |
| Object name (`.jz-name`, `text-name`) | Inter / Noto Sans SC | 600 | 15 | 20 px |
| Body, nav, tabs (`text-body`, `text-nav`) | Inter / Noto Sans SC | 400–500 | 14 | 20 px |
| Data, button, control (`text-data`, `text-label`) | Inter / Noto Sans SC | 400–500 | 13 | 18 px |
| Sub-head inside a pane (`Subhead`: `text-label` semibold ink) | Inter / Noto Sans SC | 600 | 13 | 18 px |
| Detail pane title (`PaneHeader`, `text-title`) | Inter / Noto Sans SC | 600 | 18 | 24 px |
| Table header (`th`, `text-meta` semibold ink-2) | Inter / Noto Sans SC | 600 | 12 | 16 px |
| Field label, meta (`text-meta`) | Inter / Noto Sans SC | 400–600 | 12 | 16 px |
| Mono / ID (`text-mono`) | IBM Plex Mono, tabular | 400 | 12 | 16 px |
| Log message (`text-log`; time, level, source and type stay 12 / 16) | Inter / Noto Sans SC | 400 | 13 | 18 px |
| Code panel, formatted JSON (`text-code`, `CodeBlock`) | IBM Plex Mono | 400 | 12 | 18 px |
| Tiny (`.jz-tiny`, rail group titles, chart ticks only) | Inter / Noto Sans SC | 600 | 11 | 14 px |

Text roles (high-density rework, 2026-12-02):

- **ink**: titles, object names, log messages, cell values, buttons, property values, state titles.
- **ink-2**: table headers, property keys, secondary lines, sources, confidence, state explanations.
- **muted**: times, ids, counts, paths and hints only, at 12 px and below (`check-density.mjs` TY3).

Rules:

- No letter-spacing on Chinese text.
- Use mono only for IDs, hashes, package names, timestamps, and code.
- Do not use uppercase English labels as a decorative layer everywhere.
- Maximum three weights on one screen.

## 4. Color

### Light

```text
canvas        #F5F6F8
surface       #FFFFFF
surface-2     #F0F2F5
ink           #16181D
ink-2         #434A56
muted         #6B7280
border        #E3E6EB
brand         #3657D6
brand-soft    #E9EDFF
teal          #0E8F7E
amber         #B26A00
red           #B42318
```

### Dark

```text
canvas        #0E1116
surface       #151A21
surface-2     #1B222C
ink           #F2F4F7
ink-2         #C4CBD6
muted         #8B95A5
border        #28313D
brand         #8EA2FF
brand-soft    #1B254A
teal          #4FD1C5
amber         #F5B84B
red           #FF8A80
```

### Levels, tint and graph categories (high-density rework, 2026-12-02)

The values above are the V2 originals; `design/tokens.css` is the source. The rework added:

```text
surface levels   canvas < surface < raised; inset is the well (code, logs, table head); surface-2 the subtle fill
hairlines        border (between regions, 1.39:1 on surface) and divider (between rows inside a region)
tint level       brand-soft (selection), teal-soft, amber-soft, orange-soft (the P0 tag only), red-soft
graph categories node-entry (plum: deep links, interface groups, interfaces), node-config (slate blue: configuration);
                 structure (app, components) is neutral, a finding orange, an approval amber
```

Text on a tint stays ink or the family's ink (≥ 4.5:1, `check-contrast.mjs`). A category colour appears only on a
node's 3 px rule and its type icon, never as a text ground. Dark mode has its own values for every new token.

Rules:

- Accent is for action and state, not large backgrounds.
- Never use pure black or pure white as the page canvas.
- Destructive red is reserved for blocking errors and destructive actions.
- No neon glow. No multi-stop rainbow gradients.

## 5. Background

- Base: flat canvas.
- Section: surface card on canvas.
- Emphasis: one soft radial tint behind the page header, max 8% opacity.
- No grid, no scanlines, no circuit patterns, no animated mesh.
- Optional subtle noise at 2–3% opacity for large empty areas, never behind text.

## 6. Spacing and layout

```text
4 px   micro
8 px   control gap
12 px  compact stack
16 px  card padding
24 px  section gap
32 px  page block gap
48 px  major break
```

Page shell:

```text
Padding: 24 desktop / 16 tablet / 12 mobile
Max content: 1680px, centered only above 1680
Grid: 12 columns; 24px gutter desktop, 16px tablet
```

## 7. Radii and elevation

```text
tag      4    checkbox, inline tag, the P0 ground
control  6    buttons, inputs, menus
card     10   cards, graph nodes, code panels, state blocks
panel    12
dialog   12
pill     999
```

Shadows:

```text
card:   0 1px 2px rgba(16,24,40,.04), 0 8px 24px -18px rgba(16,24,40,.18)
dialog: 0 20px 60px -24px rgba(16,24,40,.30)
```

No glow shadow.

## 8. Components

### Button

- variants: primary (brand fill), secondary (raised + border), ghost, inline (text link weight), danger (red text and
  border), danger-solid (confirm only).
- sizes: sm 28 / md 32 / lg 40 px; text 13 (lg 14) medium; icons 16 (lg 18).
- disabled is a muted fill and muted text, never opacity; loading keeps the width and shows a spinner.
- one primary per section; row actions are always visible (never revealed on hover).

### Input / select

- 32 px height (touch 44 below 760), 8px radius.
- label above (12/16 semibold ink-2), helper/error below.
- focus: 2px brand ring with 2px offset.

### Card

- only for a distinct object or a grouped action.
- title + optional description + action.
- do not place a form card next to a list card of unrelated height.

### Table

- header 36px (12/16 semibold ink-2), body row 56 px (64 for two-line rows); evidence and the workbench keep the dense
  40 px row.
- object name 15/20 semibold ink (`name: true` / `.jz-name`), meta 12/16 mono muted; other cells ink.
- hover is a state layer; the selected row uses the selection above.
- numeric columns right-aligned, tabular numerals.
- sticky header, pagination footer.
- below 900px convert to record cards.

### Selection (high-density rework)

- the current row or node sits on the selection tint (`bg-jz-selected`, brand-soft) with a 3 px brand bar drawn inside
  the row (`.jz-current`, `.jz-current-row` on a table row); a finding row keeps its orange rule beside the bar.
- a selected graph node: 2 px brand outline on the selection tint, `aria-pressed`; its relations brand 2 px on top,
  the others border-strong 1 px. Nothing is dimmed.
- ticking a row only ticks its checkbox; the row keeps its ground.

### Code panel, property list, pane header

- `CodeBlock` (`components/ui/CodeBlock.tsx`): the one way to show code, evidence slices and JSON. 12/18 mono ink on
  the inset well, card radius, a hairline; long lines scroll inside the panel (or wrap with `wrap`), never the page.
- `PropertyList` / `Property` / `Subhead`: key 12/16 ink-2, value 13/18 ink; sub-heads 13/18 semibold ink.
- `PaneHeader`: lead marks, title 18/24 semibold ink, sub line 12 mono ink-2, controls on the right.
- None of the three is exported from `components/ui/index.ts`: lazy pages import them by path, so they stay out of the
  first-load bundle.

### Log row (运行 › 终端)

- columns 时间 · 级别 · 来源 · 类型 · 消息 · 详情; source folds below 1280, type below 760; at 390 a row is a two-line card.
- level = glyph + word + colour, derived from the event type and message only: ✕ 错误 red, ▲ 警告 amber ink, 发现 orange,
  ● 成功 teal ink, ○ 信息 ink-2, · 调试 muted.
- the record folds to 详情 · N 个字段; the detail shows it as formatted JSON in a code panel. Identical neighbours merge
  (×n); a run of 8 or more 信息 / 调试 rows of one source and type folds into a group; errors, warnings, findings and
  approvals never fold; a search, 只列匹配行 or a level filter opens every group.

### Tabs

- text 14/20 medium + count 12 mono; underline indicator; every tab label is ink (the selected one semibold).
- no pill tabs for primary navigation.

### Metric

- 20 px line icon (lucide) + label 12/16 ink-2, value 28 (32 from 1440) semibold tabular, hint 12 muted.
- a value that was not read shows a skeleton or 未读取, never 0; failed and severe counts carry color and their label.
- no decorative gradients behind numbers.

### Status

```text
glyph (14 px shape from StatusGlyph) + word + color
running ◐  queued ○  done ✓  failed ✕  partial ◧  blocked ⊘  attention ▲  paused ‖  active ●  neutral –
severity: ▲ 严重 / ▲ 高 (orange, weight differs), ▲ 中 (amber), – 低
```

Never a bare colored dot, never a tinted capsule, never dimmed by opacity (`check-visual.mjs` group G).

## 9. Iconography

Lucide, 16/18px, 1.75 stroke. One icon per action. No icon-only controls without tooltip.

## 10. Motion

```text
hover: 120 ms
expand/collapse: 180 ms
page transition: 220 ms
```

Honor `prefers-reduced-motion`.

## 11. Accessibility

- 4.5:1 text contrast.
- Visible focus on every control.
- Dialog focus trap and Escape close.
- Table headers are semantic.
- Do not rely on color alone for status.
- Touch targets >= 40px desktop, 44px mobile.

### Phase 10 additions

- Opening a menu, popover, model selector or notification panel moves focus to its first item (or the selected
  option); Escape and a choice return focus to the trigger. Dialogs skip hidden candidates for initial focus.
- A focused control must not be covered: sticky bars and the stage stack scroll a focused row out from under their real
  height. The check counts a control as covered when its centre is under another element.
- A visually hidden input inside a label shows its focus ring on the label (`label:has(> input.sr-only:focus-visible)`).
- Tab bars move with ← → Home End.
- Reduced motion: no loop and no animation or transition longer than 0.01 ms; the run strip pulse is off.
- Tables: a `DataTable` is a table at 1024 (or cards only when its container is narrower than the table) and record
  cards at 760 carrying the same values.
- Device counts use three words, never a bare 0 from an unread list: 未读取, 无权限, 未连接 (read, 0 devices).

### Visual rework (2026-11-30)

Decided with cz on 2026-11-30 (audit and plan: https://claude.ai/artifact/TksDGWw1zEKB6tVrfKc9hk). Token names are
kept, values change, hue is unchanged; names added for the new sizes.

- **Navigation rail** 248 px (collapsed 64): brand row 56, 新建评估 40, groups 工作区 (概览、项目、任务、证据、报告) and
  智能 (知识、Agent) titled 11/14 semibold muted, rows 44 with 20 px icons and 14/20 text, the current page a 3 px brand
  bar on brand-soft. The footer (devices, queue, collapse) follows the groups and sticks to the bottom only when the
  groups overflow. The version moved to the top bar (12 muted) and the phone drawer.
- **Top bar** shows only the parent breadcrumbs; the page title is the page header's.
- **Page header** 24/30 title, 14/20 ink-2 description, one primary and one optional secondary action on the right.
- **FilterBar** (`components/ui/FilterBar.tsx`): scope tabs with counts, search + at most three key filters + 更多筛选
  (popover; Escape closes and returns focus), group labels 12/16 semibold, active filters as removable chips with
  清除全部, result count and sort / view on the right. Shared by projects, tasks, reports, evidence and knowledge.
- **Pagination**: 第 x–y 条，共 n 条 · 每页 n · page numbers · 跳至; page-size options and storage keys unchanged.
- **Slow first read**: after 2 s the shell names what the page is still reading (正在读取：项目列表); it counts only the
  page's first reads (not polls or streams), goes away when they answer, and turns into one quiet line when part of
  the page is already shown.
- **Tokens added**: `--jz-text-nav` 14, `--jz-text-name` 15, `--jz-text-tiny` 11, `--jz-text-metric` 28/32,
  `--jz-sidebar-w` 248, `--jz-sidebar-collapsed` 64, `--jz-sidebar-brand-h` 56, `--jz-nav-row-h` 44,
  `--jz-nav-action-h` 40, `--jz-control-h-sm` 28, `--jz-control-h-lg` 40, `--jz-table-head-h` 36,
  `--jz-row-h-dense` 40 / `--jz-row-h` 56 / `--jz-row-h-lg` 64, `--jz-icon-sm/md/lg` 16/18/20, `--jz-glyph` 14.
  `ink-2` and `muted` are one step darker in light mode (and lighter in dark) so 12 px meta keeps AA.
- **Checks**: `app/scripts/check-visual.mjs` (F type, N rail, G glyphs, W row actions, SL slow reads).
