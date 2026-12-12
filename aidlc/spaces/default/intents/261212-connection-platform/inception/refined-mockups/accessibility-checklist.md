# Accessibility Checklist (best effort)

**Builds on:** the accessibility level set in the wireframes (`ideation/rough-mockups/wireframes.md`, best effort) and NFR8 in `inception/requirements-analysis/requirements.md`, applied to `mockups.md` and `interaction-spec.md`. shadcn/ui components are built on Radix and already handle keyboard and ARIA for Select, RadioGroup and ToggleGroup.

| Check | Screens | How |
|---|---|---|
| Every action reachable by keyboard | all | Native buttons and inputs; Radix primitives; no click-only divs |
| Visible focus | all | Keep shadcn focus rings; never `outline: none` |
| Every field has a visible label | S1, S3, S5, S7 | `Label` bound to each input; no placeholder-only fields |
| Status not by colour alone | S5, S7 | Icon + text with every success/error colour |
| Live updates announced | S3, S4, S5 | `aria-live="polite"` regions |
| Headings in order | all | One h1 per screen; h2 for sections and S7 tickets |
| Landmarks | all | `header`, `main`; S3 input in `footer` |
| Language declared | all | `lang` attribute switches with the EN/ES toggle |
| Touch targets | phone | Buttons at least 44px tall |
| Contrast | all | Default shadcn neutral theme meets 4.5:1 for text |

**Not in scope for the demo:** screen-reader testing, and zoom testing beyond 200%.
