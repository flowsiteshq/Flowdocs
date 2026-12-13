import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { toast } from "sonner";

export default function WorkspaceSwitcher() {
  const { user } = useAuth();
  const workspaces = trpc.team.workspaces.useQuery(undefined, { enabled: !!user, retry: false });
  const select = trpc.team.selectWorkspace.useMutation({ onSuccess: () => window.location.replace("/dashboard"), onError: error => toast.error(error.message) });
  if (!user) return null;
  const choices = workspaces.data?.choices ?? [];
  const selected = workspaces.data?.selectedOwnerId ?? user.workspaceScopeId ?? user.id;
  return <div className="fd-workspace-switcher px-3 pb-3"><label className="block text-[11px] uppercase tracking-wider text-slate-300" htmlFor="workspace-switcher">Active workspace</label><select id="workspace-switcher" aria-label="Active workspace" className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-800 px-2 py-2 text-sm text-white" disabled={select.isPending || workspaces.isPending} value={selected} onChange={event => select.mutate({ ownerId: Number(event.target.value) })}>{!choices.some(choice => choice.ownerId === selected) && <option value={selected}>Workspace unavailable</option>}{choices.map(choice => <option key={choice.ownerId} value={choice.ownerId}>{choice.name} · {choice.role === "owner" ? "Your workspace" : choice.role}</option>)}</select>{workspaces.isError && <button className="mt-2 text-sm text-white underline" onClick={() => select.mutate({ ownerId: user.id })}>Return to your workspace</button>}</div>;
}
