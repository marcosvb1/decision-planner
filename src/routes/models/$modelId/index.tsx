import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { GitCompare, Pencil, Play, Plus, Share2, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/client/components/AppShell";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { EmptyState } from "@/client/components/EmptyState";
import { ModelNotFound } from "@/client/components/NotFoundState";
import { BackLink, PageHeader } from "@/client/components/PageHeader";
import { RunStatusBadge } from "@/client/components/RunStatusBadge";
import { ConstraintDialog } from "@/client/components/model/ConstraintDialog";
import { ModelDialog } from "@/client/components/model/ModelDialog";
import { QuantityDialog } from "@/client/components/model/QuantityDialog";
import type {
  ConstraintRow,
  ModelDetail,
  QuantityRow,
} from "@/client/components/model/types";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { Checkbox } from "@/client/components/ui/checkbox";
import { Switch } from "@/client/components/ui/switch";
import {
  Table,
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/client/components/ui/tabs";
import {
  errorMessage,
  formatNumber,
  formatTerms,
  formatWhen,
  KIND_LABEL,
  OP_SYMBOL,
} from "@/client/lib/format";
import {
  deleteConstraint,
  deleteModel,
  deleteQuantity,
  getModel,
  runSolver,
  shareModel,
  toggleConstraint,
} from "@/serverFunctions/models";

export const Route = createFileRoute("/models/$modelId/")({
  loader: ({ params }) => getModel({ data: { id: params.modelId } }),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Model"} · Decision Planner` }],
  }),
  component: ModelPage,
});

type Pending =
  | { kind: "edit-model" }
  | { kind: "delete-model" }
  | { kind: "quantity"; quantity: QuantityRow | null }
  | { kind: "delete-quantity"; quantity: QuantityRow }
  | { kind: "constraint"; constraint: ConstraintRow | null }
  | { kind: "delete-constraint"; constraint: ConstraintRow }
  | null;

function ModelPage() {
  const model = Route.useLoaderData();
  if (!model) return <ModelNotFound />;
  return <ModelView model={model} />;
}

