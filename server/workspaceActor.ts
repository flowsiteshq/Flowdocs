import { AsyncLocalStorage } from "node:async_hooks";
import type { User } from "../drizzle/schema";

type Actor = Pick<User, "id" | "name" | "email">;
type Scope = Readonly<{ ownerId: number; actorName: string }>;
const requestActor = new AsyncLocalStorage<Scope>();
const clean = (value: string | null | undefined, maximum: number) => Array.from((value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim()).slice(0, maximum).join("");

export function formatWorkspaceActor(actor: Actor) {
  const name = clean(actor.name, 80), email = clean(actor.email, 140);
  const identity = name && email ? `${name} <${email}>` : name || email || "Workspace user";
  // Keep the stable account ID even when unusually long display names/emails
  // are abbreviated. documentEvents.actorName is a varchar(255).
  return `${identity} [account ${actor.id}]`;
}

export function runWithWorkspaceActor<T>(actor: Actor, ownerId: number, operation: () => T): T {
  return requestActor.run(Object.freeze({ ownerId, actorName: formatWorkspaceActor(actor) }), operation);
}

export function workspaceActorName(ownerId: number) {
  const scope = requestActor.getStore();
  // Never borrow another workspace's identity or retain the previous request's
  // actor when a service is called outside an authenticated workspace request.
  return scope?.ownerId === ownerId ? scope.actorName : "Workspace user";
}
