# Agent Canvas docs

This directory contains the project documentation.

- [Architecture](./architecture.md): system boundaries, runtime modes, and quality gates.
- [Using ACP agents](./ACP_AGENTS.md): onboard and configure external agents (Claude Code, Codex, Gemini CLI, Pi, OpenCode).
- [Development guide](./DEVELOPMENT.md)
- [Canvas Extensions manual testing](./CANVAS_EXTENSIONS_TESTING.md)
- [Self-hosting guide](./SELF_HOSTING.md)
- [Android app (APK)](./android.md): build the Capacitor Android shell, signing, and what a phone client can reach.
- [Integrating DefenseClaw](./DefenseClaw.md): run the DefenseClaw security governance layer alongside the Agent Server.
- [Testing matrix](./TESTING_MATRIX.md): release smoke-test coverage across installers, operating systems, and agents.
- [Feature verification map](../.agents/skills/verify-openhands/references/feature-map/README.md): every user-facing feature with entry points and rerunnable `control-openhands` recipes; start with the [verify-openhands skill](../.agents/skills/verify-openhands/SKILL.md) to launch and drive the real app.

# Documentation

This directory contains the Mintlify documentation site for the project.

## Prerequisites

- Node.js v20.17.0 or higher (LTS recommended)

## Install the CLI (one-time, global)

```bash
npm i -g mint
```

## Run the docs locally

From this `docs/` directory:

```bash
mint dev
```

Then open http://localhost:3000 (or the port Mint reports if 3000 is in use).

> The first run downloads the Mint preview framework (~90 MB) into `~/.mintlify/`.
> Subsequent runs start instantly from the local cache.

## More

- Mintlify docs: https://www.mintlify.com/docs
