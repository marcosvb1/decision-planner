import type { Actor, Overrides, RunResult, Snapshot } from "./models";
import { applyOverrides, recordRun, visibleModel, loadSnapshot } from "./models";
import { solveLp } from "./solver";

/** Solves a snapshot: enabled constraints only, values and room left by name. */
export function solveSnapshot(snapshot: Snapshot) {
  const index = new Map(snapshot.quantities.map((q, j) => [q.name, j]));
  const enabled = snapshot.constraints.filter((c) => c.enabled);
  const outcome = solveLp({
    sense: snapshot.sense,
    variables: snapshot.quantities.map((q) => ({
      lower: q.kind === "binary" ? 0 : q.lower,
      upper: q.kind === "binary" ? 1 : q.upper,
      cost: q.cost,
      integer: q.kind !== "continuous",
    })),
    rows: enabled.map((c) => {
      const coefs = new Array<number>(snapshot.quantities.length).fill(0);
      for (const t of c.terms) {
        const j = index.get(t.quantity);
        if (j !== undefined) coefs[j] = coefs[j]! + t.coef;
      }
      return { coefs, op: c.op, rhs: c.limit };
    }),
  });
  const x = "x" in outcome ? outcome.x : null;
  const result: RunResult = { values: [], room: [] };
  if (x) {
    result.values = snapshot.quantities.map((q, j) => ({
      name: q.name,
      unit: q.unit,
      value: x[j]!,
    }));
    result.room = enabled.map((c) => {
      const lhs = c.terms.reduce((sum, t) => sum + t.coef * (x[index.get(t.quantity) ?? -1] ?? 0), 0);
      const room = c.op === "<=" ? c.limit - lhs : c.op === ">=" ? lhs - c.limit : -Math.abs(lhs - c.limit);
      const clean = (n: number) => (Math.abs(n) < 1e-9 ? 0 : Number(n.toPrecision(12)));
      return { name: c.name, op: c.op, limit: c.limit, lhs: clean(lhs), room: clean(room) };
    });
  }
  return {
    status: outcome.status,
    objective: "objective" in outcome ? outcome.objective : null,
    result,
  };
}

/** Runs the solver on a model the caller can see and saves the run. */
export async function solveModel(
  actor: Actor,
  modelId: string,
  options: { source: "app" | "api"; overrides?: Overrides },
) {
  const started = Date.now();
  const model = await visibleModel(actor, modelId);
  const base = await loadSnapshot(model);
  const overridden =
    !!options.overrides &&
    (Object.keys(options.overrides.quantities ?? {}).length > 0 ||
      Object.keys(options.overrides.constraints ?? {}).length > 0);
  const snapshot = overridden ? applyOverrides(base, options.overrides!) : base;
  const outcome = solveSnapshot(snapshot);
  const durationMs = Math.max(0, Date.now() - started);
  const run = await recordRun(actor, model, snapshot, outcome, {
    source: options.source,
    overridden,
    durationMs,
  });
  return { run, outcome };
}
