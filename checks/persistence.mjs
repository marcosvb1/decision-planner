// Persistence: models, runs and the approved decision survive a restart.
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { createModel, runSolver } from "./helpers.mjs";

const runtime = await startRuntime();
try {
  let context = await runtime.context("owner");
  let page = await context.newPage();
  const modelId = await createModel(page, { template: "Supplier split", name: "Resin purchasing Q1" });
  const runId = await runSolver(page);
  await page.getByTestId("approve-run").click();
  await expect(page.getByTestId("approved-badge")).toBeVisible();
  await context.close();

  await runtime.restart();

  const decision = await (await runtime.fetch(`/api/models/${modelId}/decision`, { role: "owner" })).json();
  expect(decision.decision.runId).toBe(runId);
  context = await runtime.context("owner");
  page = await context.newPage();
  await page.goto("/");
  await expect(page.getByTestId("model-row").filter({ hasText: "Resin purchasing Q1" })).toBeVisible();
  await page.goto(`/models/${modelId}`);
  await expect(page.getByTestId("current-decision")).toBeVisible();
  await expect(page.getByTestId("quantity-row")).toHaveCount(3);
  await context.close();
  console.log("persistence: ok");
} finally {
  await runtime.close();
}
