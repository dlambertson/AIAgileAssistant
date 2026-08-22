import { NextResponse } from "next/server";
import { getAIContent, extractJsonObject } from "../../lib/aiProvider";

export const runtime = "nodejs";

type GenerateResponse = {
  userStory: string;
  acceptanceCriteria: string[];
  // Lightweight planning signals for sprint grooming/backlog refinement.
  priority: "H" | "M" | "L";
  effort: "S" | "M" | "L";
};

function includesAny(haystack: string, needles: readonly string[]) {
  return needles.some((n) => haystack.includes(n));
}

function inferPriorityEffortFromIdea(idea: string): Pick<GenerateResponse, "priority" | "effort"> {
  // Deterministic heuristics keep results stable across calls during local development.
  const cleaned = idea.trim().replace(/\s+/g, " ");
  const text = cleaned.toLowerCase();

  const priorityScore =
    (includesAny(text, ["must", "urgent", "asap", "critical", "blocker", "p0", "sev1"]) ? 3 : 0) +
    (includesAny(text, ["login", "signup", "checkout", "payment", "purchase", "security", "permission", "role"]) ? 2 : 0) +
    (includesAny(text, ["bug", "broken", "can't", "cannot", "error", "crash", "down"]) ? 2 : 0) +
    (includesAny(text, ["export", "csv", "report", "analytics", "dashboard"]) ? 1 : 0) +
    (includesAny(text, ["nice to have", "could", "optional", "enhancement", "polish", "tweak"]) ? -2 : 0);

  const effortScore =
    (includesAny(text, ["integration", "sync", "migrate", "import", "workflow", "multi-step", "approval"]) ? 3 : 0) +
    (includesAny(text, ["permissions", "roles", "audit", "history", "notifications", "real-time"]) ? 2 : 0) +
    (includesAny(text, ["search", "filter", "sort", "export", "dashboard", "report"]) ? 2 : 0) +
    (includesAny(text, ["simple", "small", "quick", "minor", "copy", "text", "label", "ui"]) ? -1 : 0);

  const priority: GenerateResponse["priority"] = priorityScore >= 4 ? "H" : priorityScore <= 0 ? "L" : "M";
  const effort: GenerateResponse["effort"] = effortScore >= 5 ? "L" : effortScore <= 1 ? "S" : "M";
  return { priority, effort };
}

