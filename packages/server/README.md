# @leaphy-robotics/help-server

Server for the EasyBloqs help robot, a patient teacher in a side panel. The browser never holds an AI key: every model request goes through this server. One runtime dependency (zod, to check requests); Node 24 runs the TypeScript directly.

## Run

```sh
pnpm install                 # at the repo root
pnpm dev:server              # from the repo root, or: pnpm --filter @leaphy-robotics/help-server dev
```

- **Mock mode** (no key needed): with no `MISTRAL_API_KEY` and `NODE_ENV` not `production`, or with `HELP_ROBOT_MOCK=1`, turns are answered from `src/mock.ts` and the model is never called. A startup log line says so. Edit the script in `mock.ts` to try UI states.
- **Real model**: copy `.env.example` to `.env`, set `MISTRAL_API_KEY`, start the server. A local `.env` is loaded with `process.loadEnvFile`. The key is never logged.
- Client dev: Vite proxies `/help-api` to `http://localhost:8787` (see `packages/client/vite.config.ts`) and `VITE_HELP_ROBOT_URL="/help-api"`.

Scripts: `start`, `dev` (watch), `test` (`node --test`), `check` (`tsc --noEmit`).

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `MISTRAL_API_KEY` | none | Mistral key. Without it: mock mode, or in production every turn answers `unavailable`. |
| `HELP_ROBOT_MODEL` | `zai-glm-5-3` | Model id (GLM-5.3 on the Mistral platform). |
| `HELP_ROBOT_REASONING` | `high` | How long the model thinks before answering: `low`, `high` or `max` (GLM-5.3 can't turn thinking off). |
| `HELP_ROBOT_MAX_TOKENS` | `6000` | Limit for thinking plus answer. Thinking counts towards it. |
| `MISTRAL_BASE_URL` | `https://api.mistral.ai/v1` | OpenAI-compatible base URL. |
| `PORT` | `8787` | Listen port. |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | Comma list of origins whose pages may ask for turns. Any other origin, or none, gets HTTP 403. |
| `HELP_ROBOT_MOCK` | unset | `1` = never call the model. |
| `RATE_LIMIT_SESSION` | `60` | Model calls per window per session id. One answer can take a few calls (a corrected snippet, a finished step). |
| `RATE_LIMIT_IP` | `1500` | Model calls per window per client IP (first `X-Forwarded-For` hop). A whole class usually shares one school IP, so this is sized for about 30 students at once. |
| `RATE_LIMIT_WINDOW_MS` | `300000` | Sliding window (5 minutes). |
| `NODE_ENV` | unset | `production` disables the automatic mock fallback. |

## Protocol in brief

The contract is `src/protocol.ts` (importable from the client as `import type {...} from "@leaphy-robotics/help-server/protocol"`).

- `GET /health` returns `{ok:true, mock:boolean}`.
- `POST /help/turn` takes a `TurnRequest` (`session`, `context`, `messages`) and answers with server-sent events, `data: {json}\n\n`, each a `TurnEvent`: `text` deltas, `tool_call`s, then `done` (or `error` with `rate_limited` / `unavailable`).
- The server never runs tools. Each complete tool call is forwarded; the client runs it and sends the result as a `role:"tool"` message in the next turn.
- Bad bodies get HTTP 400 `{code:"bad_request"}`; over the limit gets HTTP 429 `{code:"rate_limited"}` (both plain JSON, not SSE). Clients can never send a system message; the system prompt is built from `context` by `src/prompt.ts`.
- Responses carry `Cross-Origin-Resource-Policy: cross-origin` because the client page is served with COEP `require-corp`.
- One anonymous JSON log line per turn: hashed session, message count, tool names, plan progress, duration, error. No text, no IPs.

## Layout

`index.ts` http, `config.ts`, `validate.ts`, `ratelimit.ts`, `model.ts` (Mistral call, message mapping, stream parser), `sse.ts`, `mock.ts`, `log.ts`, `prompt.ts`, `tools.ts`.

## Deployment

Run `pnpm install --prod`, then `node src/index.ts` with `NODE_ENV=production`, `MISTRAL_API_KEY` and `ALLOWED_ORIGINS` set, behind a reverse proxy that does not buffer responses (the server sends `X-Accel-Buffering: no`) and sets `X-Forwarded-For`. Rate limits are in memory, so run a single instance or accept per-instance limits. Build the client with `VITE_HELP_ROBOT_URL` set to the public URL of this server.

## Notes on the Mistral API

- From the docs: `tool_choice` accepts `auto|none|any|required`; `parallel_tool_calls` defaults to true; tool results use `{role:"tool", name, tool_call_id, content}`; tool call `arguments` is a JSON string; `content` may be an array of typed chunks (including `thinking`, which we drop); the stream ends with `data: [DONE]`.
- The docs state no constraint on tool call ids, but Mistral's own ids are 9 characters (e.g. `D681PevKs`) and older API versions were reported to reject other shapes. We pass ids through unchanged, and generate 9-character ids ourselves when the model sends none, so keep client-made ids that way too.
- The docs describe streamed tool-call deltas only loosely. We assume the OpenAI style (`index`, arguments in pieces or whole) and also cope with a missing `index`.
- Mistral is strict about message order (tool results must follow the assistant message that made the calls). A `user` message directly after a `tool` message may be rejected by some models; untested.
