# Delvo — Software Requirements Specification

| | |
|---|---|
| Version | 1.0 (target state after the 2026-12 modernization) |
| Date | 2026-12-12 |
| Structure | IEEE 830 / ISO/IEC/IEEE 29148 |
| Related | [`AUDIT.md`](AUDIT.md) (bug register), [`../ARCHITECTURE.md`](../ARCHITECTURE.md) |

Requirement keywords follow RFC 2119: **must** = mandatory, **should** = expected unless justified, **may** = optional. Each requirement carries a status: **Current** (shipped and working), **Fix** (shipped but defective — see the AUDIT ID), or **New** (to build). Each lists the phase that delivers it.

---

## 1. Introduction

### 1.1 Purpose
This document specifies what Delvo must do and how well. It is the reference for the redesign, the backend and agent modernization, and acceptance testing. Developers, designers and reviewers are the intended readers.

### 1.2 Scope
Delvo is a web-based research assistant. A signed-in user asks a question in a chat. An AI agent decides whether to search the live web or the user's uploaded documents, then answers in streamed prose with numbered citations that link to their sources. Chats are saved and can be renamed, archived, duplicated and deleted.

Out of scope for v1.0: social and enterprise sign-in (OAuth, SAML, passkeys), billing and paid plans, teams and sharing, data export, native mobile apps, multiple languages.

### 1.3 Definitions
| Term | Meaning |
|---|---|
| Chat | A saved conversation owned by one user. |
| Turn | One user message and the assistant reply it produces. |
| Agent | The LLM loop that decides to call tools (web search, document search) and writes the answer. |
| Source | A web page or document chunk retrieved during a turn, shown as a numbered citation. |
| RAG | Retrieval-augmented generation: answering from chunks of the user's uploaded files. |
| Chunk | A ~1,200-character slice of an uploaded document with its embedding vector. |
| Space | A user-defined grouping of chats (currently client-only; see FR-CHAT-09). |

### 1.4 References
Mistral AI API, Tavily Search API, MongoDB / Atlas Vector Search, Socket.IO 4 protocol, WCAG 2.2, OWASP ASVS 4.0 (level 1).

---

## 2. Overall description

### 2.1 Product perspective
A single-page React app talks to one Node.js service over REST (JSON, bearer JWT) and Socket.IO (live turns). The service stores data in MongoDB and calls Mistral (chat and embeddings) and Tavily (web search). There is no other backend.

```
Browser (React SPA) ──REST /api/*──▶ Express ──▶ MongoDB
        ▲  │                          │
        │  └──Socket.IO──────────────▶ Agent ──▶ Mistral (chat, embed)
        └───── streamed events ◀──────┘        └─▶ Tavily (web search)
```

### 2.2 Product functions (summary)
1. Account registration, sign-in, sign-out.
2. Create, list, open, rename, archive, duplicate, delete chats.
3. Ask a question and receive a streamed, cited answer.
4. Stop an answer in progress; retry the last answer.
5. Upload documents to a chat and ask questions about them.
6. Search chats (command palette).
7. Light and dark themes; responsive layout from 360 px.
8. Public pages: landing, terms, privacy.

### 2.3 Users
| Class | Description | Needs |
|---|---|---|
| Visitor | Not signed in. | Understand the product, sign up, read the legal pages. |
| Researcher | Signed-in user; students, analysts, writers. | Fast, trustworthy answers with sources they can check; keep and revisit chats; question their own documents. |
| Operator | Person who deploys and runs Delvo. | Simple configuration, bounded API cost, logs, safe defaults. |

### 2.4 Operating environment
- Browsers: the last 2 versions of Chrome, Edge, Firefox and Safari (desktop and mobile).
- Server: Node.js ≥ 20 LTS, MongoDB ≥ 7 (Atlas required for native vector search).
- Client build: Vite; deployable as static files on any CDN.

### 2.5 Constraints
- C-1: The LLM provider is Mistral, and the web search provider is Tavily. Both are reached through LangChain 1.x.
- C-2: The server must run with only `MONGODB_URI`, `JWT_SECRET` and `MISTRAL_API_KEY` set. Web search is disabled when there is no `TAVILY_API_KEY`.
- C-3: All provider usage is billed per call, so per-user limits are mandatory (NFR-COST).
- C-4: No user content may be sent to any third party beyond Mistral and Tavily. That includes favicon services and analytics.

### 2.6 Assumptions and dependencies
- A-1: Mistral's API data policy governs model training on prompts. Delvo states this and makes no stronger claim.
- A-2: TLS is terminated by the hosting platform; the app must not claim specific TLS versions or at-rest encryption it doesn't control.

---

## 3. Functional requirements

### 3.1 Authentication (FR-AUTH)
| ID | Requirement | Status | Phase |
|---|---|---|---|
| FR-AUTH-01 | Users must register with username (3–30 chars), email and password. | Current | — |
| FR-AUTH-02 | Passwords must be 8–72 bytes and hashed with bcrypt cost ≥ 12. The UI must show the rule before submit. | Fix (SRV-09) | 2 |
| FR-AUTH-03 | Registration and login must return the same generic error for "account exists", "unknown email" and "wrong password", with similar response time. | Fix (SRV-08) | 2 |
| FR-AUTH-04 | Sessions use a signed HS256 JWT (7-day expiry). The server must pin the algorithm and reject tokens of deleted users. | Fix (SRV-06, SRV-07) | 2 |
| FR-AUTH-05 | On any 401 the client must clear the session and return to `/login`, keeping the intended destination. | Fix (CLI-22) | 4 |
| FR-AUTH-06 | The sign-in and sign-up pages must offer only methods that work. Social, SAML and passkey buttons must not appear until implemented. | Fix (DS-03) | 4 |
| FR-AUTH-07 | Sign-out must clear the token, disconnect the socket and return to `/`. | Current | — |

### 3.2 Chats (FR-CHAT)
| ID | Requirement | Status | Phase |
|---|---|---|---|
| FR-CHAT-01 | A user can create a chat. It starts untitled and receives an automatic short title (≤ 60 chars) after the first turn. | Fix (AGT-13) | 3 |
| FR-CHAT-02 | The sidebar lists the user's non-archived chats grouped by recency (Today, Yesterday, Previous 7 days, Older). The list must load once and update in place. | Fix (CLI-01) | 4 |
| FR-CHAT-03 | A user can rename a chat (1–100 chars). Failure must restore the old title and show an error. | Fix (CLI-07, SRV-12) | 2, 4 |
| FR-CHAT-04 | A user can archive and unarchive a chat, and view archived chats. | Fix (CLI-18) | 4 |
| FR-CHAT-05 | A user can delete a chat after confirming. All its messages, files and chunks must be deleted. | Current | — |
| FR-CHAT-06 | A user can duplicate a chat, including its messages and uploaded files. | Fix (RAG-03) | 3 |
| FR-CHAT-07 | Opening a chat shows its full history. Messages arriving while history loads must not be lost. | Fix (CLI-02) | 4 |
| FR-CHAT-08 | The command palette (Ctrl/⌘+K) searches chat titles and opens the result. It must be fully usable by keyboard. | Fix (CLI-19, A11Y-01) | 4 |
| FR-CHAT-09 | Spaces may be offered only if stored server-side and actually filter chats. Until then they must not be shown. | Fix (CLI-18) | 4 |
| FR-CHAT-10 | Chat list and message history must be paginated (cursor, 50 per page). | New (PERF-05) | 5 |
| FR-CHAT-11 | Users can access only their own chats, messages and files (all queries scoped by `userId`). | Current | — |

