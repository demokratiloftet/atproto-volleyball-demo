# atproto-volleyball-demo

The pilot app for **NM Regionlag Volleyball 2027** (15–17 January 2027, Fjellhamarhallen)
and the reference implementation for the Demokratiløftet AT Protocol toolkit.

The app has two jobs:

1. **User-testing pilot.** Players, coaches and organisers use it during the tournament.
   We learn whether young athletes trust content from verified coaches and role models,
   in a chronological feed with no engagement ranking.
2. **Reference implementation.** Developers can read this repo to see how to assemble
   the toolkit libraries into an app.

Everything volleyball-shaped stays in this app; reusable building blocks belong in the toolkit.

## Run locally

Requires Node.js 24.17.x, pnpm 11.8.0 and Docker. The Demokratiløftet dev container
provides Node and pnpm.

### 1. Start the local PDS (on the host, not in the dev container)

The dev container has no Docker, so run [`atproto-sandbox`](../atproto-sandbox) on your machine:

```sh
cd atproto-sandbox
docker compose up -d --wait
curl http://127.0.0.1:2583/xrpc/_health
```

It creates the fixture accounts `organiser.test` and `issuer.test` (password
`local-sandbox-only`). All data is discarded when the sandbox restarts.

### 2. Configure

```sh
cp .env.example .env
```

```dotenv
# From the dev container, the host is host.docker.internal, not 127.0.0.1.
PDS_URL=http://host.docker.internal:2583
ANNOUNCEMENTS_REPO=organiser.test
```

### 3. Run

```sh
pnpm install
pnpm dev          # API server on :3000
pnpm exec vite    # in a second terminal: UI on :5173
```

Open http://localhost:5173. `pnpm dev` does not start Vite yet (inherited from
`atproto-starter`), so Vite runs in its own terminal for now.

## Project layout

```
server/
  routes/     App-specific: which collections and accounts, record shapes, ordering.
  api.ts      JSON shapes the API returns. Types only, shared with the UI.
  app.ts      HTTP server and routes
  dev.ts      Development entry
  index.ts    Production entry
  pds.ts      PDS reachability check
src/
  App.tsx     Header, tabs and footer. Each tab is one feature folder below.
  board/      Oppslagstavle: announcements from the organiser
  info/       Praktisk info: draws info cards it is given
  ui/         Small building blocks shared by the tabs
  style.css   Global styles and colour variables. Component styles are *.module.css
              next to each component.
docs/         Deployment notes (inherited from atproto-starter)
```

### Adding a tab

1. Make a folder in `src/` with the tab's component.
2. Add the tab to `TABS` in `src/App.tsx`, and render the component for it.
3. If it needs data, add a route in `server/routes/` and its response type in `server/api.ts`.
   The UI imports that type with `import type`, so a change on the server shows up as a
   type error in the UI.

### Where the toolkit comes in

The UI components only draw what they are given. Where the data comes from is decided in
`App.tsx` or in a hook, which is where toolkit libraries plug in. For example, `InfoPage` takes
`sections` as a prop; once [`atproto-info`](../atproto-info) is ready, its `useInfoForContext`
hook provides them.

## Scripts

```sh
pnpm dev           # API dev server
pnpm build         # production build
pnpm start         # run the production build
pnpm test          # node --test, all server/**/*.test.ts
pnpm typecheck     # frontend and server
pnpm check         # format check, typecheck and tests (as in CI)
pnpm format        # format with Prettier
```

## License

MIT, see [LICENSE](LICENSE).
