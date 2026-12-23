"use client";

import { type CSSProperties, useMemo, useState } from "react";

type Mode = "backlog" | "sprintGoal" | "retro";

type Source = "ai" | "mock";

type BacklogResult = {
  kind: "backlog";
  userStory: string;
  acceptanceCriteria: string[];
  // Planning signals shown as badges to support quick grooming decisions.
  priority: "H" | "M" | "L";
  effort: "S" | "M" | "L";
  source: Source;
};

type RetroResult = {
  kind: "retro";
  whatWentWell: string[];
  whatDidntGoWell: string[];
  actionItems: string[];
  source: Source;
};

type SprintGoalResult = {
  kind: "sprintGoal";
  sprintGoal: string;
  successCriteria: string[];
  source: Source;
};

type Result = BacklogResult | SprintGoalResult | RetroResult;

// The text that differs between tabs, in tab order (follows a sprint: refine, plan, reflect).
const MODES: Record<Mode, { tab: string; description: string; inputLabel: string; placeholder: string }> = {
  backlog: {
    tab: "Backlog",
    description: "Paste a messy product idea and get an Agile user story plus acceptance criteria.",
    inputLabel: "Product idea",
    placeholder:
      "Example: I want an app that helps my team plan sprints, but our backlog is messy and requirements change..."
  },
  sprintGoal: {
    tab: "Sprint Goal",
    description: "Paste the backlog items planned for a sprint and get a focused sprint goal plus success criteria.",
    inputLabel: "Planned backlog items (one per line)",
    placeholder: "Example:\nGuest checkout\nApple Pay support\nOrder confirmation emails"
  },
  retro: {
    tab: "Retro",
    description: "Paste a rough sprint summary and get retro discussion points plus action items.",
    inputLabel: "Sprint summary",
    placeholder:
      "Example: We shipped the new checkout flow ahead of schedule, but the reporting API integration got blocked twice by unclear requirements and slipped a week..."
  }
};