### 3.3 Conversation and agent (FR-AGENT)
| ID | Requirement | Status | Phase |
|---|---|---|---|
| FR-AGENT-01 | A user sends a message of 1–8,000 characters. Invalid payloads must be rejected with an error tied to the chat, and must never crash the server. | Fix (SRV-01, SRV-04) | 2 |
| FR-AGENT-02 | The answer must stream token by token (§5.3). First token target: p50 < 2.5 s without tools, < 6 s with a web search. | New (AGT-02) | 3 |
| FR-AGENT-03 | While working, the UI shows what the agent is doing (e.g. "Searching the web for …", "Reading 3 documents"). | New | 3, 4 |
| FR-AGENT-04 | The agent decides per turn whether to search the web, search the chat's documents, both, or neither. It must search the web for time-sensitive or factual-lookup questions. | Current | — |
| FR-AGENT-05 | Every source shown must be numbered once per turn across all tool calls. `[n]` in the text must refer to source n. Duplicate URLs must be merged. Only cited sources are kept. | Fix (AGT-04) | 3 |
| FR-AGENT-06 | The stored message records `usedWebSearch` and `usedDocs` separately. | Fix (AGT-05) | 3 |
| FR-AGENT-07 | The user can stop a turn. The server must abort the in-flight model and tool calls, and keep the partial answer marked as stopped. Disconnecting must also abort. | New (AGT-03, CLI-03) | 3, 4 |
| FR-AGENT-08 | The user can retry the last answer. | New | 4 |
| FR-AGENT-09 | One turn at a time per chat. A second send while one runs is rejected with a clear message. Different chats may run concurrently. | Fix (AGT-10) | 3 |
| FR-AGENT-10 | History sent to the model is chosen by token budget (default 6,000 tokens), newest first. | Fix (AGT-08) | 3 |
| FR-AGENT-11 | The system prompt must state today's date, treat retrieved web and document text as untrusted data, define the answer format (Markdown, citations), and tell the model to say when it can't find an answer. | Fix (AGT-09) | 3 |
| FR-AGENT-12 | Model calls must have a 60 s timeout and ≤ 2 retries; tool calls a 15 s timeout. On failure or on hitting the step limit, the user sees a readable error, never internal text. | Fix (AGT-06, AGT-07) | 3 |
| FR-AGENT-13 | The default chat model is `mistral-medium-latest`, configurable via `MISTRAL_MODEL`. | Fix (AGT-01) | 3 |
| FR-AGENT-14 | Deleting a chat during a turn aborts the turn without errors or orphan messages. | Fix (AGT-11) | 3 |

### 3.4 Documents (FR-RAG)
| ID | Requirement | Status | Phase |
|---|---|---|---|
| FR-RAG-01 | Users can upload PDF, DOCX, TXT and MD files (≤ 15 MB, one per request) to a chat. The type must be verified by content, not only by extension. | Fix (SRV-15) | 2 |
| FR-RAG-02 | Upload returns immediately (202). Text extraction, chunking and embedding run in the background, and status (`processing` → `ready` / `failed`) is pushed live (`file:status`). | Fix (RAG-02) | 3 |
| FR-RAG-03 | Search must cover all chunks of the chat's files. It uses Atlas `$vectorSearch` when `VECTOR_SEARCH=atlas`; otherwise a deterministic in-process fallback, which is limited to `MAX_CHUNKS_PER_CHAT` (documented). | Fix (RAG-01) | 3 |
| FR-RAG-04 | Per-user limits: files per chat (default 20) and total chunks (default 20,000). | New | 2, 3 |
| FR-RAG-05 | Document citations name the file (and page, for PDFs) and open a preview of the cited excerpt. | New (RAG-04) | 3, 4 |
| FR-RAG-06 | Users can list and delete a chat's files. Deleting removes the file's chunks, including any still being ingested. | Fix (RAG-02) | 3 |
| FR-RAG-07 | File names must be shown and sent to the model in their original Unicode spelling, and sanitized before reaching the prompt. | Fix (SRV-16) | 2 |

### 3.5 Interface (FR-UI)
| ID | Requirement | Status | Phase |
|---|---|---|---|
| FR-UI-01 | One design system: a single token set (color, type, space, radius, motion) for light and dark, used by every screen. | Fix (DS-01) | 4 |
| FR-UI-02 | Theme follows the OS until the user picks one. The choice applies to every screen, including chat. | Fix (CLI-12, CLI-13) | 4 |
| FR-UI-03 | Answers render as Markdown (headings, lists, tables, code with syntax highlighting, links), with citation chips that open a sources panel. | Fix (CLI-08, CLI-09) | 4 |
| FR-UI-04 | Message actions: copy (with confirmation), retry, show sources. Available as soon as the message completes, reachable by keyboard and touch. | Fix (CLI-10) | 4 |
| FR-UI-05 | Links in answers and sources must be `http(s)` only and open in a new tab with `rel="noopener noreferrer"`. | Fix (CLI-23) | 4 |
| FR-UI-06 | The composer: auto-growing textarea, Enter sends, Shift+Enter new line, attach file, Stop while running. Usable while the socket reconnects (queued until connected). | Fix (CLI-06, CLI-14) | 4 |
| FR-UI-07 | Only working features are shown. No placeholder items, fake shortcuts, fake notifications or fake pricing. | Fix (CLI-18, DS-04) | 4 |
| FR-UI-08 | Empty states: a new chat shows a short prompt and 3–4 example questions. Errors show what happened and what to do next. | New | 4 |
| FR-UI-09 | Landing, terms and privacy pages describe only what the product does (§6.4). | Fix (DOC-01..03) | 4 |

