# Unit Dependencies

**Builds on:** `unit-of-work.md`, the component dependencies in `inception/domain-design/components.md`, and the decisions in `inception/domain-design/decisions.md`. This file describes topology only; build order and priorities are decided in Delivery Planning.

## Dependency DAG

- U2 u2-profile-agent depends on U1 (Identity, app shell, profile store)
- U3 u3-matching depends on U1 (Identity profiles, event bus, Venues interface stub)
- U4 u4-meetings depends on U1 (Identity, event bus, app shell)
- U5 u5-demo-data depends on U1 (Identity participant model, database schema)
- U6 u6-agent-gateway depends on U1 (shared database schema for participant and profile)
- U7 u7-notifications depends on U4 (invitation records) and U6 (agent delivery endpoint)

```mermaid
graph TD
  U2[u2-profile-agent] --> U1[u1-walking-skeleton]
  U3[u3-matching] --> U1
  U4[u4-meetings] --> U1
  U5[u5-demo-data] --> U1
  U6[u6-agent-gateway] --> U1
  U7[u7-notifications] --> U4
  U7 --> U6
```

<!-- Text fallback: U2, U3, U4, U5 and U6 each depend only on U1. U7 depends on U4 and U6. Arrows point from a unit to what it depends on. -->

## Integration Points

| Between | Mechanism | Fixed in |
|---|---|---|
| U2/U3/U4/U5/U6 ↔ U1 Identity | Typed module interface (web app); shared DB tables (U6) | Contract Design |
| U3 → U4 | In-process event "group formed" | Contract Design |
| U4 → U3 | In-process events "member released", "meeting cancelled", "meeting approved" | Contract Design |
| U3 → U4 Venues | Lookup "usable venue at or under cap in city" | Contract Design |
| U4 → U7 | Module call "deliver invitation copies" | Contract Design |
| U7 → U6 | HTTP "queue invitation for agent" | Contract Design |
| U5 → U1, U4 | Seed and reset of participants, venues and all owned tables | Contract Design |

## Parallel Development

- After U1: **U2, U3, U4, U5 and U6 have no edges between them.** Each can be built at the same time in its own copy of the project against U1 and the agreed contracts, using fakes for the others.
- U7 needs U4 and U6.

## Walking Skeleton

U1 is the first unit in the DAG and the integrated slice. It runs alone because it carries crude stubs for chat, matching, venue and invitation behind the interfaces the later units implement. Its check is sign in → profile → one round → approve → in-app invitation on the deployed demo environment.

```yaml
units:
  - name: u1-walking-skeleton
    kind: service
    depends_on: []
  - name: u2-profile-agent
    kind: service
    depends_on: [u1-walking-skeleton]
  - name: u3-matching
    kind: service
    depends_on: [u1-walking-skeleton]
  - name: u4-meetings
    kind: service
    depends_on: [u1-walking-skeleton]
  - name: u5-demo-data
    kind: service
    depends_on: [u1-walking-skeleton]
  - name: u6-agent-gateway
    kind: service
    depends_on: [u1-walking-skeleton]
  - name: u7-notifications
    kind: service
    depends_on: [u4-meetings, u6-agent-gateway]
```
