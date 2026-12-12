# Delvo — Audit & Bug Register

Audit date: 2026-12-12 · Baseline: `main` @ `45d3cde`

Every later PR lists the IDs it closes. **Severity**: P0 = crash / security hole / data loss, P1 = broken feature or high risk, P2 = wrong behaviour or debt that will bite, P3 = polish.
**Phase**: 2 = server hardening · 3 = agent/backend v2 · 4 = redesign · 5 = performance · 1 = docs (this PR).

Line numbers refer to the baseline commit.

## Server — security & stability

| ID | Sev | Where | Finding | Phase |
|---|---|---|---|---|
| SRV-01 | P0 | `server/src/socket/index.js:41` | `message:send` destructures its payload outside `try`; a `null`/missing payload rejects an unhandled promise and Node exits. Any logged-in user can crash the server. | 2 |
| SRV-02 | P0 | `server/src/agent/tavilyTool.js:64` | Tavily client built at import; `@tavily/core` throws without `TAVILY_API_KEY`, so the server cannot boot (also breaks tests importing `index.js`). | 2 |
| SRV-03 | P0 | global | No rate limiting or per-user caps on login, register, `message:send` (≤4 LLM + ≤3 search calls each) or uploads (≤~940 embedding calls each). Cost and DoS exposure. | 2 |
| SRV-04 | P1 | `socket/index.js` | `content` has no max length (up to 1 MB Socket.IO default goes into the prompt and DB). | 2 |
| SRV-05 | P1 | global | No `unhandledRejection`/`uncaughtException` handlers, no graceful SIGTERM shutdown, no Mongo disconnect listeners. | 2 |
| SRV-06 | P1 | `middleware/auth.js:23`, `socket/index.js:24` | `jwt.verify` without `algorithms` pinning. | 2 |
| SRV-07 | P1 | `middleware/auth.js`, `socket/index.js` | Tokens of deleted users keep working until expiry (7 d); socket auth checked only at handshake. | 2 |
| SRV-08 | P2 | `routes/auth.js:36-38` | Account enumeration: register returns 409 for existing email; login skips bcrypt for unknown users (timing). | 2 |
| SRV-09 | P1 | `routes/auth.js:31`, `models/User.js:27,40` | Password policy is min 6 chars only; no max (bcryptjs silently truncates at 72 bytes); cost 10. | 2 |
| SRV-10 | P2 | `routes/auth.js:27,35,71` | Non-string `email`/`username`/`password` throw → 500 with leaked message. | 2 |
| SRV-11 | P2 | `routes/chats.js`, `routes/files.js`, socket | ObjectIds validated only on `DELETE /api/chats/:id`; elsewhere CastError → 500 / `agent:error` with Mongoose text. | 2 |
| SRV-12 | P2 | `routes/chats.js:119-123` | PATCH without `runValidators`: title 100-char limit not enforced; `rawPrompt` unbounded; `projectId` any type. | 2 |
| SRV-13 | P1 | `index.js:62` and all routes | 500 responses return `error.message` (E11000, CastError, Mistral errors leak to clients). | 2 |
| SRV-14 | P2 | `routes/auth.js:41,55` | Concurrent register with same email → E11000 → 500 instead of 409. | 2 |
| SRV-15 | P1 | `routes/files.js:13-35`, `services/fileProcessingService.js:62` | Upload type checked by extension only; no magic-byte sniffing; octet-stream falls back to UTF-8. No multer `files/fields/parts` limits. | 2 |
| SRV-16 | P2 | `routes/files.js`, `agent/docSearchTool.js:43` | `originalname` decoded as latin1 (garbled non-ASCII) and injected raw into the prompt (prompt-injection vector). | 2 |
| SRV-17 | P2 | `services/fileProcessingService.js:164` | `await fileRecord.save()` inside `catch` can throw and mask the original error. | 2 |
| SRV-18 | P2 | `index.js` | No `helmet`, `x-powered-by` enabled, no `trust proxy`; `CLIENT_URL` defaults to localhost in production. | 2 |
| SRV-19 | P3 | `models/Chat.js:9`, `Message.js:18`, `FileChunk.js:15`, `UploadedFile.js` | Single-field indexes duplicated by compound ones; `UploadedFile.status` index never queried. | 2 |
| SRV-20 | P2 | `package.json` | `zod` and `jszip` used but undeclared; `socket.io-client` in runtime deps (tests only); no `engines`; `dotenv.config()` in 5 modules; `mammoth` imported twice. | 2 |

## Server — agent, RAG, data integrity

