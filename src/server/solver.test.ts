import { describe, expect, it } from "vitest";
import { solveLp, type LpProblem } from "./solver";

function brute(problem: LpProblem, max: number) {
  let best: number | null = null;
  const n = problem.variables.length;
  const x = new Array<number>(n).fill(0);
  const visit = (j: number) => {
    if (j === n) {
      const ok = problem.rows.every((row) => {
        const lhs = row.coefs.reduce((sum, a, k) => sum + a * x[k]!, 0);
        return row.op === "<=" ? lhs <= row.rhs + 1e-9 : row.op === ">=" ? lhs >= row.rhs - 1e-9 : Math.abs(lhs - row.rhs) < 1e-9;
      });
      if (!ok) return;
      const value = problem.variables.reduce((sum, v, k) => sum + v.cost * x[k]!, 0);
      if (best === null || (problem.sense === "maximize" ? value > best : value < best)) best = value;
      return;
    }
    const v = problem.variables[j]!;
    for (let k = v.lower; k <= (v.upper ?? max); k++) {
      x[j] = k;
      visit(j + 1);
    }
  };
  visit(0);
  return best;
}

describe("solveLp", () => {
  it("finds the linear optimum", () => {
    const result = solveLp({
      sense: "maximize",
      variables: [
        { lower: 0, upper: null, cost: 3, integer: false },
        { lower: 0, upper: null, cost: 5, integer: false },
      ],
      rows: [
        { coefs: [1, 0], op: "<=", rhs: 4 },
        { coefs: [0, 2], op: "<=", rhs: 12 },
        { coefs: [3, 2], op: "<=", rhs: 18 },
      ],
    });
    expect(result.status).toBe("optimal");
    if (result.status !== "optimal") return;
    expect(result.objective).toBeCloseTo(36);
    expect(result.x[0]).toBeCloseTo(2);
    expect(result.x[1]).toBeCloseTo(6);
  });

  it("handles >=, = and lower bounds when minimizing", () => {
    const result = solveLp({
      sense: "minimize",
      variables: [
        { lower: 1, upper: 10, cost: 2, integer: false },
        { lower: 0, upper: null, cost: 3, integer: false },
      ],
      rows: [
        { coefs: [1, 1], op: ">=", rhs: 5 },
        { coefs: [1, -1], op: "=", rhs: 1 },
      ],
    });
    expect(result.status).toBe("optimal");
    if (result.status === "optimal") expect(result.objective).toBeCloseTo(12);
  });

  it("reports infeasible and unbounded problems", () => {
    expect(
      solveLp({
        sense: "minimize",
        variables: [{ lower: 0, upper: 3, cost: 1, integer: false }],
        rows: [{ coefs: [1], op: ">=", rhs: 5 }],
      }).status,
    ).toBe("infeasible");
    expect(
      solveLp({
        sense: "maximize",
        variables: [
          { lower: 0, upper: null, cost: 1, integer: false },
          { lower: 0, upper: null, cost: 1, integer: false },
        ],
        rows: [{ coefs: [1, -1], op: "<=", rhs: 2 }],
      }).status,
    ).toBe("unbounded");
  });

  it("matches exhaustive search on whole-number problems", () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let trial = 0; trial < 60; trial++) {
      const n = 3;
      const problem: LpProblem = {
        sense: trial % 2 ? "maximize" : "minimize",
        variables: Array.from({ length: n }, () => ({
          lower: 0,
          upper: 6,
          cost: Math.round(rand() * 20 - 5),
          integer: true,
        })),
        rows: Array.from({ length: 3 }, (_, i) => ({
          coefs: Array.from({ length: n }, () => Math.round(rand() * 9 - 2)),
          op: (["<=", ">=", "<="] as const)[i]!,
          rhs: Math.round(rand() * 25),
        })),
      };
      const expected = brute(problem, 6);
      const result = solveLp(problem);
      if (expected === null) expect(result.status).toBe("infeasible");
      else {
        expect(result.status).toBe("optimal");
        if (result.status === "optimal") expect(result.objective).toBeCloseTo(expected);
      }
    }
  });
});
