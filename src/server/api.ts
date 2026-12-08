import { getEveryAppUser } from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import { toActor } from "./actor";
import { AppError, type Actor } from "./models";

/** Answers an API request as the member the Gateway verified, mapping refusals to statuses. */
export async function handleApi(
  request: Request,
  work: (actor: Actor) => Promise<{ status?: number; body: unknown }>,
): Promise<Response> {
  const user = await getEveryAppUser(request, env);
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  try {
    const { status = 200, body } = await work(toActor(user));
    return Response.json(body, { status });
  } catch (error) {
    if (error instanceof AppError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("The body is not valid JSON", 400);
  }
}
