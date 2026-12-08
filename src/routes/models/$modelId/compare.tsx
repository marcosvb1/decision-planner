import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { AppShell } from "@/client/components/AppShell";
import { ModelNotFound } from "@/client/components/NotFoundState";
import { BackLink, PageHeader } from "@/client/components/PageHeader";
import { RunStatusBadge } from "@/client/components/RunStatusBadge";
import {
  Table,
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { formatNumber, formatWhen } from "@/client/lib/format";
import { compareRuns } from "@/serverFunctions/models";

const search = z.object({ a: z.string(), b: z.string() });

export const Route = createFileRoute("/models/$modelId/compare")({
  validateSearch: (raw) => search.parse(raw),
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps }) =>
    compareRuns({ data: { modelId: params.modelId, a: deps.a, b: deps.b } }).catch(() => null),
  head: () => ({ meta: [{ title: "Compare runs · Decision Planner" }] }),
  component: ComparePage,
});

function diff(a: number | null | undefined, b: number | null | undefined) {
  if (a === null || a === undefined || b === null || b === undefined) return "—";
  const d = b - a;
  if (Math.abs(d) < 1e-9) return "0";
  return `${d > 0 ? "+" : "−"}${formatNumber(Math.abs(d))}`;
}

function ComparePage() {
  const data = Route.useLoaderData();
  if (!data) return <ModelNotFound />;
  const { model, a, b } = data;
  const names = [
    ...new Set([...a.result.values.map((v) => v.name), ...b.result.values.map((v) => v.name)]),
  ];
  const valueOf = (run: typeof a, name: string) =>
    run.result.values.find((v) => v.name === name)?.value;

  return (
    <AppShell>
      <PageHeader
        backLink={
          <BackLink to="/models/$modelId" params={{ modelId: model.id }}>
            {model.name}
          </BackLink>
        }
        title={`Run ${a.number} and run ${b.number}`}
      />
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead />
              <TableHead className="text-right">Run {a.number}</TableHead>
              <TableHead className="text-right">Run {b.number}</TableHead>
              <TableHead className="text-right">Change</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="text-muted-foreground">When</TableCell>
              <TableCell className="text-right text-muted-foreground">{formatWhen(a.createdAt)}</TableCell>
              <TableCell className="text-right text-muted-foreground">{formatWhen(b.createdAt)}</TableCell>
              <TableCell />
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground">Status</TableCell>
              <TableCell className="text-right">
                <RunStatusBadge status={a.status} />
              </TableCell>
              <TableCell className="text-right">
                <RunStatusBadge status={b.status} />
              </TableCell>
              <TableCell />
            </TableRow>
            <TableRow data-testid="compare-objective" className="font-semibold">
              <TableCell>Objective</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(a.objective)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(b.objective)}</TableCell>
              <TableCell className="text-right tabular-nums">{diff(a.objective, b.objective)}</TableCell>
            </TableRow>
            {names.map((name) => (
              <TableRow key={name} data-testid="compare-row">
                <TableCell>{name}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(valueOf(a, name))}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(valueOf(b, name))}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {diff(valueOf(a, name), valueOf(b, name))}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </AppShell>
  );
}
