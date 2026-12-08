import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

/** People the app has seen, keyed by the Gateway's user id. */
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  createdAt: text("created_at").notNull().default(now),
});

export const models = sqliteTable(
  "models",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    sense: text("sense", { enum: ["minimize", "maximize"] }).notNull(),
    shared: integer("shared", { mode: "boolean" }).notNull().default(false),
    // Bumped by every change to what the solver reads.
    version: integer("version").notNull().default(1),
    approvedRunId: text("approved_run_id"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [index("models_owner_idx").on(t.ownerId)],
);

export const quantities = sqliteTable(
  "quantities",
  {
    id: text("id").primaryKey(),
    modelId: text("model_id")
      .notNull()
      .references(() => models.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    unit: text("unit").notNull().default(""),
    kind: text("kind", { enum: ["continuous", "integer", "binary"] }).notNull(),
    lower: real("lower").notNull().default(0),
    upper: real("upper"),
    cost: real("cost").notNull().default(0),
    position: integer("position").notNull().default(0),
  },
  (t) => [uniqueIndex("quantities_model_name_idx").on(t.modelId, t.nameKey)],
);

export const constraints = sqliteTable(
  "constraints",
  {
    id: text("id").primaryKey(),
    modelId: text("model_id")
      .notNull()
      .references(() => models.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    op: text("op", { enum: ["<=", ">=", "="] }).notNull(),
    limit: real("limit_value").notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    position: integer("position").notNull().default(0),
  },
  (t) => [uniqueIndex("constraints_model_name_idx").on(t.modelId, t.nameKey)],
);

export const constraintTerms = sqliteTable(
  "constraint_terms",
  {
    constraintId: text("constraint_id")
      .notNull()
      .references(() => constraints.id, { onDelete: "cascade" }),
    quantityId: text("quantity_id")
      .notNull()
      .references(() => quantities.id, { onDelete: "cascade" }),
    coef: real("coef").notNull(),
  },
  (t) => [primaryKey({ columns: [t.constraintId, t.quantityId] })],
);

export const runs = sqliteTable(
  "runs",
  {
    id: text("id").primaryKey(),
    modelId: text("model_id")
      .notNull()
      .references(() => models.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    source: text("source", { enum: ["app", "api"] }).notNull(),
    status: text("status", {
      enum: ["optimal", "infeasible", "unbounded", "limit"],
    }).notNull(),
    objective: real("objective"),
    durationMs: real("duration_ms").notNull(),
    modelVersion: integer("model_version").notNull(),
    overridden: integer("overridden", { mode: "boolean" })
      .notNull()
      .default(false),
    // JSON: the inputs the solver read, and what it returned.
    snapshot: text("snapshot").notNull(),
    result: text("result").notNull(),
    approvedAt: text("approved_at"),
    createdAt: text("created_at").notNull().default(now),
  },
  (t) => [index("runs_model_idx").on(t.modelId, t.number)],
);
