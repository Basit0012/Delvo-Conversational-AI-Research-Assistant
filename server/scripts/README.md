# Manual scripts

These scripts talk to a real MongoDB and (for the agent/socket scripts) the live
Mistral and Tavily APIs, so they are **not** part of `npm test`. Run them by hand
from `server/` with a populated `.env`:

```sh
node scripts/testModels.js            # Mongoose models against MONGODB_URI
node scripts/testAuthAndChatRoutes.js # REST auth + chat routes on an in-process app
node scripts/testAgent.js             # agent routing (needs MISTRAL_API_KEY, TAVILY_API_KEY)
node scripts/testSocketAgent.js       # socket round trip through the real agent
node scripts/e2eAudit.js              # end-to-end audit against a running server on :5000
```

The hermetic test suite lives in `src/tests/` and runs with `npm test`.