---

## 4. Non-functional requirements

### 4.1 Security (NFR-SEC)
| ID | Requirement | Phase |
|---|---|---|
| NFR-SEC-01 | All inputs (REST and socket) are validated with schemas. Invalid input returns 400 with a generic message. ObjectIds are validated before queries. | 2 |
| NFR-SEC-02 | Error responses must never include stack traces, driver messages or provider errors. Details are logged server-side with a request ID. | 2 |
| NFR-SEC-03 | Rate limits: auth 10 requests / 15 min per IP; messages 20 / min per user; uploads 10 / hour per user. All configurable. | 2 |
| NFR-SEC-04 | Security headers via `helmet`. `x-powered-by` off. CORS restricted to `CLIENT_URL`, which is required in production. | 2 |
| NFR-SEC-05 | Retrieved web and document text is wrapped as untrusted data in prompts. File names are sanitized. | 2, 3 |
| NFR-SEC-06 | The process must survive any malformed client message. Unhandled rejections are logged, never fatal. Graceful shutdown on SIGTERM. | 2 |
| NFR-SEC-07 | No secrets in the repo. `.env.example` lists every variable with a safe placeholder. | 2 |
| NFR-SEC-08 | Dependencies have no known high or critical advisories (`npm audit --omit=dev`) at release. | 2–5 |

### 4.2 Cost control (NFR-COST)
| ID | Requirement | Phase |
|---|---|---|
| NFR-COST-01 | Per-user daily caps on turns (default 200) and on embedded chunks (default 5,000). Reaching a cap returns a clear message. | 2 |
| NFR-COST-02 | At most 4 agent steps and 3 web searches per turn. | 3 |
| NFR-COST-03 | Aborted turns stop billing calls within 1 s. | 3 |

### 4.3 Performance (NFR-PERF)
| ID | Requirement | Phase |
|---|---|---|
| NFR-PERF-01 | Landing page on a mid-range mobile device over 4G: LCP < 2.0 s, CLS < 0.05, INP < 200 ms. Lighthouse performance ≥ 90. | 5 |
| NFR-PERF-02 | Initial JS for `/` < 150 KB gzip. CSS per route; no route loads another route's styles. | 5 |
| NFR-PERF-03 | Fonts: at most 2 families, self-hosted, subset, `font-display: swap`, with the primary face preloaded. | 5 |
| NFR-PERF-04 | Streaming render must stay at 60 fps on a 2,000-word answer (no per-word DOM nodes or animations). | 4 |
| NFR-PERF-05 | Typing in the composer must not re-render existing messages. | 5 |
| NFR-PERF-06 | REST p95 < 200 ms for list and read endpoints (excluding the model). Responses compressed. | 5 |

### 4.4 Accessibility (NFR-A11Y)
| ID | Requirement | Phase |
|---|---|---|
| NFR-A11Y-01 | Meets WCAG 2.2 AA on every screen. | 4 |
| NFR-A11Y-02 | Every action is reachable and operable by keyboard, with visible focus. Dialogs trap focus, close on Escape and return focus. Menus and listboxes use ARIA patterns. | 4 |
| NFR-A11Y-03 | Streaming answers are announced politely (`aria-live`), without announcing every token. | 4 |
| NFR-A11Y-04 | `prefers-reduced-motion` disables non-essential motion, including the landing animation. | 4 |
| NFR-A11Y-05 | No information is conveyed by color alone (e.g. connection status). | 4 |

