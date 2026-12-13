import { lazy, Suspense, type ReactNode } from "react";
import { Route, Switch } from "wouter";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import { SUBJECT_ROUTES } from "../../shared/subjectRoutes";

// Keep the public entry points small. Editors, PDF tools, and workspace pages
// load only when their route is opened, rather than on every visit.
// The dashboard stylesheet also owns the shared workspace theme and mobile
// navigation. Load it with the shell for direct entries to any workspace route.
const FlowdocsShell = lazy(() => Promise.all([
  import("./components/FlowdocsShell"),
  import("./pages/dashboard-redesign.css"),
]).then(([module]) => module));
const KaiConciergeProvider = lazy(() => import("./components/KaiConciergeProvider").then(module => ({ default: module.KaiConciergeProvider })));
const TeamInvitePage = lazy(() => import("./pages/TeamPage").then(module => ({ default: module.TeamInvitePage })));
const ExpressCreate = lazy(() => import("./pages/ExpressCreate"));
const WaiverSuite = lazy(() => import("./pages/WaiverSuite"));
const PublicWaiverPortal = lazy(() => import("./pages/WaiverPortal").then(module => ({ default: module.PublicWaiverPortal })));
const PublicWaiverPage = lazy(() => import("./pages/WaiverSuite").then(module => ({ default: module.PublicWaiverPage })));
const PublicWaiverReceipt = lazy(() => import("./pages/WaiverSuite").then(module => ({ default: module.PublicWaiverReceipt })));
const AdminCenter = lazy(() => import("./pages/AdminCenter"));
const FeedbackPage = lazy(() => import("./pages/AdminCenter").then(module => ({ default: module.FeedbackPage })));
const ReceivedDocumentsPage = lazy(() => import("./pages/ReceivedDocuments"));
const CompletionDownloadPage = lazy(() => import("./pages/ReceivedDocuments").then(module => ({ default: module.CompletionDownloadPage })));
const SignatureStudioPage = lazy(() => import("./pages/SignatureStudioPage"));
const BrandCenter = lazy(() => import("./pages/BrandCenter"));
const DocumentViewerPage = lazy(() => import("./pages/DocumentViewerPage"));
const FlowdocsPay = lazy(() => import("./pages/FlowdocsPay"));
const PaymentReturn = lazy(() => import("./pages/FlowdocsPay").then(module => ({ default: module.PaymentReturn })));
const DocumentStudio = lazy(() => import("./pages/DocumentStudio"));
const BillingPage = lazy(() => import("./pages/WorkspaceSettings").then(module => ({ default: module.BillingPage })));
const SettingsPage = lazy(() => import("./pages/WorkspaceSettings").then(module => ({ default: module.SettingsPage })));
const KaiPage = lazy(() => import("./pages/KaiPage"));
const OverviewDashboard = lazy(() => import("./pages/DashboardOverview"));
const PersistedContactsPage = lazy(() => import("./pages/PersistedPages").then(module => ({ default: module.PersistedContactsPage })));
const PersistedDocumentDetailPage = lazy(() => import("./pages/PersistedPages").then(module => ({ default: module.PersistedDocumentDetailPage })));
const PersistedDocumentsPage = lazy(() => import("./pages/PersistedPages").then(module => ({ default: module.PersistedDocumentsPage })));
const PersistedTeamPage = lazy(() => import("./pages/PersistedPages").then(module => ({ default: module.PersistedTeamPage })));
const PersistedTemplatesPage = lazy(() => import("./pages/PersistedPages").then(module => ({ default: module.PersistedTemplatesPage })));
const SendPage = lazy(() => import("./pages/WorkflowPages").then(module => ({ default: module.SendPage })));
const SigningPage = lazy(() => import("./pages/WorkflowPages").then(module => ({ default: module.SigningPage })));
const InteractivePreparePage = lazy(() => import("./pages/InteractivePreparePage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const GuidedStartPage = lazy(() => import("./pages/GuidedPages").then(module => ({ default: module.GuidedStartPage })));
const SubscriptionSuccessPage = lazy(() => import("./pages/GuidedPages").then(module => ({ default: module.SubscriptionSuccessPage })));
const UpgradePage = lazy(() => import("./pages/GuidedPages").then(module => ({ default: module.UpgradePage })));
const PrivacyPage = lazy(() => import("./pages/LegalPages").then(module => ({ default: module.PrivacyPage })));
const SupportPage = lazy(() => import("./pages/LegalPages").then(module => ({ default: module.SupportPage })));
const TermsPage = lazy(() => import("./pages/LegalPages").then(module => ({ default: module.TermsPage })));
const ActivityPage = lazy(() => import("./pages/SubjectPages").then(module => ({ default: module.ActivityPage })));
const HelpCenterPage = lazy(() => import("./pages/SubjectPages").then(module => ({ default: module.HelpCenterPage })));
const NotificationsPage = lazy(() => import("./pages/SubjectPages").then(module => ({ default: module.NotificationsPage })));
const SecurityPage = lazy(() => import("./pages/SubjectPages").then(module => ({ default: module.SecurityPage })));
const PlatformPage = lazy(() => import("./pages/PlatformOverview"));
const ResourcesPage = lazy(() => import("./pages/ResourcesPage"));
const WorkflowPage = lazy(() => import("./pages/WorkflowOverview"));

function RouteLoading({ label = "Opening page…" }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-6 text-center" role="status" aria-live="polite">
      <span className="h-7 w-7 animate-spin rounded-full border-2 border-current border-t-transparent opacity-50 motion-reduce:animate-none" aria-hidden="true" />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

function AuthenticatedPage({ children, loadingLabel }: { children: ReactNode; loadingLabel?: string }) {
  return (
    <Suspense fallback={<RouteLoading label={loadingLabel} />}>{children}</Suspense>
  );
}

// Keep the shell and concierge above the changing route. A voice conversation
// must not unmount when Kai opens Studio, field placement or final review.
function WorkspaceRouter() {
  return <FlowdocsShell>
    <KaiConciergeProvider>
      <Switch>
        <Route path="/create">{() => <AuthenticatedPage loadingLabel="Opening Kai…"><ExpressCreate /></AuthenticatedPage>}</Route>
        <Route path="/waivers">{() => <AuthenticatedPage><WaiverSuite /></AuthenticatedPage>}</Route>
        <Route path="/admin">{() => <AuthenticatedPage><AdminCenter /></AuthenticatedPage>}</Route>
        <Route path="/feedback">{() => <AuthenticatedPage><FeedbackPage /></AuthenticatedPage>}</Route>
        <Route path={SUBJECT_ROUTES.dashboard}>{() => <AuthenticatedPage><OverviewDashboard /></AuthenticatedPage>}</Route>
        <Route path={SUBJECT_ROUTES.documents}>{() => <AuthenticatedPage><PersistedDocumentsPage /></AuthenticatedPage>}</Route>
        <Route path="/documents/received">{() => <AuthenticatedPage><ReceivedDocumentsPage workspace /></AuthenticatedPage>}</Route>
        <Route path="/documents/:id/view">{() => <AuthenticatedPage loadingLabel="Opening document viewer…"><DocumentViewerPage /></AuthenticatedPage>}</Route>
        <Route path="/documents/:id">{() => <AuthenticatedPage><PersistedDocumentDetailPage /></AuthenticatedPage>}</Route>
        <Route path={SUBJECT_ROUTES.templates}>{() => <AuthenticatedPage><PersistedTemplatesPage /></AuthenticatedPage>}</Route>
        <Route path={SUBJECT_ROUTES.contacts}>{() => <AuthenticatedPage><PersistedContactsPage /></AuthenticatedPage>}</Route>
        <Route path={SUBJECT_ROUTES.team}>{() => <AuthenticatedPage><PersistedTeamPage /></AuthenticatedPage>}</Route>
        <Route path="/signature-studio">{() => <AuthenticatedPage><SignatureStudioPage /></AuthenticatedPage>}</Route>
        <Route path="/settings/branding">{() => <AuthenticatedPage><BrandCenter /></AuthenticatedPage>}</Route>
        <Route path="/settings/security">{() => <AuthenticatedPage><SettingsPage /></AuthenticatedPage>}</Route>
        <Route path="/billing">{() => <AuthenticatedPage><BillingPage /></AuthenticatedPage>}</Route>
        <Route path={SUBJECT_ROUTES.settings}>{() => <AuthenticatedPage><SettingsPage /></AuthenticatedPage>}</Route>
        <Route path={SUBJECT_ROUTES.help}>{() => <AuthenticatedPage><HelpCenterPage /></AuthenticatedPage>}</Route>
        <Route path={SUBJECT_ROUTES.notifications}>{() => <AuthenticatedPage><NotificationsPage /></AuthenticatedPage>}</Route>
        <Route path={SUBJECT_ROUTES.activity}>{() => <AuthenticatedPage><ActivityPage /></AuthenticatedPage>}</Route>
        <Route path="/pay">{() => <AuthenticatedPage><FlowdocsPay /></AuthenticatedPage>}</Route>
        <Route path="/studio">{() => <AuthenticatedPage><DocumentStudio /></AuthenticatedPage>}</Route>
        <Route path="/kai">{() => <AuthenticatedPage><KaiPage /></AuthenticatedPage>}</Route>
        <Route path="/prepare">{() => <AuthenticatedPage><InteractivePreparePage /></AuthenticatedPage>}</Route>
        <Route path="/prepare/:id">{() => <AuthenticatedPage><InteractivePreparePage /></AuthenticatedPage>}</Route>
        <Route path="/send">{() => <AuthenticatedPage><SendPage /></AuthenticatedPage>}</Route>
        <Route path="/send/:id">{() => <AuthenticatedPage><SendPage /></AuthenticatedPage>}</Route>
        <Route component={NotFound} />
      </Switch>
    </KaiConciergeProvider>
  </FlowdocsShell>;
}

function Router() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Switch>
        <Route path="/team/invite/:token">{params => <TeamInvitePage token={params.token} />}</Route>
        <Route path="/w/:slug">{params => <PublicWaiverPortal slug={params.slug} />}</Route>
        <Route path="/waiver/sign/:token">{params => <PublicWaiverPage token={params.token} />}</Route>
        <Route path="/waiver/receipt/:receipt">{params => <PublicWaiverReceipt receipt={params.receipt} />}</Route>
        <Route path="/" component={LandingPage} />
        <Route path="/login" component={LoginPage} />
        <Route path={SUBJECT_ROUTES.platform} component={PlatformPage} />
        <Route path={SUBJECT_ROUTES.workflow} component={WorkflowPage} />
        <Route path={SUBJECT_ROUTES.security} component={SecurityPage} />
        <Route path={SUBJECT_ROUTES.resources} component={ResourcesPage} />
        <Route path="/start" component={GuidedStartPage} />
        <Route path="/upgrade" component={UpgradePage} />
        <Route path="/subscription/success" component={SubscriptionSuccessPage} />
        <Route path={SUBJECT_ROUTES.terms} component={TermsPage} />
        <Route path={SUBJECT_ROUTES.privacy} component={PrivacyPage} />
        <Route path={SUBJECT_ROUTES.support} component={SupportPage} />
        <Route path="/received">{() => <ReceivedDocumentsPage />}</Route>
        <Route path="/completed/:token">{params => <CompletionDownloadPage token={params.token} />}</Route>
        <Route path="/pay/return" component={PaymentReturn} />
        <Route path="/sign/:token" component={SigningPage} />
        <Route component={WorkspaceRouter} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster richColors position="top-center" />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