function mockResponse(idea: string): GenerateResponse {
  // Heuristics keep local development useful when no API key is configured.
  // We infer a plausible persona + requirement from the idea so the output reads like a real ticket.
  const cleaned = idea.trim().replace(/\s+/g, " ");
  const normalized = cleaned.toLowerCase();

  function pick<T>(items: readonly T[]): T {
    return items[Math.floor(Math.random() * items.length)];
  }

  const stopwords = new Set([
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "but",
    "by",
    "can",
    "could",
    "for",
    "from",
    "have",
    "help",
    "i",
    "in",
    "into",
    "is",
    "it",
    "my",
    "of",
    "on",
    "our",
    "so",
    "that",
    "the",
    "their",
    "they",
    "this",
    "to",
    "want",
    "we",
    "with",
    "you",
    "your"
  ]);

  function extractEntityLabel(text: string) {
    // Prefer a concrete "thing" to build the ticket around (customers, orders, tickets, etc.).
    const entityRules: Array<{ keywords: string[]; singular: string; plural: string }> = [
      { keywords: ["customer", "client", "account"], singular: "customer", plural: "customers" },
      { keywords: ["order", "checkout", "cart"], singular: "order", plural: "orders" },
      { keywords: ["ticket", "case", "helpdesk"], singular: "support ticket", plural: "support tickets" },
      { keywords: ["task", "todo", "work item"], singular: "task", plural: "tasks" },
      { keywords: ["project", "initiative"], singular: "project", plural: "projects" },
      { keywords: ["invoice", "bill", "payment"], singular: "invoice", plural: "invoices" },
      { keywords: ["appointment", "booking"], singular: "appointment", plural: "appointments" },
      { keywords: ["user", "member"], singular: "user", plural: "users" },
      { keywords: ["file", "document", "pdf"], singular: "document", plural: "documents" }
    ];

    const match = entityRules.find((r) => includesAny(text, r.keywords));
    return match ?? { singular: "item", plural: "items" };
  }

  function extractTopic(text: string): string {
    // Use a short phrase from the first sentence to keep the ticket context-aware.
    if (!text) return "the requested feature";
    const firstLine = text.split(/[\n.?!]/)[0] ?? text;
    const tokens = firstLine
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .filter((t) => !stopwords.has(t))
      .filter((t) => t.length >= 3)
      .slice(0, 6);

    if (tokens.length === 0) return "the requested feature";
    const phrase = tokens.join(" ");
    return phrase.length > 56 ? `${phrase.slice(0, 56).trim()}...` : phrase;
  }

  type Archetype =
    | "list_browse"
    | "search_filter"
    | "dashboard"
    | "create_edit"
    | "notifications"
    | "export"
    | "workflow";

  function inferArchetype(text: string): Archetype {
    // Choose one primary interaction pattern to keep acceptance criteria focused.
    if (includesAny(text, ["search", "filter", "find", "query"])) return "search_filter";
    if (includesAny(text, ["dashboard", "analytics", "report", "metrics", "kpi"])) return "dashboard";
    if (includesAny(text, ["export", "csv", "download"])) return "export";
    if (includesAny(text, ["notify", "notification", "alert", "remind"])) return "notifications";
    if (includesAny(text, ["create", "add", "edit", "update", "form"])) return "create_edit";
    if (includesAny(text, ["approve", "review", "workflow", "status", "stage"])) return "workflow";
    return "list_browse";
  }

  function inferPersona(text: string) {
    // Keep personas grounded in common enterprise roles (admin, agent, analyst, end user).
    const personaRules: Array<{ keywords: string[]; personas: string[] }> = [
      {
        keywords: ["admin", "settings", "permission", "role", "configuration"],
        personas: ["admin", "workspace admin", "team admin"]
      },
      {
        keywords: ["support", "ticket", "helpdesk", "cs", "customer support"],
        personas: ["customer support agent", "support team lead"]
      },
      {
        keywords: ["sales", "crm", "pipeline", "lead", "deal"],
        personas: ["sales rep", "sales operations analyst"]
      },
      {
        keywords: ["inventory", "warehouse", "shipment", "fulfillment"],
        personas: ["warehouse associate", "operations coordinator"]
      },
      {
        keywords: ["checkout", "payment", "cart", "ecommerce", "order"],
        personas: ["shopper", "store admin"]
      },
      {
        keywords: ["invoice", "billing", "expense", "finance"],
        personas: ["finance analyst", "billing specialist"]
      },
      {
        keywords: ["schedule", "appointment", "calendar", "booking"],
        personas: ["scheduler", "front desk coordinator"]
      },
      {
        keywords: ["backlog", "sprint", "scrum", "agile"],
        personas: ["project manager", "team lead", "scrum master"]
      }
    ];

    const match = personaRules.find((r) => includesAny(text, r.keywords));
    if (match) return pick(match.personas);

    return pick(["end user", "team member", "account manager", "operations analyst"]);
  }

  const entity = extractEntityLabel(normalized);
  const topic = extractTopic(cleaned);
  const archetype = inferArchetype(normalized);
  const persona = inferPersona(normalized);
  const surface = includesAny(normalized, ["sidebar", "drawer"])
    ? pick(["sidebar", "drawer"])
    : pick(["page", "view", "panel"]);

  // "Product thinking layer": infer intent + value so the story reads outcome-first.
  const intent = (() => {
    if (archetype === "search_filter") return `quickly find the right ${entity.singular}`;
    if (archetype === "dashboard") return "understand what needs attention at a glance";
    if (archetype === "export") return `share ${entity.plural} data outside the product`;
    if (archetype === "notifications") return "stay on top of important changes without constantly checking";
    if (archetype === "create_edit") return `capture ${entity.singular} details consistently`;
    if (archetype === "workflow") return `move ${entity.plural} through clear statuses`;
    return `review and act on ${entity.plural} efficiently`;
  })();

  const businessOutcome = pick([
    "reduce time spent on manual follow-up",
    "improve accuracy and consistency for downstream teams",
    "prevent missed handoffs and stalled work",
    "increase completion rates by removing friction"
  ]);

  const capability = (() => {
    // Convert the idea into a concrete requirement; avoid tool/process language in the ticket itself.
    const uiHint = includesAny(normalized, ["sidebar", "drawer"])
      ? `in a ${surface}`
      : "";

    const thing = entity.singular === "item" && topic !== "the requested feature" ? topic : entity.plural;
    // Avoid awkward phrasing like "search and filter <topic> in a sidebar" when <topic> already implies UI.
    const uiSuffix = uiHint && entity.singular !== "item" ? ` ${uiHint}` : "";

    if (archetype === "search_filter") {
      return pick([
        `search and filter ${thing}${uiSuffix} by key attributes (e.g., status, owner, date)`,
        `filter ${thing}${uiSuffix} and sort results so I can focus on what matters now`,
        `find ${thing}${uiSuffix} using keywords and advanced filters`
      ]);
    }
    if (archetype === "dashboard") {
      return pick([
        `see a dashboard summarizing ${thing} with clear KPIs and drill-down`,
        `view a dashboard that highlights trends and exceptions for ${thing}`,
        `track ${thing} health with a summary view and actionable breakdowns`
      ]);
    }
    if (archetype === "export") {
      return pick([
        `export ${thing} to CSV with the same filters applied as the on-screen view`,
        `download a CSV export of ${thing} for reporting and analysis`,
        `export ${thing} data for stakeholders who work outside the tool`
      ]);
    }
    if (archetype === "notifications") {
      return pick([
        `receive notifications when a ${entity.singular} changes status or I'm mentioned`,
        `get alerts for high-priority ${thing} without being spammed`,
        `control notification preferences for updates related to ${thing}`
      ]);
    }
    if (archetype === "create_edit") {
      return pick([
        `create and edit ${entity.singular} records with required fields and clear validation`,
        `update ${entity.singular} details with audit-friendly, consistent inputs`,
        `add new ${entity.singular} entries with guardrails to prevent incomplete data`
      ]);
    }
    if (archetype === "workflow") {
      return pick([
        `move ${entity.plural} through defined statuses with clear ownership`,
        `update ${entity.singular} status with guardrails that prevent invalid transitions`,
        `track ${entity.plural} progress across stages with visibility into blockers`
      ]);
    }

    return pick([
      `view and manage ${entity.plural}${uiSuffix} in a clear, scannable layout`,
      `see ${entity.plural}${uiSuffix} with the context I need to take the next action`,
      `work with ${entity.plural}${uiSuffix} efficiently without losing context`
    ]);
  })();

  const userStory = `As a ${persona}, I want to ${capability}, so that I can ${intent} and ${businessOutcome}.`;

  const commonCriteria = [
    // Happy path: confirms core value works end-to-end for typical usage.
    `Given there are existing ${entity.plural}, when the ${surface} loads, then I can see a list of ${entity.plural} with key fields (e.g., name, status, owner) and open a single ${entity.singular} for details.`,
    // Edge case: empty or no-match states are common in production and should be intentional.
    `Given no ${entity.plural} match the current filters, when results are displayed, then the UI should show an empty state with a clear next step (e.g., clear filters or create a new ${entity.singular}).`,
    // Failure case: users should not lose their place when something goes wrong.
    `Given the ${pick(["backend service", "data API"])} returns an error, when the list request fails, then the UI should show a non-blocking error message and allow retry without losing the user's current filters or scroll position.`,
    // UX/perf: keep it measurable and easy to validate during QA.
    `Given a typical dataset (up to 200 ${entity.plural}), when the list is opened, then initial content should render within 2 seconds and interactions remain responsive (no UI freeze).`
  ];

  const archetypeCriteria: Record<Archetype, string[]> = {
    list_browse: [
      `Given the list is visible, when I select a ${entity.singular}, then the selected state is clear and I can return to the same spot in the list after viewing details.`
    ],
    search_filter: [
      `Given I enter a search term, when I apply search, then results update to only ${entity.plural} that match and the applied filters are visible.`,
      `Given I clear the search term and filters, when the cleared state is applied, then the full ${entity.plural} list returns to the default sort.`
    ],
    dashboard: [
      `Given I'm on the dashboard, when KPI tiles are shown, then KPI values are clearly labeled and each KPI links to the underlying ${entity.plural} subset used to calculate it.`
    ],
    create_edit: [
      `Given I leave a required field blank, when I try to save a ${entity.singular}, then I see inline validation and the record is not saved.`,
      `Given I successfully save a ${entity.singular}, when I return to the ${entity.plural} list, then the updated values are immediately reflected without requiring a full page refresh.`
    ],
    notifications: [
      `Given I enable notifications for relevant events, when a watched ${entity.singular} changes status, then I receive one notification with a link back to the ${entity.singular}.`,
      `Given multiple updates occur within 5 minutes, when notifications are delivered, then they should be de-duplicated or bundled to avoid spamming the user.`
    ],
    export: [
      `Given I export ${entity.plural}, when the download completes, then the CSV includes a header row and matches the current filters and sort order.`,
      `Given an export is in progress, when I view the export action, then the UI indicates progress and prevents starting a second export until the first completes or is canceled.`
    ],
    workflow: [
      `Given a ${entity.singular} is in a status that cannot move forward, when I attempt an invalid transition, then I see a clear reason and the status remains unchanged.`
    ]
  };

  // Always include the fundamentals (happy path + edge + failure + UX/perf),
  // then optionally add one feature-specific criterion to keep tickets realistic.
  const extraPool = archetypeCriteria[archetype];
  const extra =
    extraPool.length > 0 && Math.random() < 0.8 ? pick(extraPool) : null;

  const criteria = extra ? [...commonCriteria, extra] : commonCriteria;

  const { priority, effort } = inferPriorityEffortFromIdea(cleaned);
  return { userStory, acceptanceCriteria: criteria, priority, effort };
}

