# Refined Mockups (lean)

**Builds on:** the wireframes (`ideation/rough-mockups/wireframes.md`) and user flows (`ideation/rough-mockups/user-flow.md`), the stories (`inception/user-stories/stories.md`), the requirements (`inception/requirements-analysis/requirements.md`) and team practices (`inception/practices-discovery/team-practices.md`). Lean detail per `refined-mockups-questions.md` Q3: one layout per screen, a state table, and exact EN/ES copy. Components are from shadcn/ui on Tailwind (Q1). See `design-system-mapping.md`.

Layout rules: a centred column, max width 640px, for participant screens. The approver screen (S7) is a full-width table from 1024px and a card list below 768px. The header holds the app name on the left and an EN | ES toggle on the right on every screen.

---

## S1 Sign in (US1.1, US1.2)

```
+--------------------------------+
| Connect            [EN | ES]   |
+--------------------------------+
| Meet people you'll click with. |
| Your agent finds the group.    |
| Name  [______________________] |
| Email [______________________] |
| [        Continue        ]     |
| I approve meetings ->          |
+--------------------------------+
```
The approver link expands a Password field under Email, and the button reads "Sign in as approver".

| State | Behaviour | EN | ES |
|---|---|---|---|
| Default | Continue disabled until both fields are valid | Continue | Continuar |
| Loading | Button spinner | Signing in... | Entrando... |
| Invalid | Inline under the field | Enter a valid email, like ana@example.com | Introduce un email válido, como ana@example.com |
| Approver refused | Alert above the form | Not an approver account | Esta cuenta no es de aprobador |

## S2 Connect your agent (US2.1, US2.2, US2.3)

Three option Cards: Connect Muse, Connect Dots, Talk to our agent. The first two are hidden when the Muse/Dots setting is off.

| Copy | EN | ES |
|---|---|---|
| Title | How should we get to know you? | ¿Cómo quieres que te conozcamos? |
| Note | We only use what helps us find your group. | Solo usamos lo que nos ayuda a encontrar tu grupo. |

## S3 Chat with our agent (US2.1)

A message list (agent left, person right) with a Progress bar "Profile 3 of 5" at the top. The 5 parts are interests and goals, communication style, free time, budget and city, so the count is no longer the old "of 8". The input and Send button are pinned to the bottom.

| State | Behaviour | EN | ES |
|---|---|---|---|
| Typing | Three-dot indicator within 1 s | Typing... | Escribiendo... |
| Error | Inline alert above input; message kept | I lost the connection. Your answers are saved. Try again. | Perdí la conexión. Tus respuestas están guardadas. Inténtalo de nuevo. |
| Out of area | Agent message | The demo runs in Madrid, Barcelona, Valencia and Sevilla for now. | De momento la demo funciona en Madrid, Barcelona, Valencia y Sevilla. |
| Complete | Button appears | See what I learned | Ver lo que aprendí |

## S4 Connect Muse / Dots (US2.2)

Numbered steps, a read-only Input holding the server address with a Copy button, a one-time code in a large monospace Badge, and a status line (live region).

| State | EN | ES |
|---|---|---|
| Waiting | Waiting for your agent... | Esperando a tu agente... |
| Connected | Connected. Your agent shared your profile. | Conectado. Tu agente ha compartido tu perfil. |
| Invalid code (shown to the agent) | This code is invalid or expired. | Este código no es válido o ha caducado. |
| Fallback link | Talk to our agent instead | Hablar con nuestro agente |

## S5 Waiting: status + profile + channel (US3.1, US3.2, US7.1)

```
+--------------------------------+
| (status card)                  |
| We're finding your group.      |
+--------------------------------+
| What we learned about you      |
| Looking for ...         [Edit] |
| Style ...               [Edit] |
| Free time ...           [Edit] |
| Budget up to 15 EUR     [Edit] |
| City  Sevilla           [Edit] |
+--------------------------------+
| How should we invite you?      |
| (o) In the app ( ) Email       |
| ( ) Through my agent           |
+--------------------------------+
```

| Status | EN | ES |
|---|---|---|
| Waiting | We're finding your group. | Estamos buscando tu grupo. |
| Not placed | Not this round. We'll try again in the next one. | Esta vez no. Lo intentaremos en la siguiente ronda. |
| Invited | You're invited! See your meeting -> | ¡Estás invitado/a! Ver tu encuentro -> |
| Meeting cancelled | Your meeting was cancelled. We'll find you another group. | Tu encuentro se canceló. Te buscaremos otro grupo. |
| Saved / failed | Saved / Couldn't save. Try again. | Guardado / No se pudo guardar. Inténtalo de nuevo. |

Edits to budget, city or free time made while the person is in a pending group apply from the next round. The note reads "Changes apply from the next round." / "Los cambios se aplican desde la próxima ronda." "Through my agent" appears only for profiles that came from Muse/Dots.

## S6 Invitation (US6.1, US7.1)

A Card with the date and time, venue name and address, and host, followed by two Buttons. Group members are not shown.

| Copy | EN | ES |
|---|---|---|
| Title | You're invited! | ¡Estás invitado/a! |
| Accept | I'll be there | Allí estaré |
| Decline | Can't go | No puedo ir |
| After decline | Thanks for telling us. We'll find you another group. | Gracias por avisar. Te buscaremos otro grupo. |
| After accept | See you there! | ¡Nos vemos allí! |

## S7 Pending meetings (approver) (US4.1, US4.4, US5.1, US5.2)

```
+--------------------------------------------------------------+
| Approver                                       [EN | ES]     |
+--------------------------------------------------------------+
| City       Waiting  Placed/eligible  Coverage                |
| Madrid       4         38/42           90%   [Run a round]   |
| Sevilla      0         16/16          100%   [Run a round]   |
+--------------------------------------------------------------+
| Pending meetings (3)                                         |
| Madrid | 6 people | Tue 19:30 | cap 15 EUR                   |
|  Why: design + calm places                                   |
|  Venue [ choose...             v ]          [Approve]        |
+--------------------------------------------------------------+
```

| State | EN | ES |
|---|---|---|
| Empty | No meetings waiting. Matching runs automatically. | No hay encuentros pendientes. El emparejamiento es automático. |
| Approve disabled | Choose a venue | Elige un lugar |
| Approved | Approved. Invitations sent. | Aprobado. Invitaciones enviadas. |
| Round running | Running... | Ejecutando... |
| Error | Couldn't approve. Try again. | No se pudo aprobar. Inténtalo de nuevo. |

## Responsive Behaviour

| Breakpoint | Behaviour |
|---|---|
| < 768px | Single column; S7 tickets as cards; buttons full width, 44px tall |
| 768-1023px | Centred 640px column; S7 two-column cards |
| >= 1024px | S7 table layout; participant screens stay at 640px |
