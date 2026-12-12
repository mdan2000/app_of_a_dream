# Design System Mapping

**Builds on:** `mockups.md` and `interaction-spec.md`; the look (clean, no brand) comes from the wireframes (`ideation/rough-mockups/wireframes.md`). The library is shadcn/ui on Tailwind CSS (`refined-mockups-questions.md` Q1). shadcn/ui and Tailwind are free and open source, so no paid item is involved (project cost rule).

| UI element | shadcn/ui component | Used on |
|---|---|---|
| Text fields | `Input` + `Label` | S1, S3, S4, S5 |
| Buttons | `Button` (default, outline, ghost) | all |
| Option cards | `Card` | S2, S6 |
| Status card | `Card` + `Alert` | S5 |
| Errors | `Alert` (destructive variant, with icon) | S1, S3, S5, S7 |
| Progress | `Progress` | S3 |
| Channel choice | `RadioGroup` | S5 |
| Venue pick | `Select` | S7 |
| Code display | `Badge` (monospace) | S4 |
| Tickets (desktop) | `Table` | S7 |
| Tickets (mobile) | `Card` list | S7 |
| Language toggle | `ToggleGroup` | header |
| Loading | `Skeleton` | S5, S7 |
| Saved / copied toast | `Sonner` toast | S4, S5 |

## Tokens

- Default shadcn neutral theme, light mode only for the demo.
- Spacing on Tailwind's 4px scale; 16px page padding on phones, 24px on desktop.
- Type: system font stack; h1 `text-2xl`, h2 `text-lg`, body `text-base`.
- Status colours always come with an icon and text: success green with a check, error red with an alert icon.