const SYSTEM_PROMPT = [
  "You are an Agile product coach.",
  "Convert messy product ideas into a single Agile user story and 3-5 acceptance criteria.",
  "Return ONLY valid JSON with this shape:",
  '{ "userStory": "As a..., I want..., so that...", "acceptanceCriteria": ["...", "..."] }',
  "Acceptance criteria must be concise, testable statements."
].join("\n");

async function generateWithAI(idea: string): Promise<GenerateResponse> {
  const content = await getAIContent(SYSTEM_PROMPT, `Product idea:\n${idea}\n\nRespond with JSON only.`);
  if (!content) return mockResponse(idea);

  const parsed = extractJsonObject(content);
  return {
    userStory: String(parsed?.userStory || "").trim(),
    acceptanceCriteria: Array.isArray(parsed?.acceptanceCriteria)
      ? parsed.acceptanceCriteria.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 5)
      : [],
    // Priority/effort are inferred server-side so they remain available with real or mock AI.
    ...inferPriorityEffortFromIdea(idea)
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as { idea?: unknown } | null;
    const idea = typeof body?.idea === "string" ? body.idea.trim() : "";

    if (!idea) {
      return NextResponse.json(
        { error: "Missing required field: idea" },
        { status: 400 }
      );
    }

    const result = await generateWithAI(idea);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
