// Behavior: every frozen feature's main path, through the packaged release.
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { createModel, runSolver, openTab, json } from "./helpers.mjs";

const runtime = await startRuntime();
try {
  const context = await runtime.context("owner");
  const page = await context.newPage();

  // F001: an empty list says how to start, and keeps the way back to the Gateway.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Decision models" })).toBeVisible();
  await runtime.assertBackLink(page);
  await expect(page.getByText("No decision models yet")).toBeVisible();

  // F005: start from a template; its quantities and constraints become this model's own.
  const modelId = await createModel(page, {
    template: "Production mix",
    name: "Workshop weekly plan",
    description: "Furniture build plan for the week of 14 December",
  });
  await expect(page.getByText("Maximize")).toBeVisible();
  await expect(page.getByTestId("quantity-row")).toHaveCount(3);
  await expect(page.getByTestId("quantity-row").filter({ hasText: "Chairs" })).toBeVisible();
  await expect(page.getByTestId("quantity-row").filter({ hasText: "Bookcases" })).toBeVisible();

  // F002: add a quantity, and names must be unique within the model.
  await page.getByTestId("add-quantity").click();
  await page.getByTestId("quantity-name").fill("Stools");
  await page.getByTestId("quantity-unit").fill("units");
  await page.getByRole("button", { name: "Whole number", exact: true }).click();
  await page.getByTestId("quantity-lower").fill("0");
  await page.getByTestId("quantity-upper").fill("60");
  await page.getByTestId("quantity-cost").fill("25");
  await page.getByTestId("save-quantity").click();
  await expect(page.getByTestId("quantity-row")).toHaveCount(4);
  const stools = page.getByTestId("quantity-row").filter({ hasText: "Stools" });
  await expect(stools).toContainText("Whole number");
  await expect(stools).toContainText("60");

  await page.getByTestId("add-quantity").click();
  await page.getByTestId("quantity-name").fill("chairs");
  await page.getByTestId("quantity-cost").fill("10");
  await page.getByTestId("save-quantity").click();
  await expect(page.getByTestId("form-error")).toContainText("already");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("quantity-row")).toHaveCount(4);

  // F002: constraints are weighted sums against a limit, and can be switched off.
  await openTab(page, "Constraints");
  await expect(page.getByTestId("constraint-row")).toHaveCount(4);
  const assembly = page.getByTestId("constraint-row").filter({ hasText: "Assembly hours" });
  await assembly.getByRole("button", { name: "Edit Assembly hours" }).click();
  await page.getByRole("textbox", { name: "Coefficient for Stools" }).fill("1.5");
  await page.getByTestId("save-constraint").click();
  await expect(assembly).toContainText("1.5 Stools");

  await page.getByTestId("add-constraint").click();
  await page.getByTestId("constraint-name").fill("Stool seats in stock");
  await page.getByRole("textbox", { name: "Coefficient for Stools" }).fill("1");
  await page.getByRole("button", { name: "At most", exact: true }).click();
  await page.getByTestId("constraint-limit").fill("40");
  await page.getByTestId("save-constraint").click();
  await expect(page.getByTestId("constraint-row")).toHaveCount(5);
  await expect(page.getByTestId("constraint-row").filter({ hasText: "Stool seats in stock" })).toContainText("≤ 40");

  const toggle = page.getByRole("switch", { name: "Use Chair orders" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await openTab(page, "Constraints");
  await expect(page.getByRole("switch", { name: "Use Chair orders" })).toHaveAttribute("aria-checked", "false");
  await page.getByRole("switch", { name: "Use Chair orders" }).click();
  await expect(page.getByRole("switch", { name: "Use Chair orders" })).toHaveAttribute("aria-checked", "true");

  // F003: compute the optimal decision; the run keeps values, room left and inputs.
  const firstRun = await runSolver(page);
  await expect(page.getByTestId("run-status")).toHaveText("Optimal");
  await expect(page.getByTestId("run-objective")).toBeVisible();
  await expect(page.getByTestId("value-row")).toHaveCount(4);
  await expect(page.getByTestId("room-row")).toHaveCount(5);
  await expect(page.getByTestId("run-meta")).toContainText("ms");
  await expect(page.getByTestId("run-inputs")).toContainText("Stool seats in stock");

  // F004: approve as the current decision; a change marks it out of date.
  await page.getByTestId("approve-run").click();
  await expect(page.getByTestId("approved-badge")).toBeVisible();
  await page.goto(`/models/${modelId}`);
  await expect(page.getByTestId("current-decision")).toBeVisible();
  await expect(page.getByTestId("decision-stale")).toHaveCount(0);

  const bookcases = page.getByTestId("quantity-row").filter({ hasText: "Bookcases" });
  await bookcases.getByRole("button", { name: "Edit Bookcases" }).click();
  await page.getByTestId("quantity-cost").fill("150");
  await page.getByTestId("save-quantity").click();
  await expect(bookcases).toContainText("150");
  await expect(page.getByTestId("decision-stale")).toBeVisible();

  const secondRun = await runSolver(page);
  await expect(page.getByTestId("run-status")).toHaveText("Optimal");
  await page.getByTestId("approve-run").click();
  await expect(page.getByTestId("approved-badge")).toBeVisible();
  await page.goto(`/models/${modelId}`);
  await expect(page.getByTestId("decision-stale")).toHaveCount(0);

  // F004: history newest first, and two runs side by side.
  await openTab(page, "Runs");
  const rows = page.getByTestId("run-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toHaveAttribute("data-run-id", secondRun);
  await expect(rows.first()).toContainText("Current");
  await page.getByRole("checkbox", { name: "Compare run 1" }).click();
  await page.getByRole("checkbox", { name: "Compare run 2" }).click();
  await Promise.all([page.waitForURL(/\/compare/), page.getByTestId("compare-runs").click()]);
  await expect(page.getByTestId("compare-objective")).toBeVisible();
  await expect(page.getByTestId("compare-row").filter({ hasText: "Bookcases" })).toBeVisible();

  // F006: the API solves with overrides and returns the approved decision.
  const listed = await (await runtime.fetch("/api/models", { role: "owner" })).json();
  expect(listed.models.map((m) => m.id)).toContain(modelId);

  const solved = await runtime.fetch(`/api/models/${modelId}/solve`, {
    role: "owner", method: "POST",
    ...json({ quantities: { Stools: { upper: 10 } }, constraints: { "Assembly hours": { limit: 450 } } }),
  });
  expect(solved.status).toBe(201);
  const run = await solved.json();
  expect(run.status).toBe("optimal");
  expect(typeof run.objective).toBe("number");
  expect(run.values.Stools).toBeLessThanOrEqual(10);
  for (const name of ["Chairs", "Tables", "Bookcases", "Stools"]) expect(Number.isInteger(run.values[name])).toBe(true);
  for (const room of Object.values(run.room)) expect(room).toBeGreaterThanOrEqual(-1e-6);
  expect(run.values.Chairs).toBeGreaterThanOrEqual(20);

  const infeasible = await (await runtime.fetch(`/api/models/${modelId}/solve`, {
    role: "owner", method: "POST", ...json({ quantities: { Chairs: { upper: 10 } } }),
  })).json();
  expect(infeasible.status).toBe("infeasible");

  const unbounded = await (await runtime.fetch(`/api/models/${modelId}/solve`, {
    role: "owner", method: "POST",
    ...json({ constraints: Object.fromEntries(["Assembly hours", "Finishing hours", "Timber", "Chair orders", "Stool seats in stock"].map((n) => [n, { enabled: false }])) }),
  })).json();
  expect(unbounded.status).toBe("unbounded");

  const bad = await runtime.fetch(`/api/models/${modelId}/solve`, {
    role: "owner", method: "POST", ...json({ quantities: { Sofas: { upper: 1 } } }),
  });
  expect(bad.status).toBe(400);

  const decision = await (await runtime.fetch(`/api/models/${modelId}/decision`, { role: "owner" })).json();
  expect(decision.decision.runId).toBe(secondRun);
  expect(decision.decision.outOfDate).toBe(false);
  expect(typeof decision.decision.values.Chairs).toBe("number");
  expect(JSON.stringify(decision)).not.toMatch(/https?:\/\/(?!gateway\.test)/);

  // API runs are saved like any other.
  await page.goto(`/models/${modelId}`);
  await openTab(page, "Runs");
  await expect(page.getByTestId("run-row")).toHaveCount(5);
  await expect(page.getByTestId("run-row").filter({ hasText: "Infeasible" })).toBeVisible();
  await expect(page.getByTestId("run-row").filter({ hasText: "Unbounded" })).toBeVisible();

  // F001: a second model, search, sort, sharing and delete.
  await createModel(page, { template: "Shift staffing", name: "Distribution centre shifts" });
  await expect(page.getByText("Minimize")).toBeVisible();
  await page.getByTestId("share-model").click();
  await expect(page.getByTestId("shared-badge")).toBeVisible();
  const scratchId = await createModel(page, { name: "Scratch model", direction: "Minimize" });
  await expect(page.getByTestId("quantity-row")).toHaveCount(0);
  await page.getByTestId("edit-model").click();
  await page.getByTestId("model-name").fill("Scratch pad");
  await page.getByTestId("save-model").click();
  await expect(page.getByRole("heading", { level: 1, name: "Scratch pad" })).toBeVisible();
  await page.getByTestId("delete-model").click();
  await Promise.all([page.waitForURL((url) => url.pathname === "/"), page.getByRole("button", { name: "Delete model" }).click()]);
  await expect(page.getByTestId("model-row")).toHaveCount(2);
  expect((await runtime.fetch(`/api/models/${scratchId}/decision`, { role: "owner" })).status).toBe(404);

  await page.getByRole("button", { name: "Name", exact: true }).click();
  await expect(page.getByTestId("model-row").first()).toContainText("Distribution centre shifts");
  await page.getByTestId("model-search").fill("workshop");
  await expect(page.getByTestId("model-row")).toHaveCount(1);
  await expect(page.getByTestId("model-row").first()).toContainText("Unbounded");
  await page.getByTestId("model-search").fill("nothing like this");
  await expect(page.getByTestId("model-row")).toHaveCount(0);
  await expect(page.getByText("No models match")).toBeVisible();

  // The journey ends on the approved decision.
  await page.goto(`/models/${modelId}/runs/${secondRun}`);
  await expect(page.getByTestId("approved-badge")).toBeVisible();
  await expect(page.getByTestId("value-row")).toHaveCount(4);
  await runtime.screenshot(page);
  await context.close();

  // Phone-sized smoke.
  const phone = await runtime.context("member", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const phonePage = await phone.newPage();
  await phonePage.goto("/");
  await expect(phonePage.getByRole("heading", { level: 1, name: "Decision models" })).toBeVisible();
  await expect(phonePage.getByTestId("model-row").filter({ hasText: "Distribution centre shifts" })).toBeVisible();
  await expect(phonePage.getByTestId("new-model")).toBeVisible();
  await phone.close();
  console.log("behavior: ok", firstRun !== secondRun);
} finally {
  await runtime.close();
}
