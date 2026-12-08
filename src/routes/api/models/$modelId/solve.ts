import { createFileRoute } from "@tanstack/react-router";
import { handleApi, readJson } from "@/server/api";
import { overridesInput, parse } from "@/server/models";
import { solveModel } from "@/server/solve";

// POST /api/models/:id/solve with optional overrides; the run is saved.
export const Route = createFileRoute("/api/models/$modelId/solve")({
  server: {
    handlers: {
      POST: ({ request, params }: { request: Request; params: { modelId: string } }) =>
        handleApi(request, async (actor) => {
          const overrides = parse(overridesInput, await readJson(request));
          const { run, outcome } = await solveModel(actor, params.modelId, {
            source: "api",
            overrides,
          });
          return {
            status: 201,
            body: {
              id: run.id,
              number: run.number,
              status: outcome.status,
              objective: outcome.objective,
              values: Object.fromEntries(outcome.result.values.map((v) => [v.name, v.value])),
              room: Object.fromEntries(outcome.result.room.map((r) => [r.name, r.room])),
              durationMs: run.durationMs,
              overridden: run.overridden,
            },
          };
        }),
    },
  },
});
