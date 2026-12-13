import {PublicWaiverPortal} from "./pages/WaiverPortal";
import WaiverSuite, { PublicWaiverPage, PublicWaiverReceipt } from "./pages/WaiverSuite";
import AdminCenter, { FeedbackPage } from "./pages/AdminCenter";
import ReceivedDocumentsPage, { CompletionDownloadPage } from "./pages/ReceivedDocuments";
import SignatureStudioPage from "./pages/SignatureStudioPage";
import BrandCenter from "./pages/BrandCenter";
import { lazy, Suspense } from "react";
const DocumentViewerPage = lazy(() => import("./pages/DocumentViewerPage"));
import FlowdocsPay,{PaymentReturn} from "./pages/FlowdocsPay";
import DocumentStudio from "./pages/DocumentStudio";
import { BillingPage } from "./pages/WorkspaceSettings";
import KaiPage from "./pages/KaiPage";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import ErrorBoundary from "./components/ErrorBoundary";
import FlowdocsShell from "./components/FlowdocsShell";
import { ThemeProvider } from "./contexts/ThemeContext";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import { ContactsPage, DocumentDetailPage, DocumentsPage, TeamPage } from "./pages/FlowdocsPages";
import { OverviewDashboard, PersistedContactsPage, PersistedDocumentDetailPage, PersistedDocumentsPage, PersistedTeamPage, PersistedTemplatesPage } from "./pages/PersistedPages";
import { PreparePage, SendPage, SigningPage } from "./pages/WorkflowPages";
import InteractivePreparePage from "./pages/InteractivePreparePage";
import NotFound from "./pages/NotFound";
import { GuidedStartPage, PrivacyPage, SubscriptionSuccessPage, SupportPage, TermsPage, UpgradePage } from "./pages/GuidedPages";
import { ActivityPage, HelpCenterPage, NotificationsPage, PlatformPage, ResourcesPage, SecurityPage, SettingsPage, WorkflowPage } from "./pages/SubjectPages";
import { SUBJECT_ROUTES } from "../../shared/subjectRoutes";
import { Route, Switch } from "wouter";

function AuthenticatedPage({ children }: { children: React.ReactNode }) { return <FlowdocsShell>{children}</FlowdocsShell>; }
function Router() { return <Switch><Route path="/waivers">{()=><AuthenticatedPage><WaiverSuite/></AuthenticatedPage>}</Route><Route path="/w/:slug">{params=><PublicWaiverPortal slug={params.slug}/>}</Route><Route path="/waiver/sign/:token">{params=><PublicWaiverPage token={params.token}/>}</Route><Route path="/waiver/receipt/:receipt">{params=><PublicWaiverReceipt receipt={params.receipt}/>}</Route><Route path="/admin">{()=><AuthenticatedPage><AdminCenter/></AuthenticatedPage>}</Route><Route path="/feedback">{()=><AuthenticatedPage><FeedbackPage/></AuthenticatedPage>}</Route><Route path="/" component={LandingPage} /><Route path="/login" component={LoginPage} /><Route path={SUBJECT_ROUTES.platform} component={PlatformPage} /><Route path={SUBJECT_ROUTES.workflow} component={WorkflowPage} /><Route path={SUBJECT_ROUTES.security} component={SecurityPage} /><Route path={SUBJECT_ROUTES.resources} component={ResourcesPage} /><Route path="/start" component={GuidedStartPage} /><Route path="/upgrade" component={UpgradePage} /><Route path="/subscription/success" component={SubscriptionSuccessPage} /><Route path={SUBJECT_ROUTES.terms} component={TermsPage} /><Route path={SUBJECT_ROUTES.privacy} component={PrivacyPage} /><Route path={SUBJECT_ROUTES.support} component={SupportPage} /><Route path={SUBJECT_ROUTES.dashboard}>{() => <AuthenticatedPage><OverviewDashboard /></AuthenticatedPage>}</Route><Route path={SUBJECT_ROUTES.documents}>{() => <AuthenticatedPage><PersistedDocumentsPage /></AuthenticatedPage>}</Route><Route path="/documents/received">{() => <AuthenticatedPage><ReceivedDocumentsPage workspace/></AuthenticatedPage>}</Route><Route path="/received">{()=> <ReceivedDocumentsPage/>}</Route><Route path="/completed/:token">{params=><CompletionDownloadPage token={params.token}/>}</Route><Route path="/documents/:id/view">{() => <AuthenticatedPage><Suspense fallback={<p className="p-6">Opening document viewer…</p>}><DocumentViewerPage /></Suspense></AuthenticatedPage>}</Route><Route path="/documents/:id">{() => <AuthenticatedPage><PersistedDocumentDetailPage /></AuthenticatedPage>}</Route><Route path={SUBJECT_ROUTES.templates}>{() => <AuthenticatedPage><PersistedTemplatesPage /></AuthenticatedPage>}</Route><Route path={SUBJECT_ROUTES.contacts}>{() => <AuthenticatedPage><PersistedContactsPage /></AuthenticatedPage>}</Route><Route path={SUBJECT_ROUTES.team}>{() => <AuthenticatedPage><PersistedTeamPage /></AuthenticatedPage>}</Route><Route path="/signature-studio">{() => <AuthenticatedPage><SignatureStudioPage /></AuthenticatedPage>}</Route><Route path="/settings/branding">{() => <AuthenticatedPage><BrandCenter /></AuthenticatedPage>}</Route><Route path="/settings/security">{() => <AuthenticatedPage><SettingsPage /></AuthenticatedPage>}</Route><Route path="/billing">{() => <AuthenticatedPage><BillingPage /></AuthenticatedPage>}</Route><Route path={SUBJECT_ROUTES.settings}>{() => <AuthenticatedPage><SettingsPage /></AuthenticatedPage>}</Route><Route path={SUBJECT_ROUTES.help}>{() => <AuthenticatedPage><HelpCenterPage /></AuthenticatedPage>}</Route><Route path={SUBJECT_ROUTES.notifications}>{() => <AuthenticatedPage><NotificationsPage /></AuthenticatedPage>}</Route><Route path={SUBJECT_ROUTES.activity}>{() => <AuthenticatedPage><ActivityPage /></AuthenticatedPage>}</Route><Route path="/pay/return" component={PaymentReturn}/><Route path="/pay">{()=><AuthenticatedPage><FlowdocsPay/></AuthenticatedPage>}</Route><Route path="/studio">{() => <AuthenticatedPage><DocumentStudio /></AuthenticatedPage>}</Route><Route path="/kai">{() => <AuthenticatedPage><KaiPage /></AuthenticatedPage>}</Route><Route path="/prepare">{() => <AuthenticatedPage><InteractivePreparePage /></AuthenticatedPage>}</Route><Route path="/prepare/:id">{() => <AuthenticatedPage><InteractivePreparePage /></AuthenticatedPage>}</Route><Route path="/send">{() => <AuthenticatedPage><SendPage /></AuthenticatedPage>}</Route><Route path="/send/:id">{() => <AuthenticatedPage><SendPage /></AuthenticatedPage>}</Route><Route path="/sign/:token" component={SigningPage} /><Route component={NotFound} /></Switch>; }
function App() { return <ErrorBoundary><ThemeProvider defaultTheme="light"><TooltipProvider><Toaster richColors position="top-center" /><Router /></TooltipProvider></ThemeProvider></ErrorBoundary>; }
export default App;
