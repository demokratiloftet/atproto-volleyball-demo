# Security and maintenance

This is the pilot app for NM Regionlag Volleyball 2027. Tests use synthetic data. A passing audit is not a guarantee of security.

Do not commit secrets, credentials, personal data or production configuration.

## Reporting a vulnerability

Report suspected vulnerabilities privately to a repository maintainer. Do not include tokens, passwords, private keys or personal information in an issue or pull request.

## Keeping the repository safe

- Keep environment files, signing keys and databases out of Git and Docker build contexts.
- Run the README checks before merging. CI tests changes and scans the full Git history for secrets. Dependencies and GitHub Actions are checked weekly by Dependabot.
- Do not deploy the app for the pilot without first configuring and reviewing it. Replace defaults before deploying.

See the README for how to configure and run the app.

## Pilot deployment architecture

The pilot is a closed-group tournament app for NM Regionlag Volleyball 2027. Some users are minors, so the design minimises data exposure by default.

### Network isolation

- **PDS is not federated.** The compose file deliberately omits `PDS_CRAWLERS`, `PDS_BSKY_APP_VIEW_URL/DID` and `PDS_REPORT_SERVICE_URL/DID`. The server does not notify relays, does not register with AppViews, and is not reachable by jetstream consumers.
- **PDS is not publicly addressable.** No DNS record for `pds.*`; the service has no `ports:` mapping and is only reachable from the demo app over the internal Docker network (`http://pds:3000`).
- Only `volleyball.demokratiloftet.no` resolves publicly, served by Caddy with auto-TLS.

### Authentication and authorisation

- Idrettens ID (NIF OIDC) is the only login method. All `/api/*` routes require an authenticated session before the app touches the PDS.
- Session cookies use `Secure`, `HttpOnly`, `SameSite=Lax`, and over HTTPS the `__Host-` prefix. Session state lives in the encrypted `AuthStore` (SQLite + AES-256-GCM with HKDF-derived subkeys; master key from `AUTH_ENCRYPTION_KEY`).
- Team-scoped records (private groups, trainer-internal messages) are stored in AT Protocol Spaces so the PDS itself enforces access control — even an app-layer bug cannot leak Space contents.

### Secrets and host hardening

- Secrets live in `/opt/pilot/.env` with `chmod 600`, never in Git, never in the image. Compose references them via `${VAR}` interpolation.
- SSH is reachable only via Tailscale; the public `22/tcp` is closed. Hostinger-provided passwords are disabled in favour of key auth.
- UFW restricts inbound to `80/tcp`, `443/tcp` from the internet. `fail2ban` monitors SSH.

### Supply chain

- Images pinned by content digest (`ghcr.io/bluesky-social/pds@sha256:…`) or immutable SHA tag (`ghcr.io/demokratiloftet/atproto-volleyball-demo:sha-…`); never `:latest` in production.
- CI (see `.github/workflows/ci.yml`) pins GitHub Actions by commit SHA, scans Git history for secrets, runs `pnpm audit`, and runs `dependency-review-action` on pull requests.

### Data minimisation and GDPR

- No analytics, tracking pixels, or third-party JavaScript on the public surface.
- Logs do not include request bodies. PDS logs retain only connection metadata.
- The PDS keeps records private by virtue of isolation (above). Export and deletion flows should be documented separately before public launch.
