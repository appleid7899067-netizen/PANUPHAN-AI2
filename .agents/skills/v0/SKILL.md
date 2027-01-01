---
name: v0
description: Drive the v0 Platform API (Vercel v0) from the agent - create chats, send prompts, poll generated versions, download generated files, and deploy them to Vercel. Use when the user wants to generate UI/code with v0, pull a v0 chat's files into this repo, or publish a v0 version to production.
triggers:
- v0
- v0 api
- v0 platform api
- generate ui with v0
- v0 chat
- v0 deploy
---

# v0 Platform API

Beta API ("Full stack vibe coding API"). Base URL: `https://api.v0.dev/v1`.
Machine-readable spec: `https://api.v0.dev/v1/openapi.json`.

## Authentication

Send the key as a bearer token in the `Authorization` header. Keys are created at
<https://v0.app/chat/settings/keys>.

```bash
curl -sS https://api.v0.dev/v1/user -H "Authorization: Bearer $V0_API_KEY"
```

Never write the key into a tracked file, a skill, a commit, or a log line. Read it from
the `V0_API_KEY` environment variable only. If a key is ever pasted into chat or a diff,
tell the user to rotate it at the settings URL above.

## Check quota before spending

The free plan has a small balance and a daily request cap, and every message costs money.

```bash
curl -sS https://api.v0.dev/v1/user/plan     -H "Authorization: Bearer $V0_API_KEY"
# {"plan":"v0-free","balance":{"remaining":0.72,"total":5}}

curl -sS https://api.v0.dev/v1/rate-limits   -H "Authorization: Bearer $V0_API_KEY"
# {"remaining":5,"limit":5,"dailyLimit":{"remaining":7,"limit":7}}
```

Read both before a batch of prompts, and stop instead of retrying when `remaining` is 0.

## Core workflow

1. **Create a chat** (this spends credits, so confirm the prompt with the user first).
   `message` is the only required field.

```bash
curl -sS -X POST https://api.v0.dev/v1/chats \
  -H "Authorization: Bearer $V0_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"message":"A Thai landing page for a product launch, dark theme"}'
```

Other accepted fields: `attachments`, `system`, `chatPrivacy`, `projectId`,
`modelConfiguration`, `responseMode`, `designSystemId`, `mcpServerIds`,
`attachedSkillIds`, `skills`, `metadata`.

2. **Poll the chat until the version settles.** Generation is asynchronous; the chat's
   `latestVersion.status` moves `pending` -> `completed` | `failed`.

```bash
curl -sS https://api.v0.dev/v1/chats/$CHAT_ID -H "Authorization: Bearer $V0_API_KEY" \
  | python3 -c 'import json,sys; v=json.load(sys.stdin)["latestVersion"]; print(v["id"], v["status"])'
```

Poll every 5-10 seconds with a bounded number of attempts. Do not hammer the endpoint.

3. **Send follow-up prompts** to the same chat.

```bash
curl -sS -X POST https://api.v0.dev/v1/chats/$CHAT_ID/messages \
  -H "Authorization: Bearer $V0_API_KEY" -H "Content-Type: application/json" \
  -d '{"message":"Make the hero section full-bleed"}'
```

4. **Download the generated files** into this repo.

```bash
curl -sSL "https://api.v0.dev/v1/chats/$CHAT_ID/versions/$VERSION_ID/download?format=zip&includeDefaultFiles=true" \
  -H "Authorization: Bearer $V0_API_KEY" -o /tmp/v0-version.zip
```

`format` is `zip` (default) or `tarball`; `includeDefaultFiles=true` adds `package.json`
and other scaffolding. Unzip into a scratch directory first and review the diff before
copying anything into the working tree - v0 output is generated, not reviewed.

5. **Deploy a version.** Requires `chatId` and `versionId`; `projectId` targets an existing
   Vercel project.

```bash
curl -sS -X POST https://api.v0.dev/v1/deployments \
  -H "Authorization: Bearer $V0_API_KEY" -H "Content-Type: application/json" \
  -d '{"chatId":"'$CHAT_ID'","versionId":"'$VERSION_ID'"}'
```

Then inspect it:

```bash
curl -sS https://api.v0.dev/v1/deployments/$DEPLOYMENT_ID        -H "Authorization: Bearer $V0_API_KEY"
curl -sS https://api.v0.dev/v1/deployments/$DEPLOYMENT_ID/logs   -H "Authorization: Bearer $V0_API_KEY"
curl -sS https://api.v0.dev/v1/deployments/$DEPLOYMENT_ID/errors -H "Authorization: Bearer $V0_API_KEY"
```

## Endpoint map

| Method | Path | Purpose |
|---|---|---|
| POST, GET | `/chats` | Create a chat / list chats (`limit`, `offset`, `isFavorite`, `vercelProjectId`, `branch`) |
| GET, DELETE, PATCH | `/chats/{chatId}` | Read, delete, or rename a chat |
| GET, POST | `/chats/{chatId}/messages` | List messages / send a prompt |
| POST | `/chats/{chatId}/messages/{messageId}/stop` | Stop a running generation |
| POST | `/chats/{chatId}/messages/{messageId}/resume` | Resume a stopped generation |
| POST | `/chats/{chatId}/fork` | Fork a chat |
| GET | `/chats/{chatId}/versions` | List versions |
| GET, PATCH | `/chats/{chatId}/versions/{versionId}` | Read a version / update it |
| GET | `/chats/{chatId}/versions/{versionId}/download` | Download files (`zip`/`tarball`) |
| POST | `/chats/{chatId}/versions/{versionId}/restore` | Restore an older version |
| GET, POST | `/deployments` | List deployments / deploy a version |
| GET, DELETE | `/deployments/{deploymentId}` | Deployment status / delete |
| GET, POST | `/projects`, `/projects/{projectId}` | Manage v0 projects |
| GET, POST, PATCH | `/projects/{projectId}/env-vars` | Manage project environment variables |
| GET, POST, PATCH, DELETE | `/hooks`, `/hooks/{hookId}` | Webhooks for chat/version events |
| GET, POST, PATCH, DELETE | `/mcp-servers` | Register MCP servers usable by chats |
| GET | `/rate-limits`, `/user`, `/user/plan`, `/reports/usage` | Quota and usage |

## Handling failures

- `401` - key missing, expired, or revoked. Do not retry; ask the user for a new key.
- `403` - the key's account cannot access that resource (wrong owner or plan).
- `429` - rate limited. Read `/rate-limits` for `reset`, then back off; do not loop.
- `5xx` - transient. Retry at most twice with exponential backoff.

## Working inside this repo

- Generated v0 output is TypeScript/React. Match the repo's existing conventions
  (`oxlint`, `prettier`, `tsc`) before committing anything pulled from a v0 version.
- Deploying this app is a separate concern from generating UI: use the `vercel` skill for
  deployment protection, env vars, and CLI flows.
- Never commit downloaded archives, `node_modules`, or build output from a v0 version.