| ID | Sev | Where | Finding | Phase |
|---|---|---|---|---|
| AGT-01 | P1 | `agent/index.js:14` | Default model `codestral-latest` (code model) for a research assistant; `MISTRAL_MODEL` missing from `.env.example`. | 3 |
| AGT-02 | P1 | `agent/index.js:48` | No token streaming (`streaming: false`); the whole answer arrives in one event. | 3 |
| AGT-03 | P1 | agent + socket | No cancellation: no `AbortSignal`, no cancel event; client disconnect keeps LLM/Tavily calls running and billing. | 3 |
| AGT-04 | P1 | `tavilyTool.js:44`, `docSearchTool.js:43`, `agent/index.js:104-124` | Each tool call numbers its own sources from 1, but sources are concatenated into one list → `[n]` points at the wrong source whenever >1 tool call runs. No dedupe; uncited sources returned. | 3 |
| AGT-05 | P2 | `agent/index.js:194` | `usedSearch` true even when doc search found nothing; web vs doc search not distinguished. | 3 |
| AGT-06 | P2 | `ChatMistralAI`, embeddings, Tavily | No `timeout`/`maxRetries`; Tavily 0.0.2 has no timeout. Requests can stall for minutes. | 3 |
| AGT-07 | P2 | AgentExecutor | Hitting `maxIterations` (4) saves "Agent stopped due to max iterations." as the answer. | 3 |
| AGT-08 | P2 | `agent/index.js:80-89,146-160` | History is 10 messages with no token budget; `[n]` markers kept in history without their sources. | 3 |
| AGT-09 | P2 | `agent/index.js:16-26` | Prompt lacks current date, untrusted-content guardrails, output format and "not found" behaviour. | 3 |
| AGT-10 | P1 | `agent/index.js:152-158` | No per-chat lock: two concurrent sends cross-contaminate history and duplicate the question; replies can arrive out of order. | 3 |
| AGT-11 | P2 | socket handler | Deleting a chat mid-run saves an orphan assistant message, then `chat.save()` throws `DocumentNotFoundError` → `agent:error`. | 3 |
| AGT-12 | P2 | `langchain` 0.3 | Legacy `createToolCallingAgent` + `AgentExecutor`, `langchain/text_splitter`; Express 4 lacks async error handling. Upgrade to LangChain 1.x / Express 5. | 3 |
| RAG-01 | P1 | `services/embeddingService.js:82-85` | `FileChunk.find({chatId}).limit(500)` with no sort: chats with >500 chunks search an arbitrary subset; ~4 MB loaded per query; cosine in JS. | 3 |
| RAG-02 | P1 | `routes/files.js`, `fileProcessingService.js` | Ingestion runs inside the HTTP request (up to ~940 sequential embedding batches); proxy timeouts; memory pressure; chunks inserted after file/chat deletion become orphans. | 3 |
| RAG-03 | P2 | `routes/chats.js:147-166` | `/duplicate` copies messages but not files/chunks; delete cascade and duplicate are not atomic. | 3 |
| RAG-04 | P3 | `models/FileChunk.js` | `metadata.pageNumber` never populated. | 3 |
| AGT-13 | P1 | `socket/index.js:82` vs `client/src/pages/Chat.jsx:50` | Auto-title checks `'New Chat'` but the client creates `'New Research Chat'` → chats never get titled. | 3 |

## Tests

| ID | Sev | Where | Finding | Phase |
|---|---|---|---|---|
| TST-01 | P1 | `server/src/tests/*` | All suites need a live MongoDB and real keys; none hermetic. | 2 |
| TST-02 | P1 | `tests/e2eAudit.test.js:397-399` | Picked up by `node --test` but is a script needing a running server; `process.exit(1)`. | 2 |
| TST-03 | P2 | `tests/test*.js` | Four manual scripts not picked up by `node --test`; `testAuthAndChatRoutes.js` starts the real server on :5000. | 2 |
| TST-04 | P2 | `tests/missionA.test.js:270` | "PROVE ISOLATION" test never calls `searchFileChunks`; always passes. | 2 |
| TST-05 | P2 | — | No automated coverage of socket handlers, agent, or client. | 2–4 |

## Client — functional bugs

