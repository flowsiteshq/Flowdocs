import { useRef, useState } from "react";
import { Link } from "wouter";
import { CheckCircle2, Copy, Mail, Plus, ShieldCheck, UsersRound } from "lucide-react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { Button } from "@/components/ui/button";
import { FlowBrand } from "@/components/FlowBrand";
import WorkspacePersonForm, { type WorkspacePersonInput } from "@/components/WorkspacePersonForm";

type Invitation = { inviteUrl: string; deliveryStatus: "sent" | "failed" | "manual"; email: string };
export default function TeamPage() {
  const utils = trpc.useUtils();
  const access = trpc.team.current.useQuery();
  const team = trpc.team.list.useQuery();
  const workspace = trpc.workspace.preferences.useQuery();
  const invite = trpc.team.invite.useMutation();
  const resend = trpc.team.resend.useMutation();
  const revoke = trpc.team.revoke.useMutation();
  const updateRole = trpc.team.updateRole.useMutation();
  const [formOpen, setFormOpen] = useState(false);
  const [lastInvitation, setLastInvitation] = useState<Invitation | null>(null);
  const [removing, setRemoving] = useState<{ id: number; name: string } | null>(null);
  const inviteButton = useRef<HTMLButtonElement>(null);
  const busy = invite.isPending || resend.isPending || revoke.isPending || updateRole.isPending;
  const closeForm = () => { setFormOpen(false); requestAnimationFrame(() => inviteButton.current?.focus()); };
  const recordInvitation = (result: Invitation) => {
    setLastInvitation(result); void utils.team.list.invalidate();
    toast[result.deliveryStatus === "sent" ? "success" : "info"](result.deliveryStatus === "sent" ? "Invitation accepted by the email provider." : "Invitation created. Use the private link below or retry delivery.");
  };
  const sendInvitation = async ({ name, email, role }: WorkspacePersonInput) => { recordInvitation(await invite.mutateAsync({ name, email, role: role ?? "member" })); closeForm(); };
  const active = team.data?.filter(member => !member.revokedAt && member.inviteStatus === "active").length ?? 0;
  const pending = team.data?.filter(member => !member.revokedAt && member.inviteStatus === "invited").length ?? 0;
  const manage = !!access.data?.canManageTeam;
  return <div className="page-stack compact-page">
    <div className="page-header"><div><p className="eyebrow">TEAM</p><h1>Work in good company.</h1><p>One shared workspace for your documents, contacts and waivers.</p></div>{manage && <Button ref={inviteButton} className="flow-button flow-button-dark" aria-expanded={formOpen} aria-controls={formOpen ? "new-team-form" : undefined} onClick={() => setFormOpen(true)}><Plus size={17} /> Invite member</Button>}</div>
    {formOpen && manage && <WorkspacePersonForm kind="team" onCancel={closeForm} onSave={sendInvitation} />}
    {lastInvitation && <section role="status" className="panel p-5 space-y-3"><div className="flex items-start gap-3"><Mail size={22} /><div><strong>{lastInvitation.deliveryStatus === "sent" ? "Invitation email accepted" : lastInvitation.deliveryStatus === "failed" ? "Email delivery could not be confirmed" : "Share the private invitation"}</strong><p className="text-sm mt-1">{lastInvitation.email} can accept with their matching verified Google account. The link expires in 7 days.</p></div></div><Button variant="outline" onClick={() => navigator.clipboard.writeText(new URL(lastInvitation.inviteUrl, window.location.origin).href).then(() => toast.success("Private invitation link copied.")).catch(() => toast.error("Copy is unavailable in this browser."))}><Copy size={16} /> Copy invitation link</Button><button className="ml-4 text-sm underline" onClick={() => setLastInvitation(null)}>Dismiss</button></section>}
    <section className="team-summary"><div><span className="eyebrow">YOUR WORKSPACE</span><h2>{workspace.data?.workspaceName ?? "Workspace"}</h2><p>{active + 1} active {active ? "people" : "person"} · {pending} pending {pending === 1 ? "invitation" : "invitations"}</p></div><UsersRound size={24} /></section>
    <section className="panel p-5"><div className="flex items-start gap-3"><ShieldCheck size={21} /><p className="text-sm"><strong>Members</strong> manage documents, contacts and waivers. <strong>Admins</strong> also manage profile and branding. The <strong>owner</strong> controls team access, billing and payment accounts. Removing access takes effect on subsequent requests.</p></div></section>
    <section className="panel team-list">
      <div className="team-row py-4"><span className="avatar-chip large">OW</span><div><strong>{access.data?.ownerName || "Workspace owner"}</strong><p>Owns this workspace</p></div><span className="team-role">Owner</span><span className="status-pill status-completed">Active</span><span /></div>
      {team.isLoading ? <p className="p-6" role="status">Loading your team…</p> : team.isError ? <p className="p-6" role="alert">{team.error.message}</p> : !team.data?.length ? <p className="p-6">No additional team members yet.{manage ? " Invite a colleague to get started." : " The owner can invite colleagues."}</p> : team.data.map(member => {
        const expired = member.inviteStatus === "invited" && !!member.inviteExpiresAt && new Date(member.inviteExpiresAt) <= new Date();
        const label = member.revokedAt ? "Access removed" : member.inviteStatus === "active" ? "Active" : expired ? "Expired" : member.deliveryStatus === "sent" ? "Invited" : member.deliveryStatus === "failed" ? "Delivery failed" : "Awaiting invitation";
        return <div className="team-row !flex !flex-wrap !gap-3 py-4" key={member.id}><span className="avatar-chip large">{member.name.slice(0, 2).toUpperCase()}</span><div className="min-w-0 flex-1 basis-40"><strong>{member.name}</strong><p className="break-all">{member.email}</p></div>{manage && !member.revokedAt ? <select aria-label={`Role for ${member.name}`} value={member.role} disabled={busy} className="rounded-lg border p-2 text-sm" onChange={event => updateRole.mutate({ id: member.id, role: event.target.value as "admin" | "member" }, { onSuccess: () => { void utils.team.list.invalidate(); toast.success("Workspace role updated."); }, onError: error => toast.error(error.message) })}><option value="member">Member</option><option value="admin">Admin</option></select> : <span className="team-role">{member.role}</span>}<span className={label === "Active" ? "status-pill status-completed" : "status-pill status-draft"}>{label}</span>{manage && <div className="flex flex-wrap gap-2">{(member.inviteStatus !== "active" || member.revokedAt) && <Button size="sm" variant="outline" disabled={busy} onClick={() => resend.mutate({ id: member.id }, { onSuccess: recordInvitation, onError: error => toast.error(error.message) })}>{member.revokedAt ? "Invite again" : "Send again"}</Button>}{!member.revokedAt && <Button size="sm" variant="outline" disabled={busy} onClick={() => setRemoving({ id: member.id, name: member.name })}>Remove access</Button>}</div>}</div>;
      })}
    </section>
    <AlertDialog.Root open={!!removing} onOpenChange={open => { if (!open) setRemoving(null); }}><AlertDialog.Portal><AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/40" /><AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-background p-6 shadow-xl"><AlertDialog.Title className="text-xl font-semibold">Remove {removing?.name}’s access?</AlertDialog.Title><AlertDialog.Description className="mt-3 text-sm text-muted-foreground">Their invitation will stop working and future requests to this workspace will be denied. Existing workspace documents remain saved. You can invite this person again later.</AlertDialog.Description><div className="mt-6 flex justify-end gap-3"><AlertDialog.Cancel asChild><Button variant="outline" disabled={revoke.isPending}>Cancel</Button></AlertDialog.Cancel><Button disabled={revoke.isPending} onClick={() => removing && revoke.mutate({ id: removing.id }, { onSuccess: () => { setRemoving(null); void utils.team.list.invalidate(); toast.success("Workspace access removed."); }, onError: error => toast.error(error.message) })}>Remove access</Button></div></AlertDialog.Content></AlertDialog.Portal></AlertDialog.Root>
  </div>;
}

