# Communal Item Tracker

Shared household inventory and stake-based cost splitting built with `@mit-sdg/sync-engine`, Bun, Vue 3, and MongoDB.

## Prerequisites

- [Bun](https://bun.sh/) (`1.4.5`, matching `packageManager` in `package.json`)
- Containerized MongoDB (`podman` + `podman compose`, or a reachable `MongoDB 8.0` instance)

## Setup

1. Install backend and frontend dependencies:
   ```sh
   bun install
   bun install --cwd frontend
   ```
2. Create `.env` from `.env.example` (never commit `.env`):
   ```sh
   cp .env.example .env
   ```
3. Start MongoDB (on host with Podman):
   ```sh
   bun run db:up
   ```

## Running the Application

- **Development** (MongoDB + Bun backend on `127.0.0.1:3000` + Vite dev server on `http://localhost:5173`):
  ```sh
  bun run dev
  ```
- **Production preview** (builds `frontend/dist` and serves `/api/*`, `/health`, and SPA assets on `http://127.0.0.1:3000`):
  ```sh
  bun run preview
  ```

## Checks & Tests

- `bun run check:design` — form-check authored files in `design/`.
- `bun run generate` — regenerate `generated/` wire contracts and spec read-back.
- `bun run check` — verify concept specs, assembly, generated artifacts, and backend TypeScript (`tsc --noEmit`).
- `bun run test:memory` — run all `bun:test` unit and HTTP integration tests against an ephemeral `MongoMemoryServer` (no external DB required).
- `bun run test` — run tests against `MONGODB_URL` (`bun run db:up` first).
- `bun run --cwd frontend type-check` — typecheck Vue 3 frontend (`vue-tsc`).
- `bun run build` — build production frontend bundle (`vite build`).

## Design & Documentation

- [Design Document](design_document.md) (P1 problem framing, solution sketch, initial concept design, and user journey)
- [UI Mockup](ui-mockup.pdf)
- [Application Design Specs](design/types.md) (`design/concepts/*.md`, `design/compositions/*.md`)
