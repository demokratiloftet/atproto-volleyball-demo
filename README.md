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

It creates the fixture accounts `alice.test`, `bob.test` and `carol.test` (password
`local-sandbox-only`). This app uses `alice.test` as the organiser. All data is discarded
when the sandbox restarts.

### 2. Configure

```sh
cp .env.example .env
```

```dotenv
# From the dev container, the host is host.docker.internal, not 127.0.0.1.
PDS_URL=http://host.docker.internal:2583

# Repo that holds Oppslagstavle posts (context: "board").
ANNOUNCEMENTS_REPO=alice.test

# Repo that holds Kunnskapsbasen posts (context: "knowledge-base").
# Optional; leave unset to disable the knowledge-base read against real data.
KNOWLEDGE_REPO=rolemodels.test

# For pnpm seed: the account that plays the organiser. The fixture password is in the
# atproto-sandbox README.
PDS_IDENTIFIER=alice.test
PDS_APP_PASSWORD=
```

### Example info cards in the PDS

```sh
pnpm seed
```

Writes the example info cards (`scripts/fixtures/infoCards.ts`) to the local PDS as the organiser, for
the context `nm-regionlag-volleyball-2027`. It only runs against a local PDS (`localhost`,
`127.0.0.1` or `host.docker.internal`), so made-up content cannot reach a real one. Each card has
a fixed record key from its title, so running it again updates the cards instead of adding more.
atproto-sandbox loses its records when it restarts: run `pnpm seed` again afterwards.

### 3. Run

```sh
pnpm install
pnpm dev          # API on :3000 and UI on :5173 (concurrently)
```

Open http://localhost:5173.

## Project layout

```
server/
  routes/     App-specific: which collections and accounts, record shapes, ordering.
  api.ts      JSON shapes the API returns. Types only, shared with the UI.
  app.ts      HTTP server and routes
  dev.ts      Development entry
  event.ts    Which event the app shows (its info card context). Shared with the UI.
  index.ts    Production entry
  pds.ts      PDS reachability check
src/
  App.tsx     Header, tabs and footer. Each tab is one feature folder below.
  board/      Oppslagstavle: announcements from the organiser (atproto-posts, server fetch)
  knowledge/  Kunnskapsbasen: feed of content from role models (atproto-posts, usePosts hook)
  info/       Praktisk info: draws info cards it is given
  questions/  Spørsmål og svar (placeholder)
  team/       Mitt lag (placeholder)
  user/       Who is logged in, in the header (placeholder)
  demo/       Demo settings and example data. Temporary, see below.
  ui/         Small building blocks shared by the tabs
  style.css   Global styles and colour variables. Component styles are *.module.css
              next to each component.
public/       Static files served at the site root (example images, favicons).
scripts/
  seed.ts     Writes example info cards to a local PDS (pnpm seed)
  fixtures/   The example content seed.ts writes
docs/         Deployment notes (inherited from atproto-starter)
```

### Adding a tab

1. Make a folder in `src/` with the tab's component.
2. Add the tab to `ALL_TABS` in `src/App.tsx`, and render the component for it. Set
   `built: false` while it is a placeholder, so it is left out of production builds, and
   `exampleData: false` once it only shows real data, so the example data banner is hidden there.
3. If it needs data, add a route in `server/routes/` and its response type in `server/api.ts`.
   The UI imports that type with `import type`, so a change on the server shows up as a
   type error in the UI.

### Where the toolkit comes in

The UI components only draw what they are given. Where the data comes from is decided in
`App.tsx` or in a hook, which is where toolkit libraries plug in.

Current integrations:

- [`atproto-posts`](../atproto-posts) — Oppslagstavle and Kunnskapsbasen both read
  `no.demokratiloftet.post.message` records on the server (`listPosts`), filtered
  by `context` (`"board"` and `"knowledge-base"`). Kunnskapsbasen also uses
  `resolveProfiles` for display names and `resolveBlobUrl` for image URLs.
  See `server/routes/` and `src/knowledge/`.
- [`atproto-identity`](../atproto-identity) — OIDC login via Idrettens ID, DID provisioning.
- [`atproto-client`](../atproto-client) — thin AT Protocol RPC client used by the server.

Planned:

- [`atproto-info`](../atproto-info) — Praktisk info tab will switch from app-local sections
  to `useInfoForContext` once the package's client hook ships.
- [`atproto-roles-client`](../atproto-roles-client) — the demo-settings role picker in
  `src/demo/DemoContext.tsx` is a stand-in for `hasRole()` from this package.

### Demo settings and example data

So the design can be reviewed before the real data exists, the app shows placeholders: the
"Spørsmål og svar" and "Mitt lag" tabs, the user in the header, and made-up example content in
the tabs that have no real data yet. "Praktisk info" always shows the info cards in the PDS: run
`pnpm seed` to fill a local one. A dark bar at the bottom of the page lets you view the app as a role (publikum,
spiller, trener, dommer, arrangør), show a state (loading, error, empty), and turn the example
data off to see the real data.

All of this is in development only, or in a build made with `VITE_SHOW_PLACEHOLDERS=true`, for
example for a design review. A normal production build has none of it. The code is in
`src/demo/`: remove a piece when the real component replaces it, for example the role picker when
`atproto-roles-client` is in place.

The example data and the seeded info cards are made up and have no phone numbers or passwords,
even fake ones: info cards and posts are public records in a PDS, whoever the app shows them to.

## Scripts

```sh
pnpm dev           # API dev server
pnpm build         # production build
pnpm start         # run the production build
pnpm test          # node --test, all server/**/*.test.ts
pnpm typecheck     # frontend, server and scripts
pnpm seed          # write example info cards to the local PDS
pnpm check         # format check, typecheck and tests (as in CI)
pnpm format        # format with Prettier
```

## License

MIT, see [LICENSE](LICENSE).
