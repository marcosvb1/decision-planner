import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  constraintTerms,
  constraints,
  models,
  quantities,
  runs,
  users,
} from "@/db/schema";
import { TEMPLATES } from "./templates";

export const LIMITS = { quantities: 100, constraints: 100 };

/** The caller, as the Gateway verified them. */
export interface Actor {
  id: string;
  email: string;
  admin: boolean;
}

/** A refusal the caller may read; `status` is what the HTTP API answers. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404,
  ) {
    super(message);
  }
}

const notFound = () => new AppError("Model not found", 404);
const ownerOnly = () =>
  new AppError("Only the model's owner can change it", 403);

/** Parses input, turning the first issue into a readable error. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue?.path.join(".");
  throw new AppError(
    issue ? `${field ? `${field}: ` : ""}${issue.message}` : "Invalid input",
    400,
  );
}

const id = z.string().uuid();
const name = z.string().trim().min(1, "Name is required").max(80);
const finite = z.number().finite("Must be a finite number");
const sense = z.enum(["minimize", "maximize"]);

export const createModelInput = z
  .object({
    name,
    description: z.string().trim().max(500).default(""),
    sense,
    templateId: z.string().max(40).nullable().default(null),
  })
  .strict();
export const updateModelInput = z
  .object({
    id,
    name,
    description: z.string().trim().max(500),
    sense,
  })
  .strict();
export const shareInput = z.object({ id, shared: z.boolean() }).strict();
export const modelIdInput = z.object({ id }).strict();

export const quantityInput = z
  .object({
    modelId: id,
    id: id.optional(),
    name,
    unit: z.string().trim().max(30).default(""),
    kind: z.enum(["continuous", "integer", "binary"]),
    lower: finite,
    upper: finite.nullable(),
    cost: finite,
  })
  .strict();
export const constraintInput = z
  .object({
    modelId: id,
    id: id.optional(),
    name,
    op: z.enum(["<=", ">=", "="]),
    limit: finite,
    terms: z.array(z.object({ quantityId: id, coef: finite }).strict()).max(LIMITS.quantities),
  })
  .strict();
export const childInput = z.object({ modelId: id, id }).strict();
export const toggleInput = z
  .object({ modelId: id, id, enabled: z.boolean() })
  .strict();
export const runInput = z.object({ modelId: id, runId: id }).strict();
export const compareInput = z.object({ modelId: id, a: id, b: id }).strict();

const overrideNumber = finite.optional();
export const overridesInput = z
  .object({
    quantities: z
      .record(
        z.string(),
        z
          .object({ lower: overrideNumber, upper: finite.nullable().optional(), cost: overrideNumber })
          .strict(),
      )
      .optional(),
    constraints: z
      .record(
        z.string(),
        z.object({ limit: overrideNumber, enabled: z.boolean().optional() }).strict(),
      )
      .optional(),
  })
  .strict();
export type Overrides = z.infer<typeof overridesInput>;

/** Records the person on first sight and keeps their email current. */
export async function rememberUser(actor: Actor) {
  await db
    .insert(users)
    .values({ id: actor.id, email: actor.email })
    .onConflictDoUpdate({ target: users.id, set: { email: actor.email } });
}

type ModelRow = typeof models.$inferSelect;

/** The model when the caller owns it or it is shared; never by id alone. */
async function visibleModel(actor: Actor, modelId: string): Promise<ModelRow> {
  const [model] = await db
    .select()
    .from(models)
    .where(
      and(
        eq(models.id, modelId),
        or(eq(models.ownerId, actor.id), eq(models.shared, true)),
      ),
    );
  if (!model) throw notFound();
  return model;
}

async function ownedModel(actor: Actor, modelId: string): Promise<ModelRow> {
  const model = await visibleModel(actor, modelId);
  if (model.ownerId !== actor.id) throw ownerOnly();
  return model;
}

const bump = (modelId: string) =>
  db
    .update(models)
    .set({
      version: sql`${models.version} + 1`,
      updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
    })
    .where(eq(models.id, modelId));

