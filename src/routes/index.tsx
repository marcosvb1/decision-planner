import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDownAZ, Clock, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { RunStatusBadge } from "@/client/components/RunStatusBadge";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import {
  Table,
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { formatWhen } from "@/client/lib/format";
import { getModels } from "@/serverFunctions/models";

export const Route = createFileRoute("/")({
  loader: () => getModels(),
  head: () => ({ meta: [{ title: "Decision models · Decision Planner" }] }),
  component: ModelList,
});

type Sort = "updated" | "name";

function ModelList() {
  const models = Route.useLoaderData();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("updated");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? models.filter((m) =>
          [m.name, m.description, m.ownerEmail].some((v) =>
            v.toLowerCase().includes(q),
          ),
        )
      : models;
    return [...filtered].sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : b.updatedAt.localeCompare(a.updatedAt),
    );
  }, [models, query, sort]);

  const newButton = (
    <Button data-testid="new-model" render={<Link to="/new" />}>
      <Plus data-icon="inline-start" />
      New model
    </Button>
  );

  return (
    <AppShell>
      <PageHeader title="Decision models" actions={newButton} />
      {models.length === 0 ? (
        <EmptyState
          title="No decision models yet"
          description="Start from a template or a blank model, then run the solver to get the best plan."
          action={newButton}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                data-testid="model-search"
                aria-label="Search models"
                placeholder="Search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="bg-card pl-9"
              />
            </div>
            <SegmentedToggle<Sort>
              showLabels
              value={sort}
              onChange={setSort}
              items={[
                { value: "updated", label: "Last changed", icon: <Clock /> },
                { value: "name", label: "Name", icon: <ArrowDownAZ /> },
              ]}
            />
          </div>
          {shown.length === 0 ? (
            <EmptyState
              kind="filtered"
              title="No models match your search"
            />
          ) : (
            <TableCard>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden sm:table-cell">Owner</TableHead>
                    <TableHead className="hidden md:table-cell">Last change</TableHead>
                    <TableHead>Latest run</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((model) => (
                    <TableRow
                      key={model.id}
                      data-testid="model-row"
                      data-model-id={model.id}
                    >
                      <TableCell>
                        <Link
                          to="/models/$modelId"
                          params={{ modelId: model.id }}
                          className="font-medium hover:underline"
                        >
                          {model.name}
                        </Link>
                        {model.shared ? (
                          <Badge variant="soft" className="ml-2">
                            Shared
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">
                        {model.mine ? "You" : model.ownerEmail}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground md:table-cell">
                        {formatWhen(model.updatedAt)}
                      </TableCell>
                      <TableCell>
                        <RunStatusBadge status={model.latestStatus} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableCard>
          )}
        </div>
      )}
    </AppShell>
  );
}
