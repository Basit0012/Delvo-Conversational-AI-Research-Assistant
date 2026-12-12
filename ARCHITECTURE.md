# Delvo — Architecture

This document describes the code **as it is on `main`**. The target design (streaming, cancel, background ingestion, vector search) is specified in [`docs/SRS.md`](docs/SRS.md) §5 and §7. Known defects are tracked by ID in [`docs/AUDIT.md`](docs/AUDIT.md).

## 1. System overview

```mermaid
graph LR
    Browser["Browser<br/>React 19 SPA"] -->|"REST /api/* (Bearer JWT)"| Express["Express 4"]
    Browser <-->|"Socket.IO (auth.token)"| IO["Socket.IO 4"]
    Express --> Mongo[(MongoDB)]
    IO --> Agent["LangChain 0.3 agent"]
    Agent --> Mongo
    Agent -->|chat| Mistral["Mistral API"]
    Agent -->|web search| Tavily["Tavily API"]
    Express -->|"embeddings (uploads)"| Mistral
```

| Piece | Stack |
|---|---|
| Client | React 19, React Router 7, Vite 8, Tailwind CSS v4 + shadcn primitives, plain CSS (`src/index.css`), `socket.io-client`, Lucide icons, Geist / Inter / Newsreader fonts |
| Server | Node.js (ESM), Express 4, Socket.IO 4, Mongoose 8, `jsonwebtoken`, `bcryptjs`, `multer`, `pdf-parse`, `mammoth` |
| AI | `langchain` 0.3 (`createToolCallingAgent` + `AgentExecutor`), `@langchain/mistralai` (default model `codestral-latest`, embeddings `mistral-embed`), `@tavily/core` |
| Data | MongoDB: `users`, `chats`, `messages`, `uploadedfiles`, `filechunks` |

Default ports: client `5173`, server `5000` (see `.claude/launch.json`).

## 2. Repository map

```
client/
  index.html, vite.config.js, components.json, tsconfig.json, .oxlintrc.json
  public/                    favicons, site.webmanifest
  src/
    main.jsx, App.jsx        routes (lazy) + ThemeProvider > AuthProvider > BrowserRouter
    index.css                all styles and tokens
    api/client.js            fetch wrapper, JWT in localStorage (delvo_token)
    context/                 AuthContext, SocketContext, ThemeContext (+ useAuth, useSocket)
    pages/                   Landing, Login, Register, Chat, ChatRoute, Terms, Privacy
    components/
      ChatWindow.jsx         message list, socket listeners, composer
      ProtectedRoute.jsx, ThemeToggle.jsx, DelvoLogo.jsx
      landing/ink-garden.jsx hero canvas animation
      sidebar/               Sidebar, SidebarHeader, PrimaryNav, ProjectList, SessionGroup,
                             CommandPalette, ContextMenu, AccountFooter, Tooltip, UpgradeCard, ...
      ui/                    button, chat-input, streaming-text.tsx, news-result-card, search-status
    hooks/use-textarea-resize.js
    lib/utils.js             cn()
server/
  src/
    index.js                 Express app, CORS, routes, Socket.IO, Mongo connect, listen
    config/db.js, jwt.js     Mongo connection; JWT secret/expiry (throws if secret missing)
    middleware/auth.js       Bearer JWT guard for REST
    models/                  User, Chat, Message, UploadedFile, FileChunk
    routes/                  auth.js, chats.js, files.js
    socket/index.js          handshake auth, user rooms, message:send handler
    agent/                   index.js (agent + history), tavilyTool.js, docSearchTool.js
    services/                fileProcessingService.js (extract, chunk, embed), embeddingService.js (search)
    tests/                   *.test.js (node:test) + manual test*.js scripts
docs/
  SRS.md                     requirements (target state)
  AUDIT.md                   bug register
```

## 3. Interfaces

### 3.1 Client routes
| Path | Page | Access |
|---|---|---|
| `/` | Landing | public |
| `/login`, `/register` | Login, Register | public |
| `/terms`, `/privacy` | Terms, Privacy | public |
| `/chat` | ChatRoute → Chat (adds `SocketProvider`) | signed in |
| `*` | redirect to `/` | — |

### 3.2 REST (`/api`)
| Method & path | Auth | Notes |
|---|---|---|
| `GET /health` | — | |
| `POST /auth/register` | — | `{username, email, password}` → `{user, token}` |
| `POST /auth/login` | — | `{email, password}` → `{user, token}` |
| `GET /auth/me` | ✓ | |
| `POST /auth/social-login` | — | always `501 Not Implemented` |
| `POST /chats` · `GET /chats` | ✓ | create · list |
| `GET /chats/:id` | ✓ | chat + all messages |
| `PATCH /chats/:id` | ✓ | title, isArchived, rawPrompt, projectId |
| `POST /chats/:id/duplicate` | ✓ | copies messages (not files) |
| `DELETE /chats/:id` | ✓ | cascades messages, files, chunks |
| `POST /chats/:chatId/files` | ✓ | multipart, 15 MB, .pdf/.docx/.txt/.md; processed synchronously |
| `GET /chats/:chatId/files` | ✓ | |
| `DELETE /chats/:chatId/files/:fileId` | ✓ | removes chunks |

Every query is scoped to the signed-in user.

### 3.3 Socket.IO events
| Direction | Event | Payload |
|---|---|---|
| C→S | `message:send` | `{chatId, content}` |
| S→C | `message:received` | saved user message |
| S→C | `agent:thinking` | `{chatId}` |
| S→C | `message:response` | `{message, chatId}` — the whole answer at once (no token streaming) |
| S→C | `agent:error` | `{error, chatId}` |
| S→C | `error` | `{error}` (validation / ownership) |

The handshake JWT comes from `auth.token`, and each socket joins room `user:<id>`.

## 4. Flow of one turn

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (ChatWindow)
    participant S as Socket handler
    participant DB as MongoDB
    participant A as Agent (AgentExecutor)
    participant T as Tools
    participant M as Mistral

    C->>S: message:send {chatId, content}
    S->>DB: verify chat owner, save user message
    S-->>C: message:received, agent:thinking
    S->>A: runAgent({input, chatId})
    A->>DB: last 10 messages → history
    loop up to 4 iterations
        A->>M: prompt + history + tool schemas
        opt tool call
            A->>T: tavily_search(query) / search_uploaded_docs(query)
            T-->>A: numbered results; sources collected
        end
    end
    A-->>S: {reply, usedSearch, sources}
    S->>DB: save assistant message; set title if still "New Chat"
    S-->>C: message:response {message, chatId}
    Note over C: client reveals text word by word (typewriter effect)
```

## 5. Document upload and retrieval

1. `POST /api/chats/:chatId/files`: multer buffers the file in memory and checks its extension. Chat ownership is checked next.
2. Text extraction: `pdf-parse` for PDF, `mammoth` for DOCX, UTF-8 for TXT and MD.
3. `RecursiveCharacterTextSplitter` cuts the text into 1,200-character chunks with 200 of overlap.
4. `mistral-embed` embeds the chunks in batches of 16 (1,024 dimensions). The chunks and their vectors are stored in `filechunks`. Status goes on `uploadedfiles` (`processing` → `ready` / `failed`). All of this happens inside the HTTP request.
5. The `search_uploaded_docs` tool embeds the query and loads ≤ 500 chunks for the chat. It ranks them by cosine similarity in JavaScript (threshold 0.35) and returns the top 4.

## 6. Data model

```mermaid
erDiagram
    USER ||--o{ CHAT : owns
    CHAT ||--o{ MESSAGE : contains
    CHAT ||--o{ UPLOADEDFILE : has
    UPLOADEDFILE ||--o{ FILECHUNK : split_into
    USER { ObjectId _id; string username; string email "unique"; string password "bcrypt" }
    CHAT { ObjectId userId; string title "max 100"; string rawPrompt; string projectId; bool isArchived }
    MESSAGE { ObjectId chatId; string role; string content; bool usedSearch; array sources "title,url,snippet" }
    UPLOADEDFILE { ObjectId chatId; ObjectId userId; string fileName; string mimeType; number fileSize; string status; number chunkCount }
    FILECHUNK { ObjectId fileId; ObjectId chatId; string text; number[] embedding "1024"; number chunkIndex; object metadata }
```

## 7. Security model (current)

- Passwords are hashed with bcrypt (cost 10). The JWT is signed HS256 and lasts 7 days. The server refuses to start without `JWT_SECRET`.
- The client stores the JWT in `localStorage` and sends it as a Bearer header and in the socket handshake.
- REST routes and the socket handler scope every query by user ID.
- CORS allows one origin (`CLIENT_URL`).
- Not yet in place: rate limiting, security headers, schema validation, and caps on per-user API usage. See AUDIT `SRV-*`; these are fixed in Phase 2.
- Transport encryption (TLS) and encryption at rest depend on where Delvo is deployed. The app does not provide or enforce them itself.
- Prompts and documents are sent to Mistral, and search queries to Tavily, under those providers' data policies.
