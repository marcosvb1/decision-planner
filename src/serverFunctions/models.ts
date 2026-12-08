import { createServerFn } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { toActor } from "@/server/actor";
import * as m from "@/server/models";
import { solveModel } from "@/server/solve";

// Every function runs behind ensureUserMiddleware: `context.user` is the
// member the Gateway signed in; the queries in src/server/ check access.

export const getModels = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context }) => {
    const actor = toActor(context.user);
    await m.rememberUser(actor);
    return m.listModels(actor);
  });

export const getTemplates = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(() => m.listTemplates());

export const createModel = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.createModelInput, data))
  .handler(({ data, context }) => m.createModel(toActor(context.user), data));

export const getModel = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.modelIdInput, data))
  .handler(({ data, context }) => m.getModel(toActor(context.user), data.id));

export const updateModel = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.updateModelInput, data))
  .handler(({ data, context }) => m.updateModel(toActor(context.user), data));

export const shareModel = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.shareInput, data))
  .handler(({ data, context }) => m.setShared(toActor(context.user), data));

export const deleteModel = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.modelIdInput, data))
  .handler(({ data, context }) => m.deleteModel(toActor(context.user), data.id));

export const saveQuantity = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.quantityInput, data))
  .handler(({ data, context }) => m.saveQuantity(toActor(context.user), data));

export const deleteQuantity = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.childInput, data))
  .handler(({ data, context }) => m.deleteQuantity(toActor(context.user), data));

export const saveConstraint = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.constraintInput, data))
  .handler(({ data, context }) => m.saveConstraint(toActor(context.user), data));

export const toggleConstraint = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.toggleInput, data))
  .handler(({ data, context }) =>
    m.setConstraintEnabled(toActor(context.user), data),
  );

export const deleteConstraint = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.childInput, data))
  .handler(({ data, context }) =>
    m.deleteConstraint(toActor(context.user), data),
  );

export const runSolver = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.modelIdInput, data))
  .handler(async ({ data, context }) => {
    const { run } = await solveModel(toActor(context.user), data.id, {
      source: "app",
    });
    return { runId: run.id };
  });

export const getRun = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.runInput, data))
  .handler(({ data, context }) => m.getRun(toActor(context.user), data));

export const approveRun = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.runInput, data))
  .handler(({ data, context }) => m.approveRun(toActor(context.user), data));

export const compareRuns = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => m.parse(m.compareInput, data))
  .handler(({ data, context }) => m.compareRuns(toActor(context.user), data));
