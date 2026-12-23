# AI Agile Assistant

## Purpose
Portfolio/learning project. Goals: get hands-on with modern AI-assisted dev workflows,
get back into coding after time in product ownership, and end up with a demonstrable
project that shows product + engineering + AI skills. Build small, working, and explainable
— not a half-finished "big system."

## Current State
- Next.js (App Router) + React + TypeScript, running locally at localhost:3000.
- Structure: `app/page.tsx` (tabbed UI), `app/api/generate/route.ts` (backlog),
  `app/api/sprint-goal/route.ts` (sprint goal), `app/api/retro/route.ts` (retro),
  `app/lib/aiProvider.ts` (shared Gemini/OpenAI client + JSON parsing),
  `app/lib/backlogHeuristics.ts` + `app/lib/sprintGoalHeuristics.ts` +
  `app/lib/retroHeuristics.ts` (pure scoring/mock logic, pulled out of the routes so it's
  unit-testable). Route files stay thin (just request handling + wiring) since Next.js
  route.ts only allows HTTP-method exports.
- Unit tests (Vitest, `npm test`) cover the five lib modules: priority/effort scoring,
  all three mock generators, JSON parsing/provider selection in `aiProvider.ts`, and the
  per-IP rate limit in `rateLimit.ts`. `app/api/routes.test.ts` covers the three routes with a
  faked AI call; add any new route to its shared table. No end-to-end tests yet — deferred as
  a future step, not needed at this size.
- CI: GitHub Actions (`.github/workflows/ci.yml`) runs `npm run typecheck` and `npm test` on
  every pull request and on `main`. Vercel does the builds and deploys.
- Three working flows, switchable via tabs on the single page:
  - Backlog Assistant: idea → User Story, Acceptance Criteria, Priority badge, Effort badge.
  - Sprint Goal Assistant: planned backlog items → one Sprint Goal (no success criteria:
    they repeated the items' own acceptance criteria). Kept to one sentence: the prompt asks
    for max 25 words, and `firstSentence()` cuts anything after the first sentence.
  - Retro Assistant: sprint summary → What Went Well, What Didn't Go Well, Action Items.
- Priority (H/M/L) and Effort (S/M/L) are rule-based (`inferPriorityEffortFromIdea()`),
  not AI-generated.
- Real AI is connected: Gemini free tier (`gemini-3.5-flash-lite`) via `GEMINI_API_KEY`
  in `.env.local`. No billing linked to the Google Cloud project, so usage cannot incur
  charges — requests just fail with a 429 past the free quota.
- Mock response path is used when no API key is set, for all flows. The backlog mock is
  deliberately sophisticated (infers persona, intent, business value; avoids meta/framing
  stories like "As a Product Owner, I want to translate an idea..."). The retro mock buckets
  sentences from the summary by sentiment keywords, so it stays grounded without a real call.
- An OpenAI code path also exists as a secondary provider (used only if `OPENAI_API_KEY`
  is set and `GEMINI_API_KEY` is not) but is unused/untested.
- All API routes are protected by a simple in-memory per-IP rate limit
  (`app/lib/rateLimit.ts`, 10 requests/minute/IP). It's approximate under serverless
  (each instance has separate memory) but blocks casual abuse of the free AI quota,
  which is the real risk on a public, unauthenticated demo link — not a data/secrets risk,
  since the API keys stay server-side and the app has no accounts or stored data.

## In Scope Now
1. **Backlog Assistant** — idea → user story + acceptance criteria + priority/effort. Built.
2. **Ceremony Assistant** — sprint retro (What Went Well / Didn't / Action Items) and
   sprint goal (planned items → goal). Built.

## AI Approach
- Decided: Gemini free tier over Ollama/paid APIs — no local model to run, easy to
  host later (a local Ollama model can't serve a hosted demo without its own server).
- When a free-tier quota is exhausted, fail visibly with a clear message
  ("AI usage limit reached, try again later") — no silent fallback to mock output.

## Architecture Decisions 
- Staying on Next.js (not pivoting to Lambda + API Gateway + S3). Keeps momentum on
  features; AWS deployment is a deferred milestone (likely Amplify or containerized),
  not dropped.

## Demo Hosting (separate from the AWS goal)
- Decided: Vercel, not Hatchable, for the live demo link. Reasoning: first-class
  Next.js support (zero-config deploy), auto-redeploy on `git push` (a real CI/CD
  signal), and env vars set in its dashboard rather than committed (secrets hygiene) —
  all more demonstrative of technical skill than Hatchable's zero-setup abstraction.
- Hatchable isn't ruled out generally — it's still a reasonable choice for a fast,
  zero-account throwaway demo in some future context — it just isn't the fit for this
  project's durable, linkable interview demo.
- This does NOT replace the AWS deployment goal, which stays a deferred milestone.

## Explicitly Out of Scope (for now)
- Auth/login
- Chat-style UI (current form-based "Generate" flow stays)
- Refinement/risk analysis features
- Over-engineered routing logic

## Dev Philosophy
- Start simple, progressively enhance.
- Keep lightweight, beginner-friendly comments in code — this is for learning, not
  just shipping.
- This file should stay short. Update it as real decisions get made rather than
  front-loading speculation.
- Whenever a change affects what README.md describes (setup steps, features, API
  shape, project structure, scope), update README.md in the same change. Keep it
  concise — a quick orientation for an interviewer/contributor, not a full spec.
- Before committing a significant change (new feature, new route/module, changed
  request flow or provider logic), check the Mermaid diagrams in README.md's
  Architecture section still match the code, and update them in the same commit.
  Keep them simple and high-level — written for someone who doesn't know the code.