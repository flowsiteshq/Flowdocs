import React, { useId, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Building2, Check, Mail, ShieldCheck, UserPlus, UsersRound, X } from "lucide-react";
import { z } from "zod";
import "./workspace-person-form.css";

export type WorkspacePersonInput = { name: string; email: string; company?: string; role?: "admin" | "member" };
type Props = { kind: "contact" | "team"; onCancel: () => void; onSave: (input: WorkspacePersonInput) => Promise<void> };
const emailSchema = z.string().max(320).email();
export function validateWorkspacePersonForm(kind: Props["kind"], name: string, email: string, company: string) {
  const trimmedName = name.trim(), trimmedEmail = email.trim();
  const errors: { name?: string; email?: string; company?: string } = {};
  if (!trimmedName || trimmedName.length > 255) errors.name = "Enter a name (up to 255 characters).";
  if (!emailSchema.safeParse(trimmedEmail).success) errors.email = "Enter a valid email address.";
  if (kind === "contact" && company.trim().length > 255) errors.company = "Company must be at most 255 characters.";
  if (Object.keys(errors).length) return { success: false, errors } as const;
  return { success: true, input: { name: trimmedName, email: trimmedEmail, ...(kind === "contact" && company.trim() ? { company: company.trim() } : {}) } } as const;
}

export default function WorkspacePersonForm({ kind, onCancel, onSave }: Props) {
  const id = useId(), contact = kind === "contact";
  const [name, setName] = useState(""), [email, setEmail] = useState(""), [company, setCompany] = useState("");
  const [role, setRole] = useState<"admin" | "member">("member");
  const [errors, setErrors] = useState<{ name?: string; email?: string; company?: string; general?: string }>({});
  const [saving, setSaving] = useState(false);
  const busy = useRef(false), nameRef = useRef<HTMLInputElement>(null), emailRef = useRef<HTMLInputElement>(null), companyRef = useRef<HTMLInputElement>(null);
  const title = contact ? "Add a contact" : "Invite a team member";
  const clearError = (field: "name" | "email" | "company") => setErrors(previous => ({ ...previous, [field]: undefined, general: undefined }));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const result = validateWorkspacePersonForm(kind, name, email, company);
    if (!result.success) { setErrors(result.errors); (result.errors.name ? nameRef : result.errors.email ? emailRef : companyRef).current?.focus(); return; }
    setErrors({}); busy.current = true; setSaving(true);
    try { await onSave({ ...result.input, ...(!contact ? { role } : {}) }); }
    catch (error) { setErrors({ general: error instanceof Error ? error.message : contact ? "We couldn't save this contact. Your details are still here — please try again." : "We couldn't create this invitation. Your details are still here — please try again." }); }
    finally { busy.current = false; setSaving(false); }
  }
  const Icon = contact ? UserPlus : UsersRound;
  return <section id={contact ? "new-contact-form" : "new-team-form"} className="fd-person-form" aria-labelledby={`${id}-title`}>
    <div className="fd-person-form-header">
      <span className="fd-person-form-glyph"><Icon size={23} strokeWidth={1.8}/></span>
      <div className="fd-person-form-intro"><span className="fd-person-form-kicker">{contact ? "WORKSPACE CONTACTS" : "WORKSPACE TEAM"}</span><h2 id={`${id}-title`}>{title}</h2><p>{contact ? "Save a person you work with frequently for your next document." : "Send a private invitation to share this workspace."}</p></div>
      <button type="button" className="fd-person-close" aria-label="Close form" onClick={onCancel} disabled={saving}><X size={20}/></button>
    </div>
    <form noValidate onSubmit={submit} aria-busy={saving}>
      <div className="fd-person-fields">
        <div className="fd-person-field"><label htmlFor={`${id}-name`}>Full name <span aria-hidden="true">*</span></label><input ref={nameRef} id={`${id}-name`} autoFocus required maxLength={255} autoComplete="name" placeholder="e.g. Jordan Taylor" value={name} disabled={saving} aria-invalid={!!errors.name} aria-describedby={errors.name ? `${id}-name-error` : undefined} onChange={e=>{setName(e.target.value);clearError("name")}}/>{errors.name&&<p id={`${id}-name-error`} className="fd-person-error">{errors.name}</p>}</div>
        <div className="fd-person-field"><label htmlFor={`${id}-email`}>Email address <span aria-hidden="true">*</span></label><div className="fd-person-input-icon"><Mail size={17}/><input ref={emailRef} id={`${id}-email`} type="email" required maxLength={320} autoComplete="email" placeholder="name@company.com" value={email} disabled={saving} aria-invalid={!!errors.email} aria-describedby={errors.email?`${id}-email-error`:undefined} onChange={e=>{setEmail(e.target.value);clearError("email")}}/></div>{errors.email&&<p id={`${id}-email-error`} className="fd-person-error">{errors.email}</p>}</div>
        {contact ? <div className="fd-person-field fd-person-field-wide"><label htmlFor={`${id}-company`}>Company <small>Optional</small></label><div className="fd-person-input-icon"><Building2 size={17}/><input ref={companyRef} id={`${id}-company`} maxLength={255} autoComplete="organization" placeholder="Company or organization" value={company} disabled={saving} aria-invalid={!!errors.company} aria-describedby={errors.company ? `${id}-company-error` : undefined} onChange={e=>{setCompany(e.target.value);clearError("company")}}/></div>{errors.company&&<p id={`${id}-company-error`} className="fd-person-error">{errors.company}</p>}</div> : <div className="fd-person-field fd-person-field-wide"><label htmlFor={`${id}-role`}>Workspace role</label><select id={`${id}-role`} value={role} onChange={e=>setRole(e.target.value as "admin" | "member")} disabled={saving} className="w-full min-w-0 max-w-full rounded-lg border p-3"><option value="member">Member</option><option value="admin">Admin</option></select><div className="fd-person-role"><ShieldCheck size={19}/><div><strong>{role === "admin" ? "Workspace administrator" : "Workspace member"}</strong><p>{role === "admin" ? "Can manage documents, contacts, waivers, workspace profile and branding." : "Can create and manage documents, contacts and waivers."} Billing, payment accounts and team access stay with the owner.</p></div></div></div>}
      </div>
      {!contact && <div className="fd-person-notice"><AlertCircle size={18}/><p>The invitation expires in 7 days. Access starts only after the recipient signs in with the matching verified Google account and accepts.</p></div>}
      {errors.general&&<div className="fd-person-notice fd-person-notice-error" role="alert"><AlertCircle size={18}/><p>{errors.general}</p></div>}
      <div className="fd-person-footer"><span><span aria-hidden="true">*</span> Required fields</span><div><button type="button" className="fd-person-secondary" onClick={onCancel} disabled={saving}>Cancel</button><button type="submit" className="fd-person-primary" disabled={saving}>{saving ? "Saving…" : contact ? "Save contact" : "Send invitation"}<Check size={17}/></button></div></div>
    </form>
  </section>;
}
