import { createFileRoute } from "@tanstack/react-router";
import { handleApi } from "@/server/api";
import { listModels, rememberUser } from "@/server/models";

// GET /api/models: the models the caller may see.
export const Route = createFileRoute("/api/models/")({
  server: {
    handlers: {
      GET: ({ request }: { request: Request }) =>
        handleApi(request, async (actor) => {
          await rememberUser(actor);
          const models = await listModels(actor);
          return {
            body: {
              models: models.map((model) => ({
                id: model.id,
                name: model.name,
                sense: model.sense,
                shared: model.shared,
                owner: model.ownerEmail,
                updatedAt: model.updatedAt,
                latestRunStatus: model.latestStatus,
              })),
            },
          };
        }),
    },
  },
});
