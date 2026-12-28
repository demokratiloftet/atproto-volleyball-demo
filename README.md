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
pnpm run up
curl http://127.0.0.1:2583/xrpc/_health
```

It creates the fixture accounts `alice.test`, `bob.test` and `carol.test` (password
`local-sandbox-only`). This app uses `alice.test` as the organiser. The sandbox also runs a
group host and makes the team "Mitt lag" shows: `riders.groups.test`, run by `alice.test`
(who may post), with `bob.test` as a member (who reads) and `carol.test` outside it. All data
is discarded when the sandbox restarts.

### 2. Configure

```sh
cp .env.example .env
```

```dotenv
# The sandbox's PDS and PLC. pnpm dev and pnpm seed forward the sandbox's localhost ports
# from the dev container to the host (scripts/ensure-sandbox-forwarders.sh).
PDS_URL=http://localhost:2583
PLC_URL=http://localhost:2582

# Repo that holds Oppslagstavle posts (context: "board").
ANNOUNCEMENTS_REPO=alice.test

# Repos that hold Kunnskapsbasen posts (context: "knowledge-base"), comma-separated.
KNOWLEDGE_REPOS=alice.test

# For pnpm seed: the account that plays the organiser. The fixture password is in the
# atproto-sandbox README.
PDS_IDENTIFIER=alice.test
PDS_APP_PASSWORD=

# Login: the dev server's address, and the "Dev-login" form for sandbox accounts.
APP_ORIGIN=http://127.0.0.1:5173
VITE_ALLOW_AT_LOGIN=true

# Mitt lag: the sandbox's group host. Each player sees the team they are on there.
GROUP_HOST=http://localhost:2600

# For pnpm seed: the team to make a message board in.
GROUP=riders.groups.test
```

### Example info cards in the PDS

```sh
pnpm seed
```

Writes the example info cards (`scripts/fixtures/infoCards.ts`) to the local PDS as the organiser, for
the context `nm-regionlag-volleyball-2027`. With `GROUP` set, it also makes the team's message
board in the group, where members read and admins post (`scripts/team-board.ts`). It only runs against a local PDS (`localhost`,
`127.0.0.1` or `host.docker.internal`), so made-up content cannot reach a real one. Each card has
a fixed record key from its title, so running it again updates the cards instead of adding more.
atproto-sandbox loses its records when it restarts, and its `pnpm run up` makes the team again.
Run `pnpm seed` here again afterwards, and log in again.

### 3. Run

```sh
pnpm install
pnpm dev          # API on :3000 and UI on :5173 (concurrently)
```

Open http://127.0.0.1:5173 and log in with "Dev-login" as `alice.test` or `bob.test`, using
the fixture password on the PDS's own page.

## Project layout

```
server/
  routes/     App-specific: which collections and accounts, record shapes, ordering.
  lib/        Reusable, with no volleyball terms: display names and handles.
  api.ts      JSON shapes the API returns. Types only, shared with the UI.
  app.ts      HTTP server and routes
  dev.ts      Development entry
  event.ts    Which event the app shows (its info card context). Shared with the UI.
  index.ts    Production entry
  pds.ts      PDS reachability check
src/
  App.tsx     Header, tabs and footer. Each tab is one feature folder below.
  board/      Oppslagstavle: announcements from the organiser (atproto-posts, server fetch)
  knowledge/  Kunnskapsbasen: feed of content from role models (atproto-posts, resolveProfiles)
  info/       Praktisk info: info cards from the PDS, through atproto-info
  team/       Mitt lag: the user's team group, its members and messages (Atmosphere Groups)
  user/       Who is logged in, in the header
  roles.ts    The roles a user can have; used by audience tags and info-card filtering
  ui/         Small building blocks shared by the tabs
  style.css   Global styles and colour variables. Component styles are *.module.css
              next to each component.
scripts/
  seed.ts     Writes example info cards and posts to a local PDS (pnpm seed)
  team-board.ts  Makes the team's message board in the group, as part of pnpm seed
  fixtures/   The example content seed.ts writes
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

- [`atproto-roles-client`](../atproto-roles-client) — will provide `hasRole()` for
  audience filtering; until then `InfoTab` passes `hasRole: () => false`, so only
  content for everyone is shown.

### Seeded data

The three built tabs all read from the local PDS. Run `pnpm seed` to write a
minimal set of info cards and posts so the app has something to render; re-run
after a sandbox restart.

The seeded content is made up and has no phone numbers or passwords,
even fake ones: info cards and posts are public records in a PDS, whoever the app shows them to.

### Installable and offline

The app can be added to a phone's home screen (`public/manifest.webmanifest`), and a service
worker (`src/sw/sw.ts`, built to `/sw.js`) keeps it usable without a connection: it serves the
last copy of the page, the board, Praktisk info and Kunnskapsbasen when the network fails. It
never stores the team (`/api/team`), and the stored data is deleted on logout. The service worker
is registered in production builds only, so to try it, run `pnpm build && pnpm start`.

The board updates every minute while it is open, and when the app comes back to the screen.

The icons in `public/icons/` are made from `icon.svg`. On macOS:

```sh
cd public/icons
sips -s format png icon.svg --out icon-512.png
sips -s format png -z 192 192 icon.svg --out icon-192.png
sips -s format png -z 180 180 icon.svg --out apple-touch-icon.png
```

### Theme

The app uses a [Designsystemet](https://designsystemet.no) theme: navy
`#000335` (`brand1`, the header), blue `#197ABC` (`accent`, buttons and links), the Inter font
and pill-shaped buttons. The colours are in `designsystemet.config.json`, and
`src/theme/customtheme.css` is generated from it. Do not edit the CSS by hand. Change the config,
then run:

```sh
npx @digdir/designsystemet@1.25.0
```

The app's own colours in `src/style.css` point at the theme's variables, so a new theme changes
the whole app.

## Scripts

```sh
pnpm dev           # API dev server
pnpm build         # production build
pnpm start         # run the production build
pnpm test          # node --test, all server/**/*.test.ts
pnpm typecheck     # frontend, server and scripts
pnpm seed          # write example info cards and posts to the local PDS
pnpm check         # format check, typecheck and tests (as in CI)
pnpm format        # format with Prettier
```

## License

MIT, see [LICENSE](LICENSE).
