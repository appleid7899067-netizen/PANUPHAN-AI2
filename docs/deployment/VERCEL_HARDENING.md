# Vercel deployment hardening

## Scope

This repository is deployed through Vercel using the React Router Vercel preset
and a custom npm install script. The production build was observed completing
successfully, but successful compilation alone does not prove that external
backend services, API credentials, WebSockets, or MCP connections work at
runtime.

## Changes in this branch

- Add GitHub Actions checks for pull requests and pushes to `main`.
- Pin CI to the Node.js and npm versions declared by the repository.
- Reuse `scripts/vercel-install.sh` so Git-based dependencies are normalized
  the same way as on Vercel.
- Run the TypeScript typecheck and production build before changes are merged.

## Known build warnings to address separately

The latest inspected Vercel build completed, but reported:

- Several client chunks exceed 500 kB after minification. The largest observed
  chunk was approximately 1.46 MB before gzip (452 kB gzip).
- Vite's native config loader warned about extensionless imports in
  `vite.config.ts`.
- `add-backend-modal.tsx` is both statically and dynamically imported, making
  that dynamic import ineffective.

These warnings are not treated as build failures because changing chunk
boundaries or config loading without running the full application test suite
could introduce runtime regressions. They should be resolved in focused
changes with bundle and browser verification.

## Production verification still required

Before considering a release fully verified, check the deployed application
against the actual production environment:

1. Confirm required Vercel environment variables exist for the Production
   environment; never commit their values.
2. Verify the configured backend API is reachable from the deployed origin.
3. Exercise login/session flows and one representative AI request.
4. Verify WebSocket upgrades and MCP connection flows where enabled.
5. Check browser console and Vercel runtime logs after the smoke test.

This workflow deliberately does not require production secrets and does not
deploy or modify production by itself. Vercel's existing Git integration can
create a Preview Deployment for the pull request.
