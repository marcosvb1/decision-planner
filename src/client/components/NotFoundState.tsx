import { Link } from "@tanstack/react-router";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { Button } from "@/client/components/ui/button";

export function ModelNotFound() {
  return (
    <AppShell>
      <PageHeader title="Model not found" />
      <EmptyState
        kind="error"
        title="This model doesn't exist or isn't shared with you"
        action={
          <Button variant="outline" render={<Link to="/" />}>
            All models
          </Button>
        }
      />
    </AppShell>
  );
}