### 4.5 Responsiveness (NFR-RESP)
| ID | Requirement | Phase |
|---|---|---|
| NFR-RESP-01 | Fully usable from 360 px wide. The sidebar becomes a drawer below 880 px. Layout uses dynamic viewport units. | 4 |
| NFR-RESP-02 | Every hover-revealed action also works on touch. | 4 |

### 4.6 Reliability and maintainability (NFR-REL)
| ID | Requirement | Phase |
|---|---|---|
| NFR-REL-01 | The socket reconnects automatically. A turn running during a reconnect delivers its final message on reconnect (fetched from history). | 3, 4 |
| NFR-REL-02 | `npm test` in `server/` runs offline (in-memory MongoDB, mocked providers) and covers auth, chats, files, the socket protocol and citation numbering. | 2, 3 |
| NFR-REL-03 | The client passes `oxlint` with zero warnings (including a11y rules) and builds without errors. | 4 |
| NFR-REL-04 | Structured logs (JSON in production) with a request or turn ID. | 2 |

---

## 5. External interfaces

### 5.1 User interface
Screens: Landing `/`, Login `/login`, Register `/register`, Chat `/chat` and `/chat/:chatId`, Terms `/terms`, Privacy `/privacy`. Unknown routes go to `/`. Visual rules live in `DESIGN.md` (Phase 4).

### 5.2 REST API (`/api`, JSON, `Authorization: Bearer <jwt>` unless public)
| Method & path | Auth | Purpose |
|---|---|---|
| `GET /health` | public | Liveness |
| `POST /auth/register` | public | `{username, email, password}` → `{token, user}` |
| `POST /auth/login` | public | `{email, password}` → `{token, user}` |
| `GET /auth/me` | user | Current user |
| `GET /chats?cursor=&archived=` | user | Paginated chat list |
| `POST /chats` | user | Create chat |
| `GET /chats/:id` | user | Chat metadata |
| `GET /chats/:id/messages?before=` | user | Paginated messages (new, Phase 5) |
| `PATCH /chats/:id` | user | `{title?, isArchived?}` |
| `POST /chats/:id/duplicate` | user | Duplicate with files |
| `DELETE /chats/:id` | user | Delete with cascade |
| `POST /chats/:chatId/files` | user | Multipart upload → 202 `{file}` |
| `GET /chats/:chatId/files` | user | List files and status |
| `DELETE /chats/:chatId/files/:fileId` | user | Delete file and chunks |

`POST /auth/social-login` is removed. Errors use `{error: {code, message}}` with HTTP 400, 401, 403, 404, 409, 413, 415 or 429; 500 is generic.

### 5.3 Socket.IO protocol (namespace `/`, handshake `auth.token`)
| Direction | Event | Payload |
|---|---|---|
| C→S | `message:send` | `{chatId, content, clientId}` |
| C→S | `message:cancel` | `{chatId}` |
| S→C | `message:received` | `{chatId, message, clientId}` (persisted user message) |
| S→C | `agent:status` | `{chatId, turnId, phase: 'thinking'│'searching_web'│'searching_docs'│'writing', detail?}` |
| S→C | `agent:token` | `{chatId, turnId, delta}` |
| S→C | `message:response` | `{chatId, turnId, message}` (persisted assistant message, final sources, `stopped?`) |
| S→C | `agent:error` | `{chatId, turnId?, code, message}` |
| S→C | `chat:updated` | `{chat}` (e.g. auto-title) |
| S→C | `file:status` | `{chatId, fileId, status, chunkCount?, error?}` |

The bare `error` and `agent:thinking` events are retired. `agent:status` replaces `agent:thinking`.

### 5.4 External services
Mistral: chat model (default `mistral-medium-latest`), embeddings `mistral-embed` (1,024 dimensions). Tavily: search with `max_results ≤ 5`. Both are called only from the server.

---

## 6. Data and content

