import { isAdmin, type EveryAppUser } from "@every-app/sdk/server";
import type { Actor } from "./models";

export function toActor(user: EveryAppUser): Actor {
  return { id: user.id, email: user.email, admin: isAdmin(user) };
}
