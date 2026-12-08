import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/client/components/AppShell";
import { ModelNotFound } from "@/client/components/NotFoundState";
import { BackLink, PageHeader } from "@/client/components/PageHeader";
import { RunStatusBadge } from "@/client/components/RunStatusBadge";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Table,
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import {
  errorMessage,
  formatNumber,
  formatTerms,
  formatWhen,
  KIND_LABEL,
  OP_SYMBOL,
} from "@/client/lib/format";
import { approveRun, getRun } from "@/serverFunctions/models";

export const Route = createFileRoute("/models/$modelId/runs/$runId")({
  loader: ({ params }) =>
    getRun({ data: { modelId: params.modelId, runId: params.runId } }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `Run ${loaderData.run.number} · ${loaderData.model.name}`
          : "Run · Decision Planner",
      },
    ],
  }),
  component: RunPage,
});

const OUTCOME: Record<string, string> = {
  infeasible: "No decision satisfies every enabled constraint. Loosen a limit, widen a range, or switch a constraint off.",
  unbounded: "The objective can improve without end. Add an upper bound or a constraint that limits it.",
  limit: "The search stopped before proving the best answer. The values shown are the best found.",
};

function RunPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  if (!data) return <ModelNotFound />;
  const { model, run } = data;
  const approved = model.approvedRunId === run.id;
  const snapshot = run.snapshot;

  async function approve() {
    setPending(true);
    try {
      await approveRun({ data: { modelId: model.id, runId: run.id } });
      await router.invalidate();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        backLink={
          <BackLink to="/models/$modelId" params={{ modelId: model.id }}>
            {model.name}
          </BackLink>
        }
        title={`Run ${run.number}`}
        description={
          <p data-testid="run-meta" className="flex flex-wrap items-center gap-2">
            <span>
              {run.runBy} · {formatWhen(run.createdAt)} · {formatNumber(run.durationMs)} ms
            </span>
            {run.source === "api" ? <Badge variant="outline">API</Badge> : null}
            {run.overridden ? <Badge variant="outline">Inputs overridden</Badge> : null}
          </p>
        }
        actions={
          approved ? (
            <Badge variant="success" data-testid="approved-badge">
              <Check />
              Current decision
            </Badge>
          ) : model.canEdit && run.status === "optimal" ? (
            <Button data-testid="approve-run" pending={pending} onClick={approve}>
              <Check data-icon="inline-start" />
              Approve as current decision
            </Button>
          ) : null
        }
      />

      <section className="flex flex-wrap items-end gap-6">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Status</p>
          <RunStatusBadge status={run.status} testId="run-status" />
        </div>
        {run.objective !== null ? (
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">
              {snapshot.sense === "maximize" ? "Maximized" : "Minimized"} objective
            </p>
            <p className="text-2xl font-semibold tabular-nums" data-testid="run-objective">
              {formatNumber(run.objective)}
            </p>
          </div>
        ) : null}
      </section>

      {OUTCOME[run.status] ? (
        <Alert variant={run.status === "limit" ? "default" : "destructive"}>
          <AlertDescription>{OUTCOME[run.status]}</AlertDescription>
        </Alert>
      ) : null}
      {approved && run.modelVersion !== model.version ? (
        <Alert>
          <AlertDescription>
            The model changed after this run. Run the solver again to update the decision.
          </AlertDescription>
        </Alert>
      ) : null}

      {run.result.values.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold tracking-tight">Decision</h2>
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quantity</TableHead>
                  <TableHead className="text-right">Value</TableHead>
                  <TableHead className="text-right">Contribution</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {run.result.values.map((v) => {
                  const cost = snapshot.quantities.find((q) => q.name === v.name)?.cost ?? 0;
                  return (
                    <TableRow key={v.name} data-testid="value-row">
                      <TableCell className="font-medium">{v.name}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(v.value)}
                        {v.unit ? <span className="text-muted-foreground"> {v.unit}</span> : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {formatNumber(cost * v.value)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableCard>
        </section>
      ) : null}

      {run.result.room.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold tracking-tight">Constraints</h2>
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Constraint</TableHead>
                  <TableHead className="text-right">Used</TableHead>
                  <TableHead className="text-right">Limit</TableHead>
                  <TableHead className="text-right">Room left</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {run.result.room.map((r) => (
                  <TableRow key={r.name} data-testid="room-row">
                    <TableCell className="font-medium">
                      {r.name}
                      {r.room === 0 ? (
                        <Badge variant="outline" className="ml-2">
                          Binding
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(r.lhs)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {OP_SYMBOL[r.op]} {formatNumber(r.limit)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(r.room)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        </section>
      ) : null}

      <details className="space-y-3" data-testid="run-inputs">
        <summary className="cursor-pointer text-base font-semibold tracking-tight">
          Inputs used
        </summary>
        <div className="space-y-2 pt-3 text-sm">
          <ul className="space-y-1">
            {snapshot.quantities.map((q) => (
              <li key={q.name}>
                <span className="font-medium">{q.name}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {KIND_LABEL[q.kind]} ·{" "}
                  {q.kind === "binary"
                    ? "0 or 1"
                    : `${formatNumber(q.lower)} to ${q.upper === null ? "no limit" : formatNumber(q.upper)}`}{" "}
                  · {formatNumber(q.cost)} per unit
                </span>
              </li>
            ))}
          </ul>
          <ul className="space-y-1">
            {snapshot.constraints.map((c) => (
              <li key={c.name} className={c.enabled ? undefined : "text-muted-foreground line-through"}>
                <span className="font-medium">{c.name}</span>:{" "}
                {formatTerms(c.terms.map((t) => ({ coef: t.coef, name: t.quantity })))}{" "}
                {OP_SYMBOL[c.op]} {formatNumber(c.limit)}
              </li>
            ))}
          </ul>
        </div>
      </details>
    </AppShell>
  );
}
