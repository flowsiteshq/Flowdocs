import { ArrowRight, FilePenLine, Sparkles } from "lucide-react";
import { Link } from "wouter";
import { kaiResumePath } from "@/lib/kaiResume";
import "./kai-resume.css";

export function KaiResumeCard({documentId, hasSaved, workspaceSaved=false}: {documentId?:number;hasSaved:boolean;workspaceSaved?:boolean}) {
  const resumeWorkspace = !!documentId && !hasSaved && workspaceSaved;
  return <section className="fd-kai-resume-card">
    <div className="fd-resume-icon"><Sparkles size={24}/></div>
    <div className="fd-resume-copy"><span>YOUR AI DOCUMENT ASSISTANT</span><h2>Continue with Kai</h2>
      <p>{hasSaved || resumeWorkspace ? "Pick up your saved conversation and finish where you left off." : "Work on this draft with Kai, or continue preparing it manually."}</p>
      <Link href={kaiResumePath(resumeWorkspace?undefined:documentId)} className="fd-resume-primary">Continue with Kai <ArrowRight size={16}/></Link>
      {resumeWorkspace && <Link href={kaiResumePath(documentId)} className="fd-resume-secondary">Start a separate Kai conversation for this draft <ArrowRight size={14}/></Link>}
      {documentId && <Link href={"/prepare/"+documentId} className="fd-resume-secondary"><FilePenLine size={15}/> Continue editing draft</Link>}
    </div>
  </section>;
}
