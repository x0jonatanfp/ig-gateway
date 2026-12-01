# AGENTS.md · ig-gateway

Guide for coding agents. What it is, how it is configured, how the MCP is registered and how it is deployed is in `README.md` (and `README.es.md`).

## What it is

Local gateway that publishes to Instagram through Meta's Graph API. A single exit point for all projects: it enforces the quota, the request limit and the publication log. It has three input adapters that share the same use cases: HTTP (`src/http/`), CLI (`src/cli/`) and an MCP server (`src/mcp/`). The MCP **does not** call the use cases: it is an HTTP client of the running service, so that the quota and the log live in one place.

**Publishing goes out at once.** There is no scheduling and no drafts; a published piece can only be removed with `DELETE /v1/media/:id`, which is itself irreversible. Treat both as production operations.

## Architecture

Hexagonal in `src/`, with dependencies pointing inwards:

- `domain/`: entities and ports (`Account.ts`, `MediaItem.ts`, `Publication.ts`, `PublicationError.ts`, `Quota.ts`, `ActiveHours.ts`, `Caption.ts`, `Collaboration.ts`, `Likes.ts`, `MediaDetail.ts`, `Insights.ts`, `Logger.ts`, `ports.ts`). Pure logic, no I/O and no config: `Logger.ts` is only the log port. `Insights.ts` holds the metric tables Meta documents per scope and the validators.
- `application/`: use cases that only talk to ports: `PublishMedia`, `PublishStory`, `CheckAccount`, `GetQuota`, `ListMedia`, `GetInsights`, `GetActiveHours`, `DiscoverAccount`, `ModerateComment`, `SearchAudio`, `DeleteMedia`, `ListStories`, `ListReplies`, `ReplyToComment`, `ListTags`, `GetMentionedMedia`, `GetMentionedComment`, `ReplyToMention`, `SearchHashtag`, `GetHashtag`, `ListHashtagMedia`, `ListRecentlySearchedHashtags`, `ListCollaborationInvites`, `RespondToCollaborationInvite`, `ListCollaborativeMedia`, `ListCollaborators`, `SetLike`, `GetMedia`, `ListMediaChildren`, `ListLiveMedia`, `GetAudio`, `SweepStaging`. `memory.ts` is an in-memory implementation for tests.
- `infrastructure/`: the only place that touches the network, the disk or Meta:
  - `graph/GraphClient.ts`: Graph API operations (publish, reads, moderation, deletion), with adaptive polling and retries. `graph/GraphTransport.ts`: the HTTP call to Meta, the call throttle and the error mapping; `GraphClient` only delegates `request` to it. `graph/GraphMentions.ts` (tags and mentions), `graph/GraphHashtags.ts`, `graph/GraphCollaboration.ts`, `graph/GraphLikes.ts`, `graph/GraphMedia.ts`, `graph/GraphAudio.ts` and `graph/GraphInsights.ts` receive that same `request` as a `GraphRequest`, so `GraphClient` keeps only the delegation.
  - `staging/DiskMediaStaging.ts`: temporary copies of the media.
  - `accounts/EnvAccountResolver.ts`: account registry per project.
  - `logging/JsonlPublicationLog.ts`, `Logger.ts` (winston plus `appLogger`) and `Redact.ts` (central redaction).
  - `config/InstallEnvFile.ts`.
- `http/app.ts` and `http/server.ts`: Express routes (`/health`, `/v1/publications`, `/v1/quota`, `/v1/media`, `GET`/`DELETE /v1/media/:id`, `/v1/media/:id/children`, `/v1/media/:id/collaborators`, `/v1/media/:id/insights`, `/v1/account/insights`, `/v1/live-media`, `/v1/media/:id/comments`, `/v1/stories`, `/v1/comments/:id/replies`, `/v1/accounts/check`, `/v1/discovery/:username`, `/v1/account/active-hours`, `/v1/audio`, `/v1/audio/:id`, `/v1/tags`, `/v1/mentions/media/:id`, `/v1/mentions/comment/:id`, `POST /v1/mentions`, `/v1/collaboration/invites` (GET and POST), `/v1/collaboration/media`, `POST`/`DELETE /v1/likes`, `/v1/hashtags/search`, `/v1/hashtags/recently-searched`, `/v1/hashtags/:id`, `/v1/hashtags/:id/media`...). Each route composes its use case.
- `cli/index.ts`: command-line subcommands over the same use cases.
- `mcp/`: MCP server with its own `domain/` (`ig-gateway-port.ts`, `actions.ts`, `preview.ts`, `media-rules.ts`, `server-instructions.ts`), `application/` (`publish-preview.ts`, `publish.ts`, `execute-instagram-action.ts`, `preview-registry.ts`...) and `infrastructure/config.ts`. It calls the service's HTTP.

