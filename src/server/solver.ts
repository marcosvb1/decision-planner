// A linear and mixed-integer solver: two-phase simplex (Bland's rule) for the
// linear relaxation, depth-first branch and bound for whole-number variables.
// Models are small (see LIMITS in models.ts), so a dense tableau is enough.

export interface LpVariable {
  lower: number;
  upper: number | null;
  cost: number;
  integer: boolean;
}

export interface LpRow {
  coefs: number[];
  op: "<=" | ">=" | "=";
  rhs: number;
}

export interface LpProblem {
  sense: "minimize" | "maximize";
  variables: LpVariable[];
  rows: LpRow[];
}

export type LpResult =
  | { status: "optimal"; objective: number; x: number[] }
  | { status: "infeasible" | "unbounded" }
  | { status: "limit"; objective: number | null; x: number[] | null };

const EPS = 1e-9;
const FEAS_EPS = 1e-7;
const INT_EPS = 1e-6;
const MAX_PIVOTS = 50_000;
const MAX_NODES = 20_000;

type Relaxation =
  | { status: "optimal"; value: number; x: number[] }
  | { status: "infeasible" | "unbounded" | "limit" };

/** Minimizes c·x (c already signed for the sense) within the given bounds. */
function solveRelaxation(
  c: number[],
  rows: LpRow[],
  lower: number[],
  upper: (number | null)[],
): Relaxation {
  const n = c.length;
  const shifted: LpRow[] = [];
  for (let j = 0; j < n; j++) {
    const u = upper[j];
    if (u !== null && u !== undefined) {
      if (u < lower[j]! - FEAS_EPS) return { status: "infeasible" };
      const coefs = new Array<number>(n).fill(0);
      coefs[j] = 1;
      shifted.push({ coefs, op: "<=", rhs: Math.max(0, u - lower[j]!) });
    }
  }
  for (const row of rows) {
    let rhs = row.rhs;
    for (let j = 0; j < n; j++) rhs -= (row.coefs[j] ?? 0) * lower[j]!;
    shifted.push({ coefs: row.coefs, op: row.op, rhs });
  }

  // Every row gets rhs >= 0, then a slack (<=), a surplus and an artificial (>=), or an artificial (=).
  const m = shifted.length;
  const normalized = shifted.map((row) => {
    if (row.rhs >= 0) return row;
    const op: LpRow["op"] = row.op === "<=" ? ">=" : row.op === ">=" ? "<=" : "=";
    return { coefs: row.coefs.map((a) => -a), op, rhs: -row.rhs };
  });
  const slackCount = normalized.filter((r) => r.op !== "=").length;
  const artCount = normalized.filter((r) => r.op !== "<=").length;
  const cols = n + slackCount + artCount;
  const rhsCol = cols;
  const T: Float64Array[] = [];
  const basis: number[] = [];
  const isArt = (j: number) => j >= n + slackCount && j < cols;
  let s = n;
  let a = n + slackCount;
  for (const row of normalized) {
    const t = new Float64Array(cols + 1);
    for (let j = 0; j < n; j++) t[j] = row.coefs[j] ?? 0;
    t[rhsCol] = row.rhs;
    if (row.op === "<=") {
      t[s] = 1;
      basis.push(s++);
    } else if (row.op === ">=") {
      t[s++] = -1;
      t[a] = 1;
      basis.push(a++);
    } else {
      t[a] = 1;
      basis.push(a++);
    }
    T.push(t);
  }

  let pivots = 0;
  const pivot = (r: number, k: number) => {
    const pr = T[r]!;
    const pv = pr[k]!;
    for (let j = 0; j <= cols; j++) pr[j] = pr[j]! / pv;
    for (let i = 0; i < m; i++) {
      if (i === r) continue;
      const row = T[i]!;
      const f = row[k]!;
      if (Math.abs(f) > 0) for (let j = 0; j <= cols; j++) row[j] = row[j]! - f * pr[j]!;
    }
    basis[r] = k;
    pivots++;
  };

  /** Minimizes the objective whose reduced-cost row is `z`. */
  const run = (z: Float64Array, allowArt: boolean): "optimal" | "unbounded" | "limit" => {
    for (;;) {
      if (pivots > MAX_PIVOTS) return "limit";
      let k = -1;
      for (let j = 0; j < cols; j++) {
        if (!allowArt && isArt(j)) continue;
        if (z[j]! < -EPS) {
          k = j;
          break;
        }
      }
      if (k < 0) return "optimal";
      let r = -1;
      let best = Infinity;
      for (let i = 0; i < m; i++) {
        const v = T[i]![k]!;
        if (v > EPS) {
          const ratio = T[i]![rhsCol]! / v;
          if (ratio < best - EPS || (Math.abs(ratio - best) <= EPS && basis[i]! < basis[r]!)) {
            best = ratio;
            r = i;
          }
        }
      }
      if (r < 0) return "unbounded";
      const f = z[k]!;
      const pr = T[r]!;
      pivot(r, k);
      for (let j = 0; j <= cols; j++) z[j] = z[j]! - f * pr[j]!;
    }
  };

  if (artCount > 0) {
    const z = new Float64Array(cols + 1);
    for (let i = 0; i < m; i++) {
      if (!isArt(basis[i]!)) continue;
      for (let j = 0; j <= cols; j++) if (!isArt(j)) z[j] = z[j]! - T[i]![j]!;
    }
    const phase1 = run(z, true);
    if (phase1 === "limit") return { status: "limit" };
    if (-z[rhsCol]! > FEAS_EPS * Math.max(1, ...normalized.map((r) => Math.abs(r.rhs)))) {
      return { status: "infeasible" };
    }
    for (let i = 0; i < m; i++) {
      if (!isArt(basis[i]!)) continue;
      for (let j = 0; j < n + slackCount; j++) {
        if (Math.abs(T[i]![j]!) > EPS) {
          pivot(i, j);
          break;
        }
      }
    }
  }

  const z = new Float64Array(cols + 1);
  for (let j = 0; j < n; j++) z[j] = c[j]!;
  for (let i = 0; i < m; i++) {
    const cb = basis[i]! < n ? c[basis[i]!]! : 0;
    if (cb === 0) continue;
    for (let j = 0; j <= cols; j++) z[j] = z[j]! - cb * T[i]![j]!;
  }
  const phase2 = run(z, false);
  if (phase2 !== "optimal") return { status: phase2 };

  const x = lower.slice();
  for (let i = 0; i < m; i++) {
    const b = basis[i]!;
    if (b < n) x[b] = lower[b]! + T[i]![rhsCol]!;
  }
  let value = 0;
  for (let j = 0; j < n; j++) value += c[j]! * x[j]!;
  return { status: "optimal", value, x };
}

