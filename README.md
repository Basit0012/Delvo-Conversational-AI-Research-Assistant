# Delvo — research assistant

Delvo answers research questions in a chat. An AI agent decides when to search the live web (Tavily) or the documents you upload to the chat, then writes an answer with numbered citations. Chats are saved per account.

> **Status:** under active modernization. See [`docs/SRS.md`](docs/SRS.md) for the requirements and target design, and [`docs/AUDIT.md`](docs/AUDIT.md) for the known-issues register being worked through phase by phase.

## What works today
- Email and password accounts (bcrypt hashing, JWT sessions)
- Chats: create, list, rename, archive, duplicate, delete
- Answers from Mistral, with web search through Tavily when the question needs current facts
- Upload PDF, DOCX, TXT or MD files to a chat and ask questions about them (Mistral embeddings)
- Light and dark landing pages; terms and privacy pages (templates — need legal review before a public launch)

## Not yet built
Social, SAML or passkey sign-in; billing; teams and sharing; data export; token-by-token streaming and a working Stop button (coming in Phase 3).

## Stack

| Layer | Technology |
|---|---|
| Client | React 19, React Router 7, Vite 8, Tailwind CSS v4, shadcn primitives, Socket.IO client |
| Server | Node.js (ESM), Express 4, Socket.IO 4, Mongoose 8, JWT, bcryptjs, multer |
| AI | LangChain 0.3, `@langchain/mistralai`, `@tavily/core`, `mistral-embed` |
| Database | MongoDB |

Architecture diagrams: [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Getting started

Prerequisites: Node.js 20+, MongoDB (local or Atlas), a [Mistral](https://console.mistral.ai/) API key, and optionally a [Tavily](https://tavily.com/) API key for web search.

```bash
git clone https://github.com/Basit0012/Delvo-Conversational-AI-Research-Assistant.git
cd Delvo-Conversational-AI-Research-Assistant
npm --prefix server install
npm --prefix client install
```

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`, then fill in:

```env
# server/.env
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb://localhost:27017/delvo
JWT_SECRET=<a long random string>
JWT_EXPIRES_IN=7d
MISTRAL_API_KEY=<your key>
MISTRAL_MODEL=mistral-medium-latest
TAVILY_API_KEY=<your key>
```

```env
# client/.env
VITE_API_URL=http://localhost:5000
```

Run both in separate terminals:

```bash
npm --prefix server run dev   # http://localhost:5000
npm --prefix client run dev   # http://localhost:5173
```

## Checks

```bash
npm --prefix server test      # node:test suites (currently need a running MongoDB; made offline in Phase 2)
npm --prefix client run lint  # oxlint
npm --prefix client run build
```

## License

MIT. The repository has no `LICENSE` file yet; add one before publishing.