### 6.1 Data model (MongoDB)
| Collection | Key fields | Indexes |
|---|---|---|
| `users` | `username` (3–30), `email` (unique, lower-case), `password` (bcrypt), timestamps | `email` unique |
| `chats` | `userId`, `title` (≤100, default empty until auto-titled), `isArchived`, timestamps | `{userId, isArchived, updatedAt:-1}` |
| `messages` | `chatId`, `role` (user/assistant), `content`, `sources[] {n, title, url, snippet, kind: web│doc, fileId?, page?}`, `usedWebSearch`, `usedDocs`, `stopped`, timestamps | `{chatId, createdAt}` |
| `uploadedfiles` | `chatId`, `userId`, `fileName`, `mimeType`, `fileSize`, `status`, `errorMessage`, `chunkCount` | `{chatId, uploadedAt}` |
| `filechunks` | `fileId`, `chatId`, `text`, `embedding[1024]`, `chunkIndex`, `metadata {fileName, page}` | `{chatId, fileId}`; Atlas vector index on `embedding` filtered by `chatId` |
| `usage` (new) | `userId`, `day`, `turns`, `chunks` | `{userId, day}` unique |

Removed fields: `chats.rawPrompt` and `chats.projectId`, unless spaces are built (FR-CHAT-09).

### 6.2 Retention
User data persists until the user deletes it. Deleting a chat removes its messages, files and chunks immediately. Account deletion (future) removes everything belonging to the user.

### 6.3 Configuration (server `.env`)
`PORT`, `NODE_ENV`, `CLIENT_URL` (required in production), `MONGODB_URI`, `JWT_SECRET` (≥ 32 chars), `JWT_EXPIRES_IN`, `MISTRAL_API_KEY`, `MISTRAL_MODEL`, `MISTRAL_TITLE_MODEL`, `TAVILY_API_KEY` (optional), `VECTOR_SEARCH` (`atlas`│`local`), `TRUST_PROXY`, rate-limit and cap variables (NFR-SEC-03, NFR-COST-01).

### 6.4 Content rules
Public copy must not claim certifications, encryption specifics, compliance regimes, company entities, contacts, pricing or sign-in methods that do not exist. The legal pages are templates and are marked as needing legal review before a public launch.

---

## 7. Target architecture (summary)

- **Client**: React 19, React Router 7, Vite, Tailwind v4 tokens (`@theme`), shadcn primitives for dialogs and menus, `react-markdown` + `remark-gfm` for answers. Socket state lives in one chat store (per-chat turn state, history, streaming buffer) instead of per-component listeners.
- **Server**: Express 5, Socket.IO 4, Mongoose 8, LangChain 1.x `createAgent` with `@langchain/mistralai`, a current `@tavily/core`, `zod` validation, `helmet`, `express-rate-limit`, pino logs. A turn runner owns a per-chat lock and an `AbortController`, and streams events (§5.3). An ingestion worker runs uploads in the background (in process; replaceable by a queue).
- **Data**: MongoDB, with Atlas Vector Search when available.

---

## 8. Acceptance criteria

A release meets this SRS when:
1. Every requirement marked Fix or New for the released phases passes its test (automated where marked in NFR-REL-02; otherwise manual in the PR).
2. Every AUDIT item for the released phases is closed or explicitly deferred with a reason.
3. Manual end-to-end check: register → new chat → web question (streams, correct `[n]`) → upload a PDF → document question (cites file and page) → Stop mid-answer (server log shows the abort) → rename, archive, unarchive, duplicate, delete → sign out. Done in light and dark, at 375 px and desktop, keyboard-only for the chat screen.
4. Malformed socket payloads (`null`, wrong types, 1 MB content) leave the server running.
5. Lighthouse (mobile) on `/`: performance ≥ 90, accessibility = 100.

## 9. Delivery phases

| Phase | Branch | Content |
|---|---|---|
| 1 | `docs/srs-audit` | This SRS, AUDIT.md, honest README and ARCHITECTURE |
| 2 | `fix/server-hardening` | NFR-SEC, NFR-COST-01, FR-AUTH-02..04, FR-AGENT-01, FR-RAG-01/07, hermetic tests |
| 3 | `feat/agent-v2` | LangChain 1.x, Express 5, streaming protocol, cancel, citations, background RAG, vector search, auto-title |
| 4 | `feat/redesign` | Single design system, all screens, a11y, mobile, honest content |
| 5 | `perf/optimize` | NFR-PERF, pagination, compression |
