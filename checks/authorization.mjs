// Authorization: who may read, run, change and delete what.
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { createModel, runSolver, json } from "./helpers.mjs";

/** Records the next server-function POST the page sends while `action` runs. */
async function capture(page, action) {
  const [request] = await Promise.all([
    page.waitForRequest((r) => r.method() === "POST" && r.url().includes("/_serverFn/")),
    action(),
  ]);
  const headers = await request.allHeaders();
  for (const name of Object.keys(headers)) if (/^(cookie|host|content-length|:)/i.test(name)) delete headers[name];
  return { url: request.url(), headers, body: request.postData() ?? "" };
}

/** Sends the captured request again from another member's page, with `from` swapped for `to`. */
async function replay(page, captured, from, to) {
  const headers = Object.fromEntries(
    Object.entries(captured.headers).filter(([name]) => /^(content-type|accept|x-tsr-serverfn)$/i.test(name)),
  );
  return page.evaluate(
    async ({ url, headers, body }) => (await fetch(url, { method: "POST", headers, body })).status,
    { url: captured.url, headers, body: captured.body.split(from).join(to) },
  );
}

const runtime = await startRuntime();
try {
  await runtime.assertPrivateAccess(["/", "/new", "/api/models"]);

  const owner = await runtime.context("owner");
  const ownerPage = await owner.newPage();
  const member = await runtime.context("member");
  const memberPage = await member.newPage();

  const privateId = await createModel(ownerPage, { template: "Supplier split", name: "Owner private sourcing" });
  const sharedId = await createModel(ownerPage, { template: "Production mix", name: "Owner shared plan" });
  await ownerPage.getByTestId("share-model").click();
  await expect(ownerPage.getByTestId("shared-badge")).toBeVisible();
  const ownerRun = await runSolver(ownerPage);
  await ownerPage.getByTestId("approve-run").click();
  await expect(ownerPage.getByTestId("approved-badge")).toBeVisible();

  // Anonymous and outsider callers never reach models or the API.
  for (const role of [undefined, "outsider"]) {
    for (const [path, method] of [[`/models/${sharedId}`, "GET"], [`/api/models/${sharedId}/decision`, "GET"], [`/api/models/${sharedId}/solve`, "POST"]]) {
      const response = await runtime.fetch(path, { role, method, ...(method === "POST" ? json({}) : {}) });
      expect([401, 403, 302, 303]).toContain(response.status);
      expect(await response.text()).not.toContain("Owner shared plan");
    }
  }

  // A member sees shared models, never another member's private ones.
  const listed = await (await runtime.fetch("/api/models", { role: "member" })).json();
  const ids = listed.models.map((m) => m.id);
  expect(ids).toContain(sharedId);
  expect(ids).not.toContain(privateId);
  expect((await runtime.fetch(`/api/models/${privateId}/decision`, { role: "member" })).status).toBe(404);
  expect((await runtime.fetch(`/api/models/${privateId}/solve`, { role: "member", method: "POST", ...json({}) })).status).toBe(404);

  await memberPage.goto("/");
  await expect(memberPage.getByTestId("model-row").filter({ hasText: "Owner shared plan" })).toBeVisible();
  await expect(memberPage.getByTestId("model-row").filter({ hasText: "Owner private sourcing" })).toHaveCount(0);
  await memberPage.goto(`/models/${privateId}`);
  await expect(memberPage.getByText("Model not found")).toBeVisible();
  await expect(memberPage.getByText("Owner private sourcing")).toHaveCount(0);
  await memberPage.goto(`/models/${privateId}/runs/${ownerRun}`);
  await expect(memberPage.getByText("Model not found")).toBeVisible();

  // On a shared model a member may run the solver but not edit, approve or delete.
  await memberPage.goto(`/models/${sharedId}`);
  await expect(memberPage.getByRole("heading", { level: 1, name: "Owner shared plan" })).toBeVisible();
  await expect(memberPage.getByTestId("run-solver")).toBeVisible();
  for (const id of ["edit-model", "share-model", "delete-model", "add-quantity"]) {
    await expect(memberPage.getByTestId(id)).toHaveCount(0);
  }
  const memberRun = await runSolver(memberPage);
  await expect(memberPage.getByTestId("run-status")).toHaveText("Optimal");
  await expect(memberPage.getByTestId("approve-run")).toHaveCount(0);
  const apiRun = await runtime.fetch(`/api/models/${sharedId}/solve`, { role: "member", method: "POST", ...json({}) });
  expect(apiRun.status).toBe(201);

  // The server refuses the owner's own requests when a member replays them.
  const rename = await capture(ownerPage, async () => {
    await ownerPage.goto(`/models/${sharedId}`);
    await ownerPage.getByTestId("edit-model").click();
    await ownerPage.getByTestId("model-name").fill("Owner shared plan v2");
    await ownerPage.getByTestId("save-model").click();
  });
  await expect(ownerPage.getByRole("heading", { level: 1, name: "Owner shared plan v2" })).toBeVisible();
  // The same request from the owner goes through, so a refusal below is the server's.
  expect(await replay(ownerPage, rename, "Owner shared plan v2", "Owner shared plan v2")).toBe(200);
  await replay(memberPage, rename, "Owner shared plan v2", "Taken over");

  await ownerPage.goto(`/models/${sharedId}`);
  const ownerRun2 = await runSolver(ownerPage);
  const approve = await capture(ownerPage, () => ownerPage.getByTestId("approve-run").click());
  await expect(ownerPage.getByTestId("approved-badge")).toBeVisible();
  await replay(memberPage, approve, ownerRun2, memberRun);

  const toggle = await capture(ownerPage, async () => {
    await ownerPage.goto(`/models/${sharedId}`);
    await ownerPage.getByRole("tab", { name: "Constraints" }).click();
    await ownerPage.getByRole("switch", { name: "Use Timber" }).click();
  });
  await expect(ownerPage.getByRole("switch", { name: "Use Timber" })).toHaveAttribute("aria-checked", "false");
  await replay(memberPage, toggle, "false", "true");
  await replay(memberPage, toggle, "true", "true");

  const throwawayId = await createModel(ownerPage, { name: "Owner throwaway" });
  const remove = await capture(ownerPage, async () => {
    await ownerPage.getByTestId("delete-model").click();
    await ownerPage.getByRole("button", { name: "Delete model" }).click();
  });
  await ownerPage.waitForURL((url) => url.pathname === "/");
  await replay(memberPage, remove, throwawayId, sharedId);
  await replay(memberPage, remove, throwawayId, privateId);

  await ownerPage.goto(`/models/${sharedId}`);
  await expect(ownerPage.getByRole("heading", { level: 1, name: "Owner shared plan v2" })).toBeVisible();
  await ownerPage.getByRole("tab", { name: "Constraints" }).click();
  await expect(ownerPage.getByRole("switch", { name: "Use Timber" })).toHaveAttribute("aria-checked", "false");
  const decision = await (await runtime.fetch(`/api/models/${sharedId}/decision`, { role: "member" })).json();
  expect(decision.decision.runId).toBe(ownerRun2);
  expect((await runtime.fetch(`/api/models/${privateId}/decision`, { role: "owner" })).status).toBe(200);

  // An admin may delete any model; a member's private model stays theirs.
  const memberShared = await createModel(memberPage, { template: "Shipping allocation", name: "Member lanes" });
  await memberPage.getByTestId("share-model").click();
  await expect(memberPage.getByTestId("shared-badge")).toBeVisible();
  const memberPrivate = await createModel(memberPage, { template: "Batch sizing", name: "Member batches" });
  expect((await runtime.fetch(`/api/models/${memberPrivate}/decision`, { role: "owner" })).status).toBe(404);
  const ownerList = await (await runtime.fetch("/api/models", { role: "owner" })).json();
  expect(ownerList.models.map((m) => m.id)).not.toContain(memberPrivate);

  await ownerPage.goto(`/models/${memberShared}`);
  await expect(ownerPage.getByTestId("edit-model")).toHaveCount(0);
  await expect(ownerPage.getByTestId("add-quantity")).toHaveCount(0);
  await ownerPage.getByTestId("delete-model").click();
  await Promise.all([
    ownerPage.waitForURL((url) => url.pathname === "/"),
    ownerPage.getByRole("button", { name: "Delete model" }).click(),
  ]);
  expect((await runtime.fetch(`/api/models/${memberShared}/decision`, { role: "member" })).status).toBe(404);
  expect((await runtime.fetch(`/api/models/${memberPrivate}/decision`, { role: "member" })).status).toBe(200);

  // No sign-in of the app's own.
  for (const path of ["/login", "/signin", "/sign-in", "/signup", "/logout"]) {
    const response = await runtime.fetch(path, { role: "member" });
    expect(response.status).not.toBe(200);
  }
  for (const path of ["/", `/models/${sharedId}`, "/new"]) {
    await memberPage.goto(path);
    await expect(memberPage.locator("input[type=password]")).toHaveCount(0);
  }
  await owner.close();
  await member.close();
  console.log("authorization: ok");
} finally {
  await runtime.close();
}
