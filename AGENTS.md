# atproto-volleyball-demo

Instructions for AI agents and human contributors working in this repository.

## Scope

- This is the pilot app for NM Regionlag Volleyball 2027 and the reference implementation
  for the Demokratiløftet AT Protocol toolkit. See the [README](README.md).
- App-specific code (volleyball terms, collections, accounts, record shapes, ordering) lives in
  `server/routes/` and `src/`.
- Reusable code lives in `server/lib/`. It must not import from the rest of the app or use
  volleyball terms, so it can be extracted into a toolkit library later.
- No Profixio data. Match information lives in Profixio; the app links out.
- Content is chronological. Do not add engagement ranking or recommendation logic.

## Git and release

- Use the configured user Git identity. No co-author trailers, no push unless requested.
- Never force-push. Never skip hooks.

## Code style

- TypeScript, strict mode.
- ES modules.
- Prettier for format.

## Testing

- Unit tests with `node --test`, next to the code as `*.test.ts`.
- Synthetic fixtures only. No real credentials or personal data.
- Tests should pass out of the box without any external services. Mock `fetch` instead of
  calling a PDS.

## Security

- Never commit secrets, credentials, private keys or personal data.
- Never trust record shapes. Anyone can write to a collection, so check every record before
  using it.
- CI runs `.github/scripts/scan-secrets.sh` on every push.
- Keep local services on loopback. Public exposure is explicit, not a side effect.
- Report suspected vulnerabilities per [SECURITY.md](SECURITY.md).

## When in doubt

- Minimal change. One concern per PR.
- If something would be useful to other apps, put it in `server/lib/` and keep it generic.