export default function HomePage() {
  const [mode, setMode] = useState<Mode>("backlog");
  // Each tab keeps its own text, so switching tabs doesn't lose what was typed.
  const [inputs, setInputs] = useState<Record<Mode, string>>({ backlog: "", sprintGoal: "", retro: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const input = inputs[mode];
  const canGenerate = useMemo(() => input.trim().length > 0 && !loading, [input, loading]);

  function switchMode(next: Mode) {
    setMode(next);
    setResult(null);
    setError(null);
  }

  async function onGenerate() {
    setError(null);
    setResult(null);
    setLoading(true);

    try {
      if (mode === "backlog") {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idea: input })
        });

        const data = (await res.json().catch(() => null)) as any;
        if (!res.ok) throw new Error(data?.error || "Request failed.");

        setResult({
          kind: "backlog",
          userStory: String(data?.userStory || ""),
          acceptanceCriteria: Array.isArray(data?.acceptanceCriteria)
            ? data.acceptanceCriteria.map((x: unknown) => String(x))
            : [],
          priority: data?.priority === "H" || data?.priority === "M" || data?.priority === "L" ? data.priority : "M",
          effort: data?.effort === "S" || data?.effort === "M" || data?.effort === "L" ? data.effort : "M",
          source: data?.source === "ai" ? "ai" : "mock"
        });
      } else if (mode === "sprintGoal") {
        const res = await fetch("/api/sprint-goal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ backlogItems: input })
        });

        const data = (await res.json().catch(() => null)) as any;
        if (!res.ok) throw new Error(data?.error || "Request failed.");

        setResult({
          kind: "sprintGoal",
          sprintGoal: String(data?.sprintGoal || ""),
          successCriteria: Array.isArray(data?.successCriteria)
            ? data.successCriteria.map((x: unknown) => String(x))
            : [],
          source: data?.source === "ai" ? "ai" : "mock"
        });
      } else {
        const res = await fetch("/api/retro", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ summary: input })
        });

        const data = (await res.json().catch(() => null)) as any;
        if (!res.ok) throw new Error(data?.error || "Request failed.");

        setResult({
          kind: "retro",
          whatWentWell: Array.isArray(data?.whatWentWell) ? data.whatWentWell.map((x: unknown) => String(x)) : [],
          whatDidntGoWell: Array.isArray(data?.whatDidntGoWell)
            ? data.whatDidntGoWell.map((x: unknown) => String(x))
            : [],
          actionItems: Array.isArray(data?.actionItems) ? data.actionItems.map((x: unknown) => String(x)) : [],
          source: data?.source === "ai" ? "ai" : "mock"
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  const priorityBadgeStyle = useMemo<CSSProperties | null>(() => {
    if (!result || result.kind !== "backlog") return null;
    const base = styles.badge;
    if (result.priority === "H") return { ...base, ...styles.badgePriorityHigh };
    if (result.priority === "L") return { ...base, ...styles.badgePriorityLow };
    return { ...base, ...styles.badgePriorityMedium };
  }, [result]);

  return (
    <main style={styles.main}>
      <div style={styles.card}>
        <div style={styles.headerRow}>
          <div style={styles.brandRow}>
            <img src="/icon.png" alt="" style={styles.logo} />
            <h1 style={styles.h1}>AI Agile Assistant</h1>
          </div>
          {result ? (
            // Tells the viewer whether they're looking at a real AI call or the deterministic
            // fallback (only shown when no AI key is configured) — not an error state.
            <span
              style={result.source === "ai" ? { ...styles.badge, ...styles.statusLive } : { ...styles.badge, ...styles.statusMock }}
              aria-label="AI response source"
            >
              {result.source === "ai" ? "● Live AI response" : "● Placeholder response"}
            </span>
          ) : null}
        </div>

        <div style={styles.tabRow} role="tablist" aria-label="Assistant mode">
          {(Object.keys(MODES) as Mode[]).map((key) => (
            <button
              key={key}
              role="tab"
              aria-selected={mode === key}
              onClick={() => switchMode(key)}
              style={mode === key ? { ...styles.tab, ...styles.tabActive } : styles.tab}
            >
              {MODES[key].tab}
            </button>
          ))}
        </div>

        <p style={styles.p}>{MODES[mode].description}</p>

        <label style={styles.label} htmlFor="input">
          {MODES[mode].inputLabel}
        </label>
        <textarea
          id="input"
          value={input}
          onChange={(e) => setInputs({ ...inputs, [mode]: e.target.value })}
          placeholder={MODES[mode].placeholder}
          style={styles.textarea}
          rows={7}
        />

        <div style={styles.row}>
          <button onClick={onGenerate} disabled={!canGenerate} style={styles.button}>
            {loading ? "Generating..." : "Generate"}
          </button>
          <span style={styles.hint}>
            {loading ? "Waiting for the AI response..." : "Tip: be as specific as you can."}
          </span>
        </div>

        {result?.kind === "backlog" ? (
          // Badges make priority/effort scannable during quick backlog refinement.
          <div style={styles.badgeRow} aria-label="Priority and effort">
            <span style={priorityBadgeStyle ?? styles.badge}>{result.priority} Priority</span>
            <span style={{ ...styles.badge, ...styles.badgeEffort }}>Effort: {result.effort}</span>
          </div>
        ) : null}

        {error ? (
          <div style={styles.error} role="alert">
            {error}
          </div>
        ) : null}

        {result?.kind === "backlog" ? (
          <section style={styles.output}>
            <h2 style={styles.h2}>User story</h2>
            <div style={styles.box}>{result.userStory}</div>

            <h2 style={styles.h2}>Acceptance criteria</h2>
            <ul style={styles.list}>
              {result.acceptanceCriteria.map((item, idx) => (
                <li key={idx} style={styles.listItem}>
                  {item}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {result?.kind === "sprintGoal" ? (
          <section style={styles.output}>
            <h2 style={styles.h2}>Sprint goal</h2>
            <div style={styles.box}>{result.sprintGoal}</div>

            <h2 style={styles.h2}>Success criteria</h2>
            <ul style={styles.list}>
              {result.successCriteria.map((item, idx) => (
                <li key={idx} style={styles.listItem}>
                  {item}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {result?.kind === "retro" ? (
          <section style={styles.output}>
            <h2 style={styles.h2}>What went well</h2>
            <ul style={styles.list}>
              {result.whatWentWell.map((item, idx) => (
                <li key={idx} style={styles.listItem}>
                  {item}
                </li>
              ))}
            </ul>

            <h2 style={styles.h2}>What didn't go well</h2>
            <ul style={styles.list}>
              {result.whatDidntGoWell.map((item, idx) => (
                <li key={idx} style={styles.listItem}>
                  {item}
                </li>
              ))}
            </ul>

            <h2 style={styles.h2}>Action items</h2>
            <ul style={styles.list}>
              {result.actionItems.map((item, idx) => (
                <li key={idx} style={styles.listItem}>
                  {item}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </main>
  );
}

const styles: Record<string, CSSProperties> = {
  main: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 24
  },
  card: {
    width: "min(900px, 100%)",
    background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 16,
    padding: 24,
    boxShadow: "0 20px 60px rgba(0,0,0,0.45)"
  },
  headerRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10
  },
  brandRow: { display: "flex", alignItems: "center", gap: 10 },
  logo: { width: 36, height: 36, flexShrink: 0 },
  h1: { margin: 0, fontSize: 28, letterSpacing: -0.2 },
  h2: { margin: "18px 0 8px", fontSize: 16, opacity: 0.95 },
  p: { marginTop: 8, marginBottom: 18, opacity: 0.9, lineHeight: 1.5 },
  tabRow: { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 16 },
  tab: {
    padding: "8px 14px",
    borderRadius: 999,
    border: "1px solid rgba(255,255,255,0.14)",
    background: "transparent",
    color: "inherit",
    opacity: 0.7,
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer"
  },
  tabActive: {
    background: "rgba(43,108,255,0.18)",
    borderColor: "rgba(90,140,255,0.45)",
    opacity: 1
  },
  label: { display: "block", fontSize: 13, opacity: 0.9, marginBottom: 8 },
  textarea: {
    width: "100%",
    resize: "vertical",
    padding: 12,
    borderRadius: 12,
    border: "1px solid rgba(255,255,255,0.16)",
    background: "rgba(0,0,0,0.35)",
    color: "inherit",
    outline: "none",
    lineHeight: 1.5
  },
  row: {
    display: "flex",
    gap: 12,
    alignItems: "center",
    marginTop: 12
  },
  button: {
    padding: "10px 14px",
    borderRadius: 12,
    border: "1px solid rgba(255,255,255,0.16)",
    background: "#2b6cff",
    color: "#fff",
    fontWeight: 600,
    cursor: "pointer"
  },
  hint: { fontSize: 13, opacity: 0.85 },
  badgeRow: {
    display: "flex",
    gap: 10,
    marginTop: 12,
    alignItems: "center"
  },
  badge: {
    display: "inline-flex",
    alignItems: "center",
    padding: "6px 10px",
    borderRadius: 999,
    border: "1px solid rgba(255,255,255,0.14)",
    background: "rgba(255,255,255,0.06)",
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: 0.2
  },
  badgePriorityHigh: {
    background: "rgba(255, 80, 80, 0.16)",
    borderColor: "rgba(255, 120, 120, 0.32)"
  },
  badgePriorityMedium: {
    background: "rgba(255, 200, 90, 0.14)",
    borderColor: "rgba(255, 210, 120, 0.30)"
  },
  badgePriorityLow: {
    background: "rgba(180, 190, 210, 0.10)",
    borderColor: "rgba(180, 190, 210, 0.22)"
  },
  badgeEffort: {
    background: "rgba(90, 160, 255, 0.14)",
    borderColor: "rgba(120, 180, 255, 0.28)"
  },
  statusLive: {
    background: "rgba(90, 220, 140, 0.14)",
    borderColor: "rgba(110, 230, 150, 0.32)",
    color: "#a6f0c0"
  },
  statusMock: {
    background: "rgba(255, 200, 90, 0.14)",
    borderColor: "rgba(255, 210, 120, 0.30)",
    color: "#ffe1a8"
  },
  output: {
    marginTop: 18,
    borderTop: "1px solid rgba(255,255,255,0.12)",
    paddingTop: 14
  },
  box: {
    padding: 12,
    borderRadius: 12,
    border: "1px solid rgba(255,255,255,0.12)",
    background: "rgba(0,0,0,0.25)",
    whiteSpace: "pre-wrap"
  },
  list: { margin: "8px 0 0", paddingLeft: 18 },
  listItem: { margin: "6px 0", lineHeight: 1.45 },
  error: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    border: "1px solid rgba(255,110,110,0.35)",
    background: "rgba(255,80,80,0.12)",
    color: "#ffd5d5"
  }
};