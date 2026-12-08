import { createFileRoute } from "@tanstack/react-router";
import { handleApi } from "@/server/api";
import { getDecision } from "@/server/models";

// GET /api/models/:id/decision: the approved run, or null.
export const Route = createFileRoute("/api/models/$modelId/decision")({
  server: {
    handlers: {
      GET: ({ request, params }: { request: Request; params: { modelId: string } }) =>
        handleApi(request, async (actor) => ({
          body: await getDecision(actor, params.modelId),
        })),
    },
  },
});