const touch = (modelId: string) =>
  db
    .update(models)
    .set({ updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` })
    .where(eq(models.id, modelId));

const key = (value: string) => value.trim().toLowerCase();

// ---- Models ----

export async function listModels(actor: Actor) {
  const latestStatus = sql<string | null>`(select ${runs.status} from ${runs} where ${runs.modelId} = ${models.id} order by ${runs.number} desc limit 1)`;
  return db
    .select({
      id: models.id,
      name: models.name,
      description: models.description,
      sense: models.sense,
      shared: models.shared,
      updatedAt: models.updatedAt,
      ownerEmail: users.email,
      mine: sql<number>`${models.ownerId} = ${actor.id}`.mapWith(Boolean),
      latestStatus,
    })
    .from(models)
    .innerJoin(users, eq(users.id, models.ownerId))
    .where(or(eq(models.ownerId, actor.id), eq(models.shared, true)))
    .orderBy(desc(models.updatedAt));
}

export function listTemplates() {
  return TEMPLATES.map((t) => ({
    id: t.id,
    title: t.title,
    summary: t.summary,
    name: t.name,
    description: t.description,
    sense: t.sense,
  }));
}

export async function createModel(
  actor: Actor,
  input: z.infer<typeof createModelInput>,
) {
  await rememberUser(actor);
  const template = input.templateId
    ? TEMPLATES.find((t) => t.id === input.templateId)
    : null;
  if (input.templateId && !template) throw new AppError("Unknown template", 400);
  const modelId = crypto.randomUUID();
  const insertModel = db.insert(models).values({
    id: modelId,
    ownerId: actor.id,
    name: input.name,
    description: input.description,
    sense: input.sense,
  });
  if (!template) {
    await insertModel;
    return { id: modelId };
  }
  const qIds = new Map(template.quantities.map((q) => [q.name, crypto.randomUUID()]));
  const cRows = template.constraints.map((c, i) => ({
    id: crypto.randomUUID(),
    modelId,
    name: c.name,
    nameKey: key(c.name),
    op: c.op,
    limit: c.limit,
    position: i,
  }));
  const terms = template.constraints.flatMap((c, i) =>
    Object.entries(c.terms).map(([q, coef]) => ({
      constraintId: cRows[i]!.id,
      quantityId: qIds.get(q)!,
      coef,
    })),
  );
  await db.batch([
    insertModel,
    db.insert(quantities).values(
      template.quantities.map((q, i) => ({
        id: qIds.get(q.name)!,
        modelId,
        name: q.name,
        nameKey: key(q.name),
        unit: q.unit,
        kind: q.kind,
        lower: q.lower,
        upper: q.upper,
        cost: q.cost,
        position: i,
      })),
    ),
    db.insert(constraints).values(cRows),
    db.insert(constraintTerms).values(terms),
  ]);
  return { id: modelId };
}

export async function getModel(actor: Actor, modelId: string) {
  const [model] = await db
    .select({ model: models, ownerEmail: users.email })
    .from(models)
    .innerJoin(users, eq(users.id, models.ownerId))
    .where(
      and(
        eq(models.id, modelId),
        or(eq(models.ownerId, actor.id), eq(models.shared, true)),
      ),
    );
  if (!model) return null;
  const [qs, cs, ts, runList] = await Promise.all([
    db
      .select()
      .from(quantities)
      .where(eq(quantities.modelId, modelId))
      .orderBy(asc(quantities.position), asc(quantities.name)),
    db
      .select()
      .from(constraints)
      .where(eq(constraints.modelId, modelId))
      .orderBy(asc(constraints.position), asc(constraints.name)),
    db
      .select({
        constraintId: constraintTerms.constraintId,
        quantityId: constraintTerms.quantityId,
        coef: constraintTerms.coef,
      })
      .from(constraintTerms)
      .innerJoin(constraints, eq(constraints.id, constraintTerms.constraintId))
      .where(eq(constraints.modelId, modelId)),
    listRuns(modelId),
  ]);
  const approved = model.model.approvedRunId
    ? (runList.find((r) => r.id === model.model.approvedRunId) ?? null)
    : null;
  const approvedResult = approved
    ? await db
        .select({ result: runs.result })
        .from(runs)
        .where(eq(runs.id, approved.id))
        .then(([row]) => (row ? (JSON.parse(row.result) as RunResult) : null))
    : null;
  return {
    id: model.model.id,
    name: model.model.name,
    description: model.model.description,
    sense: model.model.sense,
    shared: model.model.shared,
    version: model.model.version,
    updatedAt: model.model.updatedAt,
    ownerEmail: model.ownerEmail,
    canEdit: model.model.ownerId === actor.id,
    canDelete: model.model.ownerId === actor.id || actor.admin,
    quantities: qs.map(({ nameKey: _k, modelId: _m, ...q }) => q),
    constraints: cs.map(({ nameKey: _k, modelId: _m, ...c }) => ({
      ...c,
      terms: ts
        .filter((t) => t.constraintId === c.id)
        .map((t) => ({ quantityId: t.quantityId, coef: t.coef })),
    })),
    runs: runList,
    decision: approved
      ? {
          ...approved,
          values: approvedResult?.values ?? [],
          outOfDate: approved.modelVersion !== model.model.version,
        }
      : null,
  };
}

export async function updateModel(
  actor: Actor,
  input: z.infer<typeof updateModelInput>,
) {
  const model = await ownedModel(actor, input.id);
  const senseChanged = model.sense !== input.sense;
  await db
    .update(models)
    .set({
      name: input.name,
      description: input.description,
      sense: input.sense,
      ...(senseChanged ? { version: sql`${models.version} + 1` } : {}),
      updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
    })
    .where(and(eq(models.id, input.id), eq(models.ownerId, actor.id)));
  return { id: input.id };
}

export async function setShared(actor: Actor, input: z.infer<typeof shareInput>) {
  await ownedModel(actor, input.id);
  await db
    .update(models)
    .set({ shared: input.shared })
    .where(and(eq(models.id, input.id), eq(models.ownerId, actor.id)));
  return { id: input.id, shared: input.shared };
}

export async function deleteModel(actor: Actor, modelId: string) {
  const [model] = await db.select().from(models).where(eq(models.id, modelId));
  // Admins may delete any model; others only their own.
  if (!model) throw notFound();
  if (model.ownerId !== actor.id) {
    if (!actor.admin) {
      if (!model.shared) throw notFound();
      throw new AppError("Only the owner or an admin can delete this model", 403);
    }
  }
  const constraintIds = db
    .select({ id: constraints.id })
    .from(constraints)
    .where(eq(constraints.modelId, modelId));
  await db.batch([
    db.delete(constraintTerms).where(inArray(constraintTerms.constraintId, constraintIds)),
    db.delete(constraints).where(eq(constraints.modelId, modelId)),
    db.delete(quantities).where(eq(quantities.modelId, modelId)),
    db.delete(runs).where(eq(runs.modelId, modelId)),
    db.delete(models).where(eq(models.id, modelId)),
  ]);
  return { id: modelId };
}

// ---- Quantities and constraints ----

export async function saveQuantity(
  actor: Actor,
  input: z.infer<typeof quantityInput>,
) {
  await ownedModel(actor, input.modelId);
  let { lower, upper } = input;
  if (input.kind === "binary") {
    lower = 0;
    upper = 1;
  }
  if (upper !== null && upper < lower) {
    throw new AppError("The upper bound must not be below the lower bound", 400);
  }
  const existing = await db
    .select({ id: quantities.id, nameKey: quantities.nameKey })
    .from(quantities)
    .where(eq(quantities.modelId, input.modelId));
  if (input.id && !existing.some((q) => q.id === input.id)) {
    throw new AppError("Quantity not found", 404);
  }
  if (existing.some((q) => q.nameKey === key(input.name) && q.id !== input.id)) {
    throw new AppError(`A quantity named “${input.name}” already exists`, 400);
  }
  if (!input.id && existing.length >= LIMITS.quantities) {
    throw new AppError(`A model holds at most ${LIMITS.quantities} quantities`, 400);
  }
  const values = {
    name: input.name,
    nameKey: key(input.name),
    unit: input.unit,
    kind: input.kind,
    lower,
    upper,
    cost: input.cost,
  };
  const write = input.id
    ? db
        .update(quantities)
        .set(values)
        .where(and(eq(quantities.id, input.id), eq(quantities.modelId, input.modelId)))
    : db.insert(quantities).values({
        id: crypto.randomUUID(),
        modelId: input.modelId,
        position: existing.length,
        ...values,
      });
  await db.batch([write, bump(input.modelId)]);
}

export async function deleteQuantity(actor: Actor, input: z.infer<typeof childInput>) {
  await ownedModel(actor, input.modelId);
  const scoped = and(eq(quantities.id, input.id), eq(quantities.modelId, input.modelId));
  const [found] = await db.select({ id: quantities.id }).from(quantities).where(scoped);
  if (!found) throw new AppError("Quantity not found", 404);
  await db.batch([
    db.delete(constraintTerms).where(eq(constraintTerms.quantityId, input.id)),
    db.delete(quantities).where(scoped),
    bump(input.modelId),
  ]);
}

export async function saveConstraint(
  actor: Actor,
  input: z.infer<typeof constraintInput>,
) {
  await ownedModel(actor, input.modelId);
  const [existing, qs] = await Promise.all([
    db
      .select({ id: constraints.id, nameKey: constraints.nameKey })
      .from(constraints)
      .where(eq(constraints.modelId, input.modelId)),
    db
      .select({ id: quantities.id })
      .from(quantities)
      .where(eq(quantities.modelId, input.modelId)),
  ]);
  if (input.id && !existing.some((c) => c.id === input.id)) {
    throw new AppError("Constraint not found", 404);
  }
  if (existing.some((c) => c.nameKey === key(input.name) && c.id !== input.id)) {
    throw new AppError(`A constraint named “${input.name}” already exists`, 400);
  }
  if (!input.id && existing.length >= LIMITS.constraints) {
    throw new AppError(`A model holds at most ${LIMITS.constraints} constraints`, 400);
  }
  const own = new Set(qs.map((q) => q.id));
  const terms = new Map<string, number>();
  for (const term of input.terms) {
    if (!own.has(term.quantityId)) {
      throw new AppError("A term refers to a quantity outside this model", 400);
    }
    if (term.coef !== 0) terms.set(term.quantityId, term.coef);
  }
  if (terms.size === 0) {
    throw new AppError("Give at least one quantity a coefficient", 400);
  }
  const constraintId = input.id ?? crypto.randomUUID();
  const values = { name: input.name, nameKey: key(input.name), op: input.op, limit: input.limit };
  const termRows = [...terms].map(([quantityId, coef]) => ({ constraintId, quantityId, coef }));
  await db.batch([
    input.id
      ? db
          .update(constraints)
          .set(values)
          .where(and(eq(constraints.id, input.id), eq(constraints.modelId, input.modelId)))
      : db.insert(constraints).values({
          id: constraintId,
          modelId: input.modelId,
          position: existing.length,
          ...values,
        }),
    db.delete(constraintTerms).where(eq(constraintTerms.constraintId, constraintId)),
    db.insert(constraintTerms).values(termRows),
    bump(input.modelId),
  ]);
}

export async function setConstraintEnabled(
  actor: Actor,
  input: z.infer<typeof toggleInput>,
) {
  await ownedModel(actor, input.modelId);
  const scoped = and(eq(constraints.id, input.id), eq(constraints.modelId, input.modelId));
  const [found] = await db.select({ enabled: constraints.enabled }).from(constraints).where(scoped);
  if (!found) throw new AppError("Constraint not found", 404);
  if (found.enabled === input.enabled) return;
  await db.batch([
    db.update(constraints).set({ enabled: input.enabled }).where(scoped),
    bump(input.modelId),
  ]);
}

export async function deleteConstraint(actor: Actor, input: z.infer<typeof childInput>) {
  await ownedModel(actor, input.modelId);
  const scoped = and(eq(constraints.id, input.id), eq(constraints.modelId, input.modelId));
  const [found] = await db.select({ id: constraints.id }).from(constraints).where(scoped);
  if (!found) throw new AppError("Constraint not found", 404);
  await db.batch([
    db.delete(constraintTerms).where(eq(constraintTerms.constraintId, input.id)),
    db.delete(constraints).where(scoped),
    bump(input.modelId),
  ]);
}

// ---- Runs ----

export interface Snapshot {
  sense: "minimize" | "maximize";
  quantities: {
    name: string;
    unit: string;
    kind: "continuous" | "integer" | "binary";
    lower: number;
    upper: number | null;
    cost: number;
  }[];
  constraints: {
    name: string;
    op: "<=" | ">=" | "=";
    limit: number;
    enabled: boolean;
    terms: { quantity: string; coef: number }[];
  }[];
}

export interface RunResult {
  values: { name: string; unit: string; value: number }[];
  room: { name: string; op: "<=" | ">=" | "="; limit: number; lhs: number; room: number }[];
}

function listRuns(modelId: string) {
  return db
    .select({
      id: runs.id,
      number: runs.number,
      status: runs.status,
      objective: runs.objective,
      durationMs: runs.durationMs,
      modelVersion: runs.modelVersion,
      overridden: runs.overridden,
      source: runs.source,
      approvedAt: runs.approvedAt,
      createdAt: runs.createdAt,
      runBy: users.email,
    })
    .from(runs)
    .innerJoin(users, eq(users.id, runs.userId))
    .where(eq(runs.modelId, modelId))
    .orderBy(desc(runs.number));
}

/** What the solver reads: the model's rows, by name. */
export async function loadSnapshot(model: ModelRow): Promise<Snapshot> {
  const [qs, cs, ts] = await Promise.all([
    db
      .select()
      .from(quantities)
      .where(eq(quantities.modelId, model.id))
      .orderBy(asc(quantities.position), asc(quantities.name)),
    db
      .select()
      .from(constraints)
      .where(eq(constraints.modelId, model.id))
      .orderBy(asc(constraints.position), asc(constraints.name)),
    db
      .select({
        constraintId: constraintTerms.constraintId,
        quantityId: constraintTerms.quantityId,
        coef: constraintTerms.coef,
      })
      .from(constraintTerms)
      .innerJoin(constraints, eq(constraints.id, constraintTerms.constraintId))
      .where(eq(constraints.modelId, model.id)),
  ]);
  const names = new Map(qs.map((q) => [q.id, q.name]));
  return {
    sense: model.sense,
    quantities: qs.map((q) => ({
      name: q.name,
      unit: q.unit,
      kind: q.kind,
      lower: q.lower,
      upper: q.upper,
      cost: q.cost,
    })),
    constraints: cs.map((c) => ({
      name: c.name,
      op: c.op,
      limit: c.limit,
      enabled: c.enabled,
      terms: ts
        .filter((t) => t.constraintId === c.id && names.has(t.quantityId))
        .map((t) => ({ quantity: names.get(t.quantityId)!, coef: t.coef })),
    })),
  };
}

/** Applies API overrides by name; an unknown name is refused. */
export function applyOverrides(snapshot: Snapshot, overrides: Overrides): Snapshot {
  const next = structuredClone(snapshot);
  for (const [name, change] of Object.entries(overrides.quantities ?? {})) {
    const q = next.quantities.find((x) => key(x.name) === key(name));
    if (!q) throw new AppError(`No quantity named “${name}”`, 400);
    if (change.lower !== undefined) q.lower = change.lower;
    if (change.upper !== undefined) q.upper = change.upper;
    if (change.cost !== undefined) q.cost = change.cost;
    if (q.upper !== null && q.upper < q.lower) {
      throw new AppError(`“${name}”: the upper bound is below the lower bound`, 400);
    }
  }
  for (const [name, change] of Object.entries(overrides.constraints ?? {})) {
    const c = next.constraints.find((x) => key(x.name) === key(name));
    if (!c) throw new AppError(`No constraint named “${name}”`, 400);
    if (change.limit !== undefined) c.limit = change.limit;
    if (change.enabled !== undefined) c.enabled = change.enabled;
  }
  return next;
}

export async function recordRun(
  actor: Actor,
  model: ModelRow,
  snapshot: Snapshot,
  outcome: { status: "optimal" | "infeasible" | "unbounded" | "limit"; objective: number | null; result: RunResult },
  meta: { source: "app" | "api"; overridden: boolean; durationMs: number },
) {
  await rememberUser(actor);
  const [last] = await db
    .select({ number: sql<number>`coalesce(max(${runs.number}), 0)` })
    .from(runs)
    .where(eq(runs.modelId, model.id));
  const row = {
    id: crypto.randomUUID(),
    modelId: model.id,
    number: (last?.number ?? 0) + 1,
    userId: actor.id,
    source: meta.source,
    status: outcome.status,
    objective: outcome.objective,
    durationMs: meta.durationMs,
    modelVersion: model.version,
    overridden: meta.overridden,
    snapshot: JSON.stringify(snapshot),
    result: JSON.stringify(outcome.result),
  };
  await db.batch([db.insert(runs).values(row), touch(model.id)]);
  return row;
}

export { visibleModel };

export async function getRun(actor: Actor, input: z.infer<typeof runInput>) {
  const model = await getModel(actor, input.modelId);
  if (!model) return null;
  const [run] = await db
    .select({
      id: runs.id,
      number: runs.number,
      status: runs.status,
      objective: runs.objective,
      durationMs: runs.durationMs,
      modelVersion: runs.modelVersion,
      overridden: runs.overridden,
      source: runs.source,
      approvedAt: runs.approvedAt,
      createdAt: runs.createdAt,
      snapshot: runs.snapshot,
      result: runs.result,
      runBy: users.email,
    })
    .from(runs)
    .innerJoin(users, eq(users.id, runs.userId))
    .where(and(eq(runs.id, input.runId), eq(runs.modelId, input.modelId)));
  if (!run) return null;
  return {
    model: {
      id: model.id,
      name: model.name,
      sense: model.sense,
      version: model.version,
      canEdit: model.canEdit,
      approvedRunId: model.decision?.id ?? null,
    },
    run: {
      ...run,
      snapshot: JSON.parse(run.snapshot) as Snapshot,
      result: JSON.parse(run.result) as RunResult,
    },
  };
}

export async function approveRun(actor: Actor, input: z.infer<typeof runInput>) {
  await ownedModel(actor, input.modelId);
  const scoped = and(eq(runs.id, input.runId), eq(runs.modelId, input.modelId));
  const [run] = await db.select({ status: runs.status }).from(runs).where(scoped);
  if (!run) throw new AppError("Run not found", 404);
  if (run.status !== "optimal") {
    throw new AppError("Only a run with an optimal result can be approved", 400);
  }
  await db.batch([
    db
      .update(runs)
      .set({ approvedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` })
      .where(scoped),
    db
      .update(models)
      .set({ approvedRunId: input.runId })
      .where(and(eq(models.id, input.modelId), eq(models.ownerId, actor.id))),
  ]);
}

export async function compareRuns(actor: Actor, input: z.infer<typeof compareInput>) {
  const [a, b] = await Promise.all([
    getRun(actor, { modelId: input.modelId, runId: input.a }),
    getRun(actor, { modelId: input.modelId, runId: input.b }),
  ]);
  if (!a || !b) return null;
  return { model: a.model, a: a.run, b: b.run };
}

export async function getDecision(actor: Actor, modelId: string) {
  const model = await visibleModel(actor, modelId);
  if (!model.approvedRunId) return { modelId, decision: null };
  const [run] = await db
    .select()
    .from(runs)
    .where(and(eq(runs.id, model.approvedRunId), eq(runs.modelId, modelId)));
  if (!run) return { modelId, decision: null };
  const result = JSON.parse(run.result) as RunResult;
  return {
    modelId,
    decision: {
      runId: run.id,
      number: run.number,
      status: run.status,
      objective: run.objective,
      values: Object.fromEntries(result.values.map((v) => [v.name, v.value])),
      approvedAt: run.approvedAt,
      computedAt: run.createdAt,
      outOfDate: run.modelVersion !== model.version,
    },
  };
}
