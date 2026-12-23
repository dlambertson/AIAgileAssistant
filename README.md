# AI Agile Assistant

A small full-stack Next.js app that turns messy input into structured Agile
artifacts using an LLM:

- **Backlog Assistant** — a rough product idea → a user story, acceptance criteria,
  and Priority/Effort badges.
- **Sprint Goal Assistant** — the backlog items planned for a sprint → one focused
  sprint goal.
- **Retro Assistant** — a rough sprint summary → What Went Well, What Didn't Go Well,
  and Action Items.

Portfolio project focused on being small, working, and explainable. See
[CLAUDE.md](./CLAUDE.md) for the fuller project log and architecture decisions.

## Why it's built this way

- **AI provider**: Gemini's free tier (`gemini-3.5-flash-lite`) — no billing account
  needed, so there's no realistic way to be charged. OpenAI is a secondary provider
  (used only if `OPENAI_API_KEY` is set and `GEMINI_API_KEY` isn't).
- **Deterministic fallback**: with no API key, every feature falls back to a
  rule-based mock instead of failing, so the app is fully demoable with zero setup.
- **Fail visibly**: a real API key hitting its quota returns a clear error instead of
  silently falling back to the mock, so you always know if you're seeing real AI output.
- **Rule-based Priority/Effort**: computed with keyword heuristics, not the LLM — kept
  deterministic and separate from generation on purpose.
- **Per-IP rate limiting**: all API routes cap requests per IP to protect the free AI
  quota on a public, unauthenticated demo link — see `app/lib/rateLimit.ts`.

## Run locally

1. `npm install`
2. (Recommended) Get a free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey),
   copy `.env.example` to `.env.local`, and set `GEMINI_API_KEY`. Without a key, the
   app still runs and returns mock responses.
3. `npm run dev` → open [http://localhost:3000](http://localhost:3000)

Run the tests with `npm test` (Vitest) and the type check with `npm run typecheck`.

## CI/CD

GitHub Actions runs the tests and type check on every pull request and on `main`
(`.github/workflows/ci.yml`). Vercel builds a preview of each branch and deploys `main`.
The tests use fake AI replies, so they need no API key.

## Project structure

```
app/
  page.tsx                    # Tabbed UI: Backlog / Sprint Goal / Retro Assistant
  lib/aiProvider.ts           # Shared Gemini/OpenAI client + JSON response parsing
  lib/backlogHeuristics.ts    # Backlog priority/effort scoring + mock generator (tested)
  lib/retroHeuristics.ts      # Retro mock generator (tested)
  lib/sprintGoalHeuristics.ts # Sprint goal mock generator (tested)
  lib/rateLimit.ts            # Per-IP rate limiting for all API routes (tested)
  api/routes.test.ts          # Tests for all three endpoints (AI calls faked)
  api/generate/route.ts       # Backlog Assistant endpoint
  api/sprint-goal/route.ts    # Sprint Goal Assistant endpoint
  api/retro/route.ts          # Retro Assistant endpoint
```

## Architecture

```mermaid
flowchart LR
    user([User]) --> ui["Web UI<br/>(React)"]

    subgraph server["Next.js server · rate-limited per IP"]
        gen["Backlog API"]
        goal["Sprint Goal API"]
        retro["Retro API"]
        ai["AI client"]
        rules["Rule-based logic<br/>Priority/Effort · mock output"]
    end

    subgraph external["External AI"]
        gemini["Gemini<br/>(primary)"]
        openai["OpenAI<br/>(optional)"]
    end

    ui --> gen & goal & retro
    gen & goal & retro --> ai
    gen & goal & retro --> rules
    ai --> gemini
    ai -.-> openai
```

Each API route checks the rate limit, validates input, and asks the AI client for
a result. Priority/Effort is always computed by rules, not the AI. If no API key is
configured, the routes return rule-based mock output instead, so the app works with
zero setup. API keys never leave the server.

### Request flow (Backlog Assistant)

```mermaid
sequenceDiagram
    actor User
    participant UI as Web UI
    participant API as Backlog API
    participant AI as AI client
    participant Gemini

    User->>UI: Enter idea, click Generate
    UI->>API: POST /api/generate
    API->>API: Check rate limit, validate input

    alt API key configured
        API->>AI: Request user story + criteria
        AI->>Gemini: Prompt
        Gemini-->>AI: JSON response
        AI-->>API: Parsed result
    else No API key
        API->>API: Build mock result
    end

    API->>API: Add Priority/Effort (rules)
    API-->>UI: Story, criteria, badges
    UI-->>User: Show results
```

### Request flow (Sprint Goal Assistant)

```mermaid
sequenceDiagram
    actor User
    participant UI as Web UI
    participant API as Sprint Goal API
    participant AI as AI client
    participant Gemini

    User->>UI: Enter planned backlog items, click Generate
    UI->>API: POST /api/sprint-goal
    API->>API: Check rate limit, validate input

    alt API key configured
        API->>AI: Request sprint goal
        AI->>Gemini: Prompt
        Gemini-->>AI: JSON response
        AI-->>API: Parsed result
    else No API key
        API->>API: Build mock result from backlog items
    end

    API-->>UI: Sprint goal
    UI-->>User: Show results
```

### Request flow (Retro Assistant)

```mermaid
sequenceDiagram
    actor User
    participant UI as Web UI
    participant API as Retro API
    participant AI as AI client
    participant Gemini

    User->>UI: Enter sprint summary, click Generate
    UI->>API: POST /api/retro
    API->>API: Check rate limit, validate input

    alt API key configured
        API->>AI: Request retro points
        AI->>Gemini: Prompt
        Gemini-->>AI: JSON response
        AI-->>API: Parsed result
    else No API key
        API->>API: Build mock result from summary
    end

    API-->>UI: Went well, didn't go well, action items
    UI-->>User: Show results
```

## API

`POST /api/generate` — `{ "idea": "string" }` →
`{ "userStory", "acceptanceCriteria": [], "priority": "H|M|L", "effort": "S|M|L" }`

`POST /api/sprint-goal` — `{ "backlogItems": "string" }` →
`{ "sprintGoal" }`

`POST /api/retro` — `{ "summary": "string" }` →
`{ "whatWentWell": [], "whatDidntGoWell": [], "actionItems": [] }`

## Scope

Out of scope for now: auth/login, chat-style UI, refinement/risk analysis, AWS
deployment. See [CLAUDE.md](./CLAUDE.md) for the reasoning and what's next.