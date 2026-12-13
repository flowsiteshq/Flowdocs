import { cn } from "@/lib/utils";
import { isDeploymentChunkError, recoverFromDeploymentUpdate } from "@/lib/deploymentRecovery";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Component, ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error) {
    if (isDeploymentChunkError(error)) recoverFromDeploymentUpdate();
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center min-h-screen p-6 bg-[#f3f7fc]">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-700"><RefreshCw size={22} /></div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-blue-700">FlowDocs</p>
            <h1 className="mb-3 text-2xl font-semibold text-slate-950">Let’s get you back to your document</h1>
            <p className="mx-auto mb-7 max-w-sm text-sm leading-6 text-slate-600">FlowDocs was updated while this page was open. Your saved document is safe. Refresh to continue where you left off.</p>
            <div className="flex flex-col justify-center gap-3 sm:flex-row">
              <button
                onClick={() => window.location.reload()}
                className={cn("inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800")}
              ><RefreshCw size={16} /> Refresh FlowDocs</button>
              <button
                onClick={() => window.history.length > 1 ? window.history.back() : window.location.assign("/documents")}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-5 py-3 font-semibold text-slate-800 hover:bg-slate-50"
              ><ArrowLeft size={16} /> Back</button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
