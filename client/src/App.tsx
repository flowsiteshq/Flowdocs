import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import ErrorBoundary from "./components/ErrorBoundary";
import FlowdocsShell from "./components/FlowdocsShell";
import { ThemeProvider } from "./contexts/ThemeContext";
import LandingPage from "./pages/LandingPage";
import { ContactsPage, DocumentDetailPage, DocumentsPage, TeamPage } from "./pages/FlowdocsPages";
import { OverviewDashboard, PersistedContactsPage, PersistedDocumentDetailPage, PersistedDocumentsPage, PersistedTeamPage, PersistedTemplatesPage } from "./pages/PersistedPages";
import { PreparePage, SendPage, SigningPage } from "./pages/WorkflowPages";
import InteractivePreparePage from "./pages/InteractivePreparePage";
import NotFound from "./pages/NotFound";
import { GuidedStartPage, LegalPage, SubscriptionSuccessPage, UpgradePage } from "./pages/GuidedPages";
import { Route, Switch } from "wouter";

function AuthenticatedPage({ children }: { children: React.ReactNode }) { return <FlowdocsShell>{children}</FlowdocsShell>; }
function Router() { return <Switch><Route path="/" component={LandingPage} /><Route path="/start">{() => <AuthenticatedPage><GuidedStartPage /></AuthenticatedPage>}</Route><Route path="/upgrade">{() => <AuthenticatedPage><UpgradePage /></AuthenticatedPage>}</Route><Route path="/subscription/success">{() => <AuthenticatedPage><SubscriptionSuccessPage /></AuthenticatedPage>}</Route><Route path="/terms">{() => <LegalPage type="terms" />}</Route><Route path="/privacy">{() => <LegalPage type="privacy" />}</Route><Route path="/support">{() => <LegalPage type="support" />}</Route><Route path="/dashboard">{() => <AuthenticatedPage><OverviewDashboard /></AuthenticatedPage>}</Route><Route path="/documents">{() => <AuthenticatedPage><PersistedDocumentsPage /></AuthenticatedPage>}</Route><Route path="/documents/:id">{() => <AuthenticatedPage><PersistedDocumentDetailPage /></AuthenticatedPage>}</Route><Route path="/templates">{() => <AuthenticatedPage><PersistedTemplatesPage /></AuthenticatedPage>}</Route><Route path="/contacts">{() => <AuthenticatedPage><PersistedContactsPage /></AuthenticatedPage>}</Route><Route path="/team">{() => <AuthenticatedPage><PersistedTeamPage /></AuthenticatedPage>}</Route><Route path="/prepare">{() => <AuthenticatedPage><InteractivePreparePage /></AuthenticatedPage>}</Route><Route path="/prepare/:id">{() => <AuthenticatedPage><InteractivePreparePage /></AuthenticatedPage>}</Route><Route path="/send/:id">{() => <AuthenticatedPage><SendPage /></AuthenticatedPage>}</Route><Route path="/sign/:token" component={SigningPage} /><Route component={NotFound} /></Switch>; }
function App() { return <ErrorBoundary><ThemeProvider defaultTheme="light"><TooltipProvider><Toaster richColors position="top-center" /><Router /></TooltipProvider></ThemeProvider></ErrorBoundary>; }
export default App;