Publishing flow: the use case validates the media and the caption → the quota → `GraphClient` creates the container, polls until `FINISHED` and calls `media_publish` → the publication is recorded in the JSONL log. In the MCP, `publish-preview` returns a `preview_id` and `publish` requires that same content.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm install` | Installs dependencies (`--frozen-lockfile` in the Makefile). |
| `pnpm build` | Typecheck and esbuild to `dist/` (CLI, HTTP and `dist/mcp/ig-mcp.mjs`). |
| `pnpm typecheck` | `tsc --noEmit`. |
| `pnpm test` / `test:coverage` / `test:watch` | Vitest. |
| `make deploy` | Depends on `release`: versioning and `git push --follow-tags`. Then build, syncs `dist/`, reinstalls production dependencies at the destination, and restarts the unit. **Uses `sudo` and publishes to the remote. Do not run it without an explicit order.** |
| `make restart` | Restarts the unit (`sudo`). |
| `make release` | Requires a clean tree, runs `commit-and-tag-version` and pushes. |

`-include local.mk` in the Makefile allows a local deployment configuration. `local.mk` is ignored by git: do not version it.

## How to test a change

- Tests in `*.test.ts` (26 files), with Vitest. The use cases are tested with `memory.ts` and doubles of the ports.
- To exercise publishing **without** calling `media_publish`, use dry-run mode: `IG_DRY_RUN` (see the README, development section). Never test real publications in the tests.
- Before accepting a change: `pnpm test && pnpm typecheck && pnpm build`.
- Every new action, validation or fixed bug comes with its test in the same change.

## Conventions

- TypeScript ESM (`"type": "module"`) with Express 5, winston and the MCP SDK. Code in English, class names in PascalCase, files in PascalCase in `application/` and `infrastructure/`.
- Meta's API rules live in `domain/` and in `mcp/domain/media-rules.ts`. Before changing them, check Meta's current documentation with the docs tool you have available.
- Version and `CHANGELOG.md`: `commit-and-tag-version` with `make release`. **Not edited by hand.**
- Environment configuration (`.env`, not versioned, based on `.env.example`). Meta tokens never go into the repo or into logs.

## Decisions and pitfalls

- **No scheduling.** `published=false` with `scheduled_publish_time` returns an error. Scheduling is the responsibility of each project (cron or queue), not of the gateway.
- **Deletion is irreversible.** `DELETE /{ig-media-id}` needs `instagram_manage_contents`; a carousel is deleted whole by the container id, never by a child. It is not retried and it is recorded as its own `media_deleted` event in the JSONL. In the MCP it requires `confirm: true`.
- **Stories are ephemeral.** `GET /{ig-user-id}/stories` only returns the last 24 h, omits `media_url` on videos with copyrighted audio and never includes Live Video. The API cannot add them to highlights.
- **Tags and mentions.** `/tags` ships only the `after` cursor, never `paging.next`: paging by `next` would silently return one page. `mentioned_media` and `mentioned_comment` expand the account node with `fields` and Meta drops the `@` from the caption. Answering goes through `POST /{ig-user-id}/mentions` (`media_id`, `message`, optional `comment_id`); stories cannot be read or answered by API. Mentions per caption are unverified: `Caption.MAX_MENTIONS` is 20 because Meta documents 20, but other sources say 3 and nobody has checked it against a real publication.
- **Hashtags: 30 unique every 7 days.** `ig_hashtag_search` needs the Instagram Public Content Access feature and `instagram_basic`; without the feature the error is `PERMISSION` and the message names it. Meta documents no code for the cap, so `SearchHashtag` asks `recently_searched_hashtags`: with the 30 slots full the failure becomes `RATE_LIMIT` with `retryable: false` and the slot count. A hashtag holds its slot 7 days from the first query: asking again neither spends a second one nor frees it, and `top_media`/`recent_media` count as a query, so one reached only by id occupies a slot too. Those edges repeat the same `after` cursor on every page, so the module dedupes by id and stops when a page adds nothing.
- **Collaboration and likes write on the real account.** Accepting or declining an invite is `POST /{ig-user-id}/collaboration_invites` with `media_id` and `accept`; Meta caps it at 50 answers a day and the piece stays the owner's. Likes are `POST`/`DELETE /{ig-user-id}/likes` with `media_id` or `comment_id` (never both), need `instagram_manage_engagement` and Meta blocks for an hour above 50 requests every 5 s. Without the permission the error is `PERMISSION`: do not retry.
- **Insights are validated before calling.** `domain/Insights.ts` keeps the tables Meta documents per scope (piece type and account). A piece is always `lifetime`; a breakdown needs `metric_type=total_value` on the account; demographic metrics need `timeframe`. Asking a piece for metrics costs one extra `getMedia` to learn its `mediaProductType`; the default path (no metrics) is unchanged and does not pay it.
- **Comment replies are their own endpoint.** `GET`/`POST /{ig-comment-id}/replies` list and create replies on a comment without changing what `reply_comment` (which comments on the piece) does. Meta does not accept replies to replies or to hidden comments.
- **Retries only before publishing.** The retries (0 s, 5 s, 20 s) cover only failures before `media_publish`. After publishing, it is never retried.
- **Meta downloads the staged media itself.** When that download fails, Meta answers subcode `2207003` with no container: `createMediaContainer` repeats that one piece (`IG_MEDIA_ATTEMPTS`, 6 by default; `IG_MEDIA_RETRY_DELAY_MS`, 2 s) and appends `?r=<attempt>` so the failure is not served from cache. It is a connection problem on Meta's side, not a bad file.
- **Container failure detail.** The container is polled with `status_code,status`; when `status_code` is `ERROR`, `status` is Meta's error subcode. It goes into the message and into `subcode`, so HTTP, CLI, MCP and the caller's `result.json` show why. Meanings live in `domain/ContainerStatus.ts` and cover only documented subcodes: do not invent causes Meta does not publish. Every failed publication is logged as a `publish_failed` event in the JSONL.
- **Verifying an unknown result.** If `media_publish` fails, the gateway checks the account: if the publication went out, it responds as published with `recovered: true`. Do not retry blindly.
- **App request limit.** It is different from the publishing quota (100 every 24 h). The gateway applies its own throttle (`IG_MAX_CALLS_PER_MINUTE`) and a quota cache (`IG_QUOTA_TTL_MS`).
- **Hashtag cap.** Lowered from 30 to 5 (commit `1f4bec7`), which is the real limit of the API.
- **Audio on reels.** `audioId`, `audioVolume` and `videoVolume` are reels-only and reach Meta as `audio_configuration` when the container is created (Audio API, 1-jun-2026). `audioName` is not music: it is the label of the video's own original audio. Searching (`GET /ig_audio`, use case `SearchAudio`) is read-only and attaches nothing by itself. Attaching audio to a real publication has not been verified yet.
- **Input errors.** An invalid input responds 400, not 500 (commit `cea7445`).
- **Structured logs.** Every publication carries a `correlationId` (`publish-<uuid>`) from before staging, shared by every line: `PublishMedia` generates it and it reaches `GraphClient` through `PublishRequest.correlationId`. Every HTTP request leaves exactly one line when it finishes (except `/health`); failures are written once, by the error handler, with the phase (`resolve`, `validate`, `quota`, `staging`, `publish`, `record`). Everything goes through `infrastructure/logging/Redact.ts`: never tokens, headers, URLs with query, caption text, bodies, local paths or the numeric account id. Container polls are `debug` (a reel can be polled dozens of times); the summary is `info`.
- **MCP without direct access.** Do not add an MCP call to a use case: it would break the single quota and log.
- **Domain dependency.** `domain/` does not import infrastructure; `application/` only imports from `domain/`. Keep it that way when adding code.

## Maintenance

- This file and the `README.md` are updated in the same change that makes them outdated.
- Only publishable content goes here: no local paths, machine ports, IPs, secret profiles or personal data.
