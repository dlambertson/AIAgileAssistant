# AI Agile Assistant

A small full-stack Next.js app that turns messy input into structured Agile
artifacts using an LLM:

- **Backlog Assistant** — a rough product idea → a user story, acceptance criteria,
  and Priority/Effort badges.
- **Retro Assistant** — a rough sprint summary → What Went Well, What Didn't Go Well,
  and Action Items.

Portfolio project focused on being small, working, and explainable. See
[CLAUDE.md](./CLAUDE.md) for the fuller project log and architecture decisions.

## Why it's built this way

- **AI provider**: Gemini's free tier (`gemini-3.5-flash-lite`) — no billing account
  needed, so there's no realistic way to be charged. OpenAI is a secondary provider
  (used only if `OPENAI_API_KEY` is set and `GEMINI_API_KEY` isn't).
- **Deterministic fallback**: with no API key, both features fall back to a
  rule-based mock instead of failing, so the app is fully demoable with zero setup.
- **Fail visibly**: a real API key hitting its quota returns a clear error instead of
  silently falling back to the mock, so you always know if you're seeing real AI output.
- **Rule-based Priority/Effort**: computed with keyword heuristics, not the LLM — kept
  deterministic and separate from generation on purpose.
- **Per-IP rate limiting**: both API routes cap requests per IP to protect the free AI
  quota on a public, unauthenticated demo link — see `app/lib/rateLimit.ts`.

## Run locally

1. `npm install`
2. (Recommended) Get a free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey),
   copy `.env.example` to `.env.local`, and set `GEMINI_API_KEY`. Without a key, the
   app still runs and returns mock responses.
3. `npm run dev` → open [http://localhost:3000](http://localhost:3000)

Run the unit tests with `npm test` (Vitest).

## Project structure

```
app/
  page.tsx                    # Tabbed UI: Backlog Assistant / Retro Assistant
  lib/aiProvider.ts           # Shared Gemini/OpenAI client + JSON response parsing
  lib/backlogHeuristics.ts    # Backlog priority/effort scoring + mock generator (tested)
  lib/retroHeuristics.ts      # Retro mock generator (tested)
  lib/rateLimit.ts            # Per-IP rate limiting for both API routes (tested)
  api/generate/route.ts       # Backlog Assistant endpoint
  api/retro/route.ts          # Retro Assistant endpoint
```

## API

`POST /api/generate` — `{ "idea": "string" }` →
`{ "userStory", "acceptanceCriteria": [], "priority": "H|M|L", "effort": "S|M|L" }`

`POST /api/retro` — `{ "summary": "string" }` →
`{ "whatWentWell": [], "whatDidntGoWell": [], "actionItems": [] }`

## Scope

Out of scope for now: auth/login, chat-style UI, refinement/risk analysis, hosted
deployment. See [CLAUDE.md](./CLAUDE.md) for the reasoning and what's next.