# Application Design Directory

This directory holds the formal `sync-engine` (`1.2.0`) design specifications for **Communal Item Tracker**, derived from [design_document.md](../design_document.md) and [ui-mockup.pdf](../ui-mockup.pdf).

> **Manual Review Required**: Do not author, modify, or remove concepts, reactions, compositions, or type bindings here without explicit manual review and approval.

## Planned Structure

- `design/types.md` — concrete application types and concept instance bindings.
- `design/concepts/*.md` — independent concept specifications (e.g., `ItemTracking`, `UserData`, `StakePaying` refactored for `sync-engine` `1.2.0` concept independence and SSF syntax).
- `design/compositions/*.md` — reactions, views, formers, and endpoint declarations connecting the concepts.

## Current Status

Initialized in concept-free starter mode (`design: { version: 1, documents: [] }` in `generated.config.ts`) pending manual review of the `design_document.md` -> `sync-engine` `1.2.0` translation.