function ModelView({ model }: { model: ModelDetail }) {
  const router = useRouter();
  const navigate = useNavigate();
  const [open, setOpen] = useState<Pending>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function act(label: string, work: () => Promise<unknown>) {
    setBusy(label);
    try {
      await work();
      await router.invalidate();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  async function solve() {
    setBusy("run");
    try {
      const { runId } = await runSolver({ data: { id: model.id } });
      await navigate({
        to: "/models/$modelId/runs/$runId",
        params: { modelId: model.id, runId },
      });
    } catch (cause) {
      toast.error(errorMessage(cause));
      setBusy(null);
    }
  }

  const close = () => setOpen(null);

  return (
    <AppShell>
      <PageHeader
        backLink={<BackLink to="/">Models</BackLink>}
        title={model.name}
        description={
          <div className="space-y-1">
            {model.description ? <p>{model.description}</p> : null}
            <p className="flex flex-wrap items-center gap-2">
              <span>{model.sense === "maximize" ? "Maximize" : "Minimize"}</span>
              <span aria-hidden>·</span>
              <span>{model.canEdit ? "Yours" : `Owner ${model.ownerEmail}`}</span>
              {model.shared ? (
                <Badge variant="soft" data-testid="shared-badge">
                  Shared with the team
                </Badge>
              ) : null}
            </p>
          </div>
        }
        actions={
          <>
            {model.canEdit ? (
              <>
                <Button
                  variant="outline"
                  data-testid="edit-model"
                  onClick={() => setOpen({ kind: "edit-model" })}
                >
                  <Pencil data-icon="inline-start" />
                  Edit
                </Button>
                <Button
                  variant="outline"
                  data-testid="share-model"
                  pending={busy === "share"}
                  onClick={() =>
                    act("share", () =>
                      shareModel({ data: { id: model.id, shared: !model.shared } }),
                    )
                  }
                >
                  <Share2 data-icon="inline-start" />
                  {model.shared ? "Stop sharing" : "Share"}
                </Button>
              </>
            ) : null}
            {model.canDelete ? (
              <Button
                variant="outline"
                data-testid="delete-model"
                onClick={() => setOpen({ kind: "delete-model" })}
              >
                <Trash2 data-icon="inline-start" />
                Delete
              </Button>
            ) : null}
            <Button data-testid="run-solver" pending={busy === "run"} onClick={solve}>
              <Play data-icon="inline-start" />
              Run solver
            </Button>
          </>
        }
      />

      <CurrentDecision model={model} />

      <Tabs defaultValue="quantities">
        <TabsList>
          <TabsTrigger value="quantities">Quantities</TabsTrigger>
          <TabsTrigger value="constraints">Constraints</TabsTrigger>
          <TabsTrigger value="runs">Runs</TabsTrigger>
        </TabsList>
        <TabsContent value="quantities" className="space-y-3 pt-3">
          {model.canEdit ? (
            <Button
              variant="outline"
              data-testid="add-quantity"
              onClick={() => setOpen({ kind: "quantity", quantity: null })}
            >
              <Plus data-icon="inline-start" />
              Add quantity
            </Button>
          ) : null}
          <QuantitiesTable
            model={model}
            onEdit={(quantity) => setOpen({ kind: "quantity", quantity })}
            onDelete={(quantity) => setOpen({ kind: "delete-quantity", quantity })}
          />
        </TabsContent>
        <TabsContent value="constraints" className="space-y-3 pt-3">
          {model.canEdit ? (
            <Button
              variant="outline"
              data-testid="add-constraint"
              disabled={model.quantities.length === 0}
              onClick={() => setOpen({ kind: "constraint", constraint: null })}
            >
              <Plus data-icon="inline-start" />
              Add constraint
            </Button>
          ) : null}
          <ConstraintsTable
            model={model}
            onToggle={(constraint, enabled) =>
              act(`toggle-${constraint.id}`, () =>
                toggleConstraint({
                  data: { modelId: model.id, id: constraint.id, enabled },
                }),
              )
            }
            onEdit={(constraint) => setOpen({ kind: "constraint", constraint })}
            onDelete={(constraint) =>
              setOpen({ kind: "delete-constraint", constraint })
            }
          />
        </TabsContent>
        <TabsContent value="runs" className="pt-3">
          <RunsTable model={model} />
        </TabsContent>
      </Tabs>

      {open?.kind === "edit-model" ? <ModelDialog model={model} onClose={close} /> : null}
      {open?.kind === "quantity" ? (
        <QuantityDialog model={model} quantity={open.quantity} onClose={close} />
      ) : null}
      {open?.kind === "constraint" ? (
        <ConstraintDialog model={model} constraint={open.constraint} onClose={close} />
      ) : null}
      {open?.kind === "delete-model" ? (
        <ConfirmDialog
          title={`Delete “${model.name}”?`}
          confirmLabel="Delete model"
          destructive
          pending={busy === "delete-model"}
          onClose={close}
          onConfirm={async () => {
            setBusy("delete-model");
            try {
              await deleteModel({ data: { id: model.id } });
              await navigate({ to: "/" });
            } catch (cause) {
              toast.error(errorMessage(cause));
              setBusy(null);
            }
          }}
        >
          Its quantities, constraints and run history are deleted too.
        </ConfirmDialog>
      ) : null}
      {open?.kind === "delete-quantity" ? (
        <ConfirmDialog
          title={`Delete “${open.quantity.name}”?`}
          confirmLabel="Delete quantity"
          destructive
          pending={busy === "delete"}
          onClose={close}
          onConfirm={() =>
            act("delete", () =>
              deleteQuantity({ data: { modelId: model.id, id: open.quantity.id } }),
            ).then(close)
          }
        >
          It is removed from every constraint that uses it.
        </ConfirmDialog>
      ) : null}
      {open?.kind === "delete-constraint" ? (
        <ConfirmDialog
          title={`Delete “${open.constraint.name}”?`}
          confirmLabel="Delete constraint"
          destructive
          pending={busy === "delete"}
          onClose={close}
          onConfirm={() =>
            act("delete", () =>
              deleteConstraint({
                data: { modelId: model.id, id: open.constraint.id },
              }),
            ).then(close)
          }
        />
      ) : null}
    </AppShell>
  );
}

function CurrentDecision({ model }: { model: ModelDetail }) {
  const decision = model.decision;
  if (!decision) {
    return (
      <EmptyState
        title="No approved decision yet"
        description={
          model.canEdit
            ? "Run the solver, then approve the result you want to act on."
            : undefined
        }
      />
    );
  }
  return (
    <Card data-testid="current-decision">
      <CardHeader>
        <CardTitle>Current decision</CardTitle>
        <CardDescription>
          Run {decision.number} · approved {formatWhen(decision.approvedAt)}
        </CardDescription>
        <CardAction>
          {decision.outOfDate ? (
            <Badge variant="warning" data-testid="decision-stale">
              Out of date
            </Badge>
          ) : (
            <Badge variant="success">Up to date</Badge>
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        {decision.outOfDate ? (
          <p className="text-sm text-muted-foreground">
            The model changed after this run. Run the solver again to update it.
          </p>
        ) : null}
        <div className="text-2xl font-semibold tabular-nums">
          {formatNumber(decision.objective)}
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
          {decision.values.map((v) => (
            <div key={v.name} className="flex justify-between gap-2">
              <dt className="truncate text-muted-foreground">{v.name}</dt>
              <dd className="tabular-nums">{formatNumber(v.value)}</dd>
            </div>
          ))}
        </dl>
        <Button
          variant="link"
          className="px-0"
          render={
            <Link
              to="/models/$modelId/runs/$runId"
              params={{ modelId: model.id, runId: decision.id }}
            />
          }
        >
          Open run {decision.number}
        </Button>
      </CardContent>
    </Card>
  );
}

function QuantitiesTable({
  model,
  onEdit,
  onDelete,
}: {
  model: ModelDetail;
  onEdit: (q: QuantityRow) => void;
  onDelete: (q: QuantityRow) => void;
}) {
  if (model.quantities.length === 0) {
    return (
      <EmptyState
        variant="plain"
        title="No quantities yet"
        description="Quantities are the amounts the solver decides, such as units to make or people per shift."
      />
    );
  }
  return (
    <TableCard>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Range</TableHead>
            <TableHead className="text-right">
              {model.sense === "maximize" ? "Value" : "Cost"} per unit
            </TableHead>
            {model.canEdit ? <TableHead className="w-20" /> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {model.quantities.map((q) => (
            <TableRow key={q.id} data-testid="quantity-row">
              <TableCell>
                <span className="font-medium">{q.name}</span>
                {q.unit ? <span className="text-muted-foreground"> ({q.unit})</span> : null}
              </TableCell>
              <TableCell className="text-muted-foreground">{KIND_LABEL[q.kind]}</TableCell>
              <TableCell className="tabular-nums text-muted-foreground">
                {q.kind === "binary"
                  ? "0 or 1"
                  : `${formatNumber(q.lower)} to ${q.upper === null ? "no limit" : formatNumber(q.upper)}`}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(q.cost)}</TableCell>
              {model.canEdit ? (
                <TableCell>
                  <RowButtons name={q.name} onEdit={() => onEdit(q)} onDelete={() => onDelete(q)} />
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableCard>
  );
}

function ConstraintsTable({
  model,
  onToggle,
  onEdit,
  onDelete,
}: {
  model: ModelDetail;
  onToggle: (c: ConstraintRow, enabled: boolean) => void;
  onEdit: (c: ConstraintRow) => void;
  onDelete: (c: ConstraintRow) => void;
}) {
  if (model.constraints.length === 0) {
    return (
      <EmptyState
        variant="plain"
        title="No constraints yet"
        description="Constraints are the limits the decision must respect, such as machine hours, budget or demand."
      />
    );
  }
  const names = new Map(model.quantities.map((q) => [q.id, q.name]));
  return (
    <TableCard>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">On</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Rule</TableHead>
            {model.canEdit ? <TableHead className="w-20" /> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {model.constraints.map((c) => (
            <TableRow
              key={c.id}
              data-testid="constraint-row"
              className={c.enabled ? undefined : "text-muted-foreground"}
            >
              <TableCell>
                <Switch
                  aria-label={`Use ${c.name}`}
                  checked={c.enabled}
                  disabled={!model.canEdit}
                  onCheckedChange={(enabled) => onToggle(c, enabled)}
                />
              </TableCell>
              <TableCell className="font-medium">{c.name}</TableCell>
              <TableCell className="tabular-nums">
                {formatTerms(
                  c.terms.map((t) => ({ coef: t.coef, name: names.get(t.quantityId) ?? "?" })),
                )}{" "}
                {OP_SYMBOL[c.op]} {formatNumber(c.limit)}
              </TableCell>
              {model.canEdit ? (
                <TableCell>
                  <RowButtons name={c.name} onEdit={() => onEdit(c)} onDelete={() => onDelete(c)} />
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableCard>
  );
}

function RowButtons({
  name,
  onEdit,
  onDelete,
}: {
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${name}`} onClick={onEdit}>
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete ${name}`}
        className="text-muted-foreground hover:text-destructive"
        onClick={onDelete}
      >
        <Trash2 />
      </Button>
    </div>
  );
}

function RunsTable({ model }: { model: ModelDetail }) {
  const navigate = useNavigate();
  const [picked, setPicked] = useState<string[]>([]);
  if (model.runs.length === 0) {
    return (
      <EmptyState
        variant="plain"
        title="No runs yet"
      />
    );
  }
  const toggle = (id: string, on: boolean) =>
    setPicked((prev) =>
      on ? [...prev.filter((p) => p !== id), id].slice(-2) : prev.filter((p) => p !== id),
    );
  return (
    <div className="space-y-3">
      <Button
        variant="outline"
        data-testid="compare-runs"
        disabled={picked.length !== 2}
        onClick={() => {
          const [a, b] = [...picked].sort(
            (x, y) =>
              model.runs.findIndex((r) => r.id === y) - model.runs.findIndex((r) => r.id === x),
          );
          void navigate({
            to: "/models/$modelId/compare",
            params: { modelId: model.id },
            search: { a: a!, b: b! },
          });
        }}
      >
        <GitCompare data-icon="inline-start" />
        Compare selected
      </Button>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10" />
              <TableHead>Run</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Objective</TableHead>
              <TableHead className="hidden sm:table-cell">By</TableHead>
              <TableHead className="hidden md:table-cell">When</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {model.runs.map((run) => (
              <TableRow key={run.id} data-testid="run-row" data-run-id={run.id}>
                <TableCell>
                  <Checkbox
                    aria-label={`Compare run ${run.number}`}
                    checked={picked.includes(run.id)}
                    onCheckedChange={(on) => toggle(run.id, on)}
                  />
                </TableCell>
                <TableCell>
                  <Link
                    to="/models/$modelId/runs/$runId"
                    params={{ modelId: model.id, runId: run.id }}
                    className="font-medium hover:underline"
                  >
                    Run {run.number}
                  </Link>
                  {model.decision?.id === run.id ? (
                    <Badge variant="soft" className="ml-2">
                      Current
                    </Badge>
                  ) : null}
                  {run.source === "api" ? (
                    <Badge variant="outline" className="ml-2">
                      API
                    </Badge>
                  ) : null}
                </TableCell>
                <TableCell>
                  <RunStatusBadge status={run.status} />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(run.objective)}
                </TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">
                  {run.runBy}
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">
                  {formatWhen(run.createdAt)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </div>
  );
}