| ID | Sev | Where | Finding | Phase |
|---|---|---|---|---|
| CLI-01 | P1 | `client/src/pages/Chat.jsx:21-43` | `loadChats` depends on `activeChatId`: every chat switch refetches the list (skeleton flash) and re-subscribes all socket listeners in `ChatWindow`. | 4 |
| CLI-02 | P1 | `ChatWindow.jsx:168-190` | History fetch `setMessages(historical)` overwrites a `message:received` arriving mid-fetch. | 4 |
| CLI-03 | P1 | `ChatWindow.jsx:365` | Stop button only flips local state; server keeps running and reply still arrives. | 3+4 |
| CLI-04 | P2 | `ChatWindow.jsx` | Switching chats loses the previous chat's thinking state; reply not shown live. | 4 |
| CLI-05 | P2 | `ChatWindow.jsx:214` | `error` handler not filtered by `chatId`; errors appear in whichever chat is open. | 4 |
| CLI-06 | P2 | `ChatWindow.jsx:357` | Input disabled until the socket connects. | 4 |
| CLI-07 | P2 | `Chat.jsx:69,83-121` | Delete filters a stale closure list; rename/archive optimistic without rollback. | 4 |
| CLI-08 | P1 | `components/ui/streaming-text.tsx:108,228-230` | Fake typewriter (28 ms/word) over an already-complete answer (~28 s for 1,000 words); tokenizer drops `*`, `[`, `]` (breaks links, code, math) and adds spaces before punctuation. | 4 |
| CLI-09 | P2 | `streaming-text.tsx:282` | Heading words rendered `block` → one word per line. | 4 |
| CLI-10 | P2 | `streaming-text.tsx:236` | Unawaited `clipboard.writeText` (unhandled rejection) and uncleaned `setTimeout`. | 4 |
| CLI-11 | P3 | `streaming-text.tsx` | `followUps` rendered but never sent by server (dead feature). | 4 |
| CLI-12 | P1 | `Chat.jsx:129`, `ThemeContext.jsx:24-37` | Chat hard-coded `.chat-dark` so theme toggle does nothing there; OS theme listener unreachable. | 4 |
| CLI-13 | P1 | `index.css:6` | `@custom-variant dark` keyed to `.dark` but app sets `data-theme` → all shadcn `dark:` styles dead. | 4 |
| CLI-14 | P1 | `chat-input.jsx`, `index.css:104` | Send button `bg-primary` (near-black) on `#16171C` — near-invisible. | 4 |
| CLI-15 | P2 | `index.css:1125-1132` | `.chat-dark` redefines shadcn `--accent`/`--radius-*`. | 4 |
| CLI-16 | P2 | `App.jsx:17`, `ProtectedRoute.jsx:16` | `--bg-main` undefined → transparent fallback/spinner. | 4 |
| CLI-17 | P3 | `ChatWindow.jsx:363` | Garbled `�` in "Enter to send" hint. | 4 |
| CLI-18 | P2 | `PrimaryNav.jsx:62-79`, `AccountFooter.jsx:20-31,408`, `ProjectList.jsx:156`, `Sidebar.jsx:169,184`, `sidebarUtils.js:172-205` | Unbuilt features shown as real: advertised shortcuts with no handlers, Computer/Artifacts/Customize/Profile/Settings no-ops, fake spaces and recent searches, fake notification dot, drag-to-space logs only, archived chats unreachable. | 4 |
| CLI-19 | P2 | `Sidebar.jsx:83-97`, `CommandPalette.jsx:47-69` | Ctrl+K handled twice; palette listener rebinds every render. | 4 |
| CLI-20 | P2 | `AccountFooter.jsx:98-104,111` | Conditional hook in try/catch; hard-coded personal name as fallback user name. | 4 |
| CLI-21 | P2 | `components/ui/button.jsx:3`, `package.json` | `@radix-ui/react-slot` undeclared; `react-markdown` installed but unused; `shadcn` CLI in runtime deps. | 4 |
| CLI-22 | P2 | `api/client.js` | No 401 handling, expiry check or session refresh; JWT in `localStorage`. | 4 |
| CLI-23 | P2 | `news-result-card.jsx:24,52`, `streaming-text.tsx:178,394` | Source URLs put into `href` unvalidated; `#doc-…` anchors don't exist; every source domain sent to Google's favicon service. | 4 |
| CLI-24 | P3 | `Register.jsx:224,639` | Hidden test-only span; dead Privacy link. | 4 |
| CLI-25 | P3 | — | Dead files: `components/Sidebar.jsx` shim, `AuthBrandPanel.jsx`, `ui/chat-bubble.jsx`, `ui/message-loading.jsx`, `assets/hero.png`, `assets/react.svg`, `assets/vite.svg`, `public/icons.svg`; ~80 unused CSS selectors. | 4 |
| CLI-26 | P3 | oxlint | 13 warnings (8 `set-state-in-effect`, 4 `only-export-components`, 1 unused var `Chat.jsx:16`); no a11y lint plugin. | 4 |

## Accessibility & mobile

