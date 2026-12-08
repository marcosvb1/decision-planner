import { expect } from "/home/user/oss-new/control/runtime/index.mjs";

/** Creates a model through the New model page and returns its id. */
export async function createModel(page, { template, name, description, direction }) {
  await page.goto("/new");
  await expect(page.getByRole("heading", { level: 1, name: "New model" })).toBeVisible();
  if (template) await page.getByRole("radio", { name: template }).click();
  await page.getByTestId("model-name").fill(name);
  if (description) await page.getByTestId("model-description").fill(description);
  if (direction) await page.getByRole("button", { name: direction, exact: true }).click();
  await Promise.all([
    page.waitForURL(/\/models\/[0-9a-f-]{36}$/),
    page.getByTestId("create-model").click(),
  ]);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return page.url().split("/models/")[1];
}

/** Runs the solver from a model page and waits for the run page. */
export async function runSolver(page) {
  await Promise.all([
    page.waitForURL(/\/runs\/[0-9a-f-]{36}$/),
    page.getByTestId("run-solver").click(),
  ]);
  await expect(page.getByTestId("run-status")).toBeVisible();
  return page.url().split("/runs/")[1];
}

export async function openTab(page, name) {
  await page.getByRole("tab", { name }).click();
}

export function json(body) {
  return { headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}