/** The best x for the problem, or why there is none. */
export function solveLp(problem: LpProblem): LpResult {
  const sign = problem.sense === "maximize" ? -1 : 1;
  const c = problem.variables.map((v) => sign * v.cost);
  const ints = problem.variables.map((v) => v.integer);
  const lower0 = problem.variables.map((v) =>
    v.integer ? Math.ceil(v.lower - INT_EPS) : v.lower,
  );
  const upper0 = problem.variables.map((v) =>
    v.upper === null ? null : v.integer ? Math.floor(v.upper + INT_EPS) : v.upper,
  );

  let best: { value: number; x: number[] } | null = null;
  const stack: { lower: number[]; upper: (number | null)[] }[] = [
    { lower: lower0, upper: upper0 },
  ];
  let nodes = 0;
  let limited = false;
  while (stack.length > 0) {
    if (++nodes > MAX_NODES) {
      limited = true;
      break;
    }
    const node = stack.pop()!;
    const relaxed = solveRelaxation(c, problem.rows, node.lower, node.upper);
    if (relaxed.status === "infeasible") continue;
    if (relaxed.status === "unbounded") return { status: "unbounded" };
    if (relaxed.status === "limit") {
      limited = true;
      continue;
    }
    if (relaxed.status !== "optimal") continue;
    if (best && relaxed.value >= best.value - 1e-9 * Math.max(1, Math.abs(best.value))) continue;
    let branch = -1;
    let frac = 0;
    for (let j = 0; j < ints.length; j++) {
      if (!ints[j]) continue;
      const f = Math.abs(relaxed.x[j]! - Math.round(relaxed.x[j]!));
      if (f > INT_EPS && f > frac) {
        frac = f;
        branch = j;
      }
    }
    if (branch < 0) {
      best = { value: relaxed.value, x: relaxed.x };
      continue;
    }
    const v = relaxed.x[branch]!;
    const down = { lower: node.lower, upper: node.upper.slice() };
    down.upper[branch] = Math.floor(v);
    const up = { lower: node.lower.slice(), upper: node.upper };
    up.lower[branch] = Math.ceil(v);
    // Explore the nearer side first.
    if (v - Math.floor(v) < 0.5) stack.push(up, down);
    else stack.push(down, up);
  }

  const finish = (x: number[]) => {
    const clean = x.map((value, j) => {
      const rounded = ints[j] ? Math.round(value) : value;
      return Math.abs(rounded) < 1e-9 ? 0 : Number(rounded.toPrecision(12));
    });
    let objective = 0;
    problem.variables.forEach((v, j) => (objective += v.cost * clean[j]!));
    return { x: clean, objective: Number(objective.toPrecision(12)) };
  };
  if (limited) {
    if (!best) return { status: "limit", objective: null, x: null };
    return { status: "limit", ...finish(best.x) };
  }
  if (!best) return { status: "infeasible" };
  return { status: "optimal", ...finish(best.x) };
}