| ID | Sev | Where | Finding | Phase |
|---|---|---|---|---|
| A11Y-01 | P1 | `CommandPalette.jsx` | No focus trap/return, no listbox/option/activedescendant semantics, unlabelled input, recent items unreachable by arrows. | 4 |
| A11Y-02 | P1 | `ContextMenu.jsx`, `SessionGroup.jsx:567`, `ProjectList.jsx:172` | No focus management or arrow keys; menu nested inside `role="button"`. | 4 |
| A11Y-03 | P1 | `SessionGroup.jsx:619`, `ProjectList.jsx:223` | Row "…" triggers `opacity-0` until hover: invisible to keyboard, unreachable on touch. | 4 |
| A11Y-04 | P1 | `SidebarUpgradeModal.jsx`, `AccountFooter.jsx:352` | Modals lack `role="dialog"`, Escape, focus trap; unlabelled close button. | 4 |
| A11Y-05 | P2 | `SessionGroup.jsx:813`, `ProjectList.jsx` | Unlabelled inputs. | 4 |
| A11Y-06 | P2 | `Sidebar.jsx:111-121` | Mobile drawer: no Escape/focus trap; off-screen sidebar stays in tab order. | 4 |
| A11Y-07 | P3 | `Tooltip.jsx:612`, topbar | `aria-describedby` on wrapper not trigger; connection status colour-only. | 4 |
| MOB-01 | P1 | `index.css:1436-1541` | Topbar has no responsive rules; overflows at 375 px. | 4 |
| MOB-02 | P2 | `index.css:1098` | `100vh`/`100vw` layout breaks with mobile browser chrome. | 4 |
| MOB-03 | P2 | sidebar | Collapse toggle `hidden md:flex` (768) vs drawer breakpoint 880; saved collapsed state yields a 64 px mobile drawer. | 4 |

## Design system

| ID | Sev | Where | Finding | Phase |
|---|---|---|---|---|
| DS-01 | P1 | `client/src/index.css` (4,783 lines) | Four stacked token systems (DESIGN tokens, shadcn oklch, `.chat-dark`, landing `--l-*`), ~117 unique hex values, duplicated rules (`.messages-scroll-area`, `.messages-stream`, `.chat-input-wrapper`), 9 `!important`. | 4 |
| DS-02 | P2 | `index.html:15`, `index.css:4,1172`, `chat-input.jsx:78` | Inter + Newsreader (Google, render-blocking) + all Geist subsets; chat mixes Inter and Geist; Lyon/SF named but never loaded. | 4–5 |
| DS-03 | P2 | `Login.jsx:271-401`, `Register.jsx:256-386` | Fake OAuth (ChatGPT, Google, GitHub, Apple, GitLab, Bitbucket) + disabled SAML/Passkey "Coming Soon" stacks. | 4 |
| DS-04 | P2 | `SidebarUpgradeModal.jsx:16,56-83` | Fake "$20/month, 14-day trial" modal with `alert('Redirecting to checkout...')` and non-existent features; off-system glossy styling. | 4 |
| DS-05 | P3 | sidebar, palette, streaming-text | Uppercase tracked labels; Sparkles as AI avatar/empty state. | 4 |

## Performance

| ID | Sev | Where | Finding | Phase |
|---|---|---|---|---|
| PERF-01 | P2 | build | One 130 KB CSS file shipped to every route (landing downloads chat + legal CSS). | 5 |
| PERF-02 | P2 | `streaming-text.tsx` | O(n²) re-render per tick; one `<span>` per word with `filter: blur()` animation. | 4–5 |
| PERF-03 | P2 | `AuthContext.jsx:116`, `ThemeContext.jsx:50`, `ChatWindow` | Context values not memoized; `MessageItem` not memoized (typing re-renders all messages). | 5 |
| PERF-04 | P3 | `landing/ink-garden.jsx` | Window-wide `pointermove` listener (otherwise well-optimized). | 5 |
| PERF-05 | P2 | server | No compression, no pagination for chat list/messages, `GET /api/chats/:id` returns all messages. | 5 |

## Documentation & content honesty

| ID | Sev | Where | Finding | Phase |
|---|---|---|---|---|
| DOC-01 | P1 | `Privacy.jsx:158-159,179-181,278-283,312,316,334,355,375-390,426-500` | Claims not backed by code: TLS 1.3, AES-256 at rest, 30-day deletion, 90-day log rotation, GDPR/CCPA export, RBAC/tenant segregation, HIPAA/SOC 2/ISO 27001, DPO, EU residency, SAML/Passkeys/OAuth tokens, cookies; "queries never forwarded" contradicted by favicon service. | 4 |
| DOC-02 | P1 | `Terms.jsx:183-196,184,309-312,355` | Claims passkeys/SAML/OAuth, password complexity, paid billing/cancellation, settings export; names a company and contact addresses that may not exist. | 4 |
| DOC-03 | P2 | `Landing.jsx:34,135`, `site.webmanifest:4` | "a citation on every claim" and "never used to train models" not enforced/verifiable. | 4 |
| DOC-04 | P2 | `README.md`, `ARCHITECTURE.md` | Stale stack (React 18, `codestral`), TLS/AES/SSO claims, missing upload/RAG architecture. | 1 |
