import { Badge } from "@/client/components/ui/badge";

type Status = "optimal" | "infeasible" | "unbounded" | "limit";

const LOOK: Record<Status, { label: string; variant: "success" | "destructive" | "warning" }> = {
  optimal: { label: "Optimal", variant: "success" },
  infeasible: { label: "Infeasible", variant: "destructive" },
  unbounded: { label: "Unbounded", variant: "warning" },
  limit: { label: "Stopped early", variant: "warning" },
};

export function RunStatusBadge({
  status,
  testId,
}: {
  status: Status | string | null;
  testId?: string;
}) {
  if (!status || !(status in LOOK)) {
    return (
      <Badge variant="outline" data-testid={testId}>
        Not run
      </Badge>
    );
  }
  const look = LOOK[status as Status];
  return (
    <Badge variant={look.variant} data-testid={testId}>
      {look.label}
    </Badge>
  );
}
