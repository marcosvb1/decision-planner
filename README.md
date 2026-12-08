# Decision Planner

Describe an operational decision as quantities, limits and a goal, let the solver compute the best answer, and approve it as your team's current plan. Other systems can run the solver and read the approved decision over HTTP.

Inspired by https://makkook.ai

Built with [oss.new](https://oss.new) for [EveryApp](https://github.com/every-app/every-app).

## Features

- Create, rename, share and delete decision models that minimize a cost or maximize a value.
- Define quantities with units, types and bounds, and named constraints you can switch off to try trade-offs.
- Run the solver for the provably best values, or learn that the model is infeasible or unbounded.
- Approve a run as the current decision, compare two runs, and see when the decision is out of date.
- Start a model from templates for production mix, batch sizing, shift staffing, shipping and supplier split.
- Call `POST /api/models/:id/solve` with optional overrides and `GET /api/models/:id/decision` with a Gateway personal access token.

Left out: accounts and sign-in, which your Gateway handles; live connectors to ERP and plant systems; industry-specific engines and forecasting; continuous streaming re-optimization; on-premise hosting.

## Setup

```sh
pnpm install
pnpm dev          # run locally behind a local Gateway
pnpm test         # solver unit tests
pnpm run deploy   # deploy to your EveryApp Gateway
```

The app needs no secrets or settings: it uses one D1 database, and sign-in comes from the Gateway.

API example, with a personal access token from your Gateway:

```sh
curl -X POST https://decision-planner.apps.example.com/api/models/<id>/solve \
  -H "Authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"quantities":{"Chairs":{"upper":80}},"constraints":{"Timber":{"limit":1200,"enabled":true}}}'
```

## Limitations

- A model holds at most 100 quantities and 100 constraints, and the solver runs inside one request; a large whole-number model can stop early and report the best answer found.
- Run times are measured by the Worker's clock, which advances only around database calls, so they are approximate.