export function TeamInvitePage({ token }: { token: string }) {
  const { user, loading, logout } = useAuth();
  const preview = trpc.team.preview.useQuery({ token }, { retry: false });
  const accept = trpc.team.accept.useMutation({ onSuccess: () => window.location.replace("/dashboard") });
  return <div className="min-h-screen bg-slate-50 p-6 text-slate-900"><div className="mx-auto max-w-xl"><Link href="/"><FlowBrand /></Link><main className="mt-12 rounded-2xl border bg-white p-6 shadow-sm sm:p-10"><UsersRound className="mb-5 text-blue-600" size={34} /><h1 className="text-3xl font-semibold">Join a FlowDocs workspace</h1>{preview.isPending ? <p className="mt-5" role="status">Checking your invitation…</p> : preview.isError ? <div role="alert" className="mt-5"><p>{preview.error.message}</p><Link className="mt-6 inline-block text-blue-700 underline" href="/dashboard">Open your workspace</Link></div> : <><p className="mt-5 text-lg">You’re invited to <strong>{preview.data.workspaceName}</strong> as a <strong>{preview.data.role}</strong>.</p><p className="mt-3 text-sm">This invitation is for {preview.data.email} and expires {new Date(preview.data.expiresAt).toLocaleDateString()}. Accept with the matching verified Google account.</p><p className="mt-3 text-sm">You’ll share documents, contacts and waivers. {preview.data.role === "admin" && "Admins can also update profile and branding. "}Billing and team access remain controlled by the owner.</p>{loading ? <p className="mt-6" role="status">Checking your account…</p> : user ? <div className="mt-6 space-y-4"><p className="text-sm">Signed in as <strong>{user.email || user.name}</strong>.</p>{accept.error && <p role="alert" className="text-sm text-red-700">{accept.error.message}</p>}<Button disabled={accept.isPending} onClick={() => accept.mutate({ token })}><CheckCircle2 size={18} /> {accept.isPending ? "Joining…" : "Accept invitation"}</Button><button className="block text-sm text-blue-700 underline" disabled={accept.isPending} onClick={() => void logout().then(() => startLogin(`/team/invite/${token}`)).catch(() => toast.error("Unable to switch accounts. Please retry."))}>Use a different Google account</button></div> : <Button className="mt-6" onClick={() => startLogin(`/team/invite/${token}`)}>Sign in with Google to continue</Button>}</>}</main></div></div>;
}
