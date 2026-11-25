import { lazy, StrictMode, Suspense, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import './styles/tokens.css';
import './styles/app.css';
import { AuthProvider, Toasts, useAuth } from './lib/auth';
import { useSyncAccountLocale } from './i18n/LangSwitch';
import { AppShell } from './components/Shell';
import { Loading } from './components/ui';
import Landing from './pages/public/Landing';
import { Seo } from './seo/Seo';
import { GuidePage, GuidesIndex } from './pages/public/Guides';
import PathsPage from './pages/public/Paths';
import Demo from './pages/public/Demo';
import MockExamIntro from './pages/MockExamIntro';
import CertificationInfo from './pages/public/CertificationInfo';
import { Login, Register, ForgotPassword, ResetPassword } from './pages/public/Auth';
import AccountStatus from './pages/public/AccountStatus';
import Privacy from './pages/public/Privacy';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import Plan from './pages/Plan';
import ModulePage from './pages/Module';
import LessonPage from './pages/Lesson';
import QuizPage from './pages/Quiz';
import QuizResults from './pages/QuizResults';
import ErrorNotebook from './pages/ErrorNotebook';
import Certification from './pages/Certification';
import MockExams from './pages/MockExams';
import MockExam from './pages/MockExam';
import MockResult from './pages/MockResult';
import LabsPage from './pages/Labs';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import BadgesPage from './pages/Badges';
import Practice from './pages/Practice';
import Train from './pages/Train';
import ChapterReview from './pages/ChapterReview';
import Notes from './pages/Notes';
import Reference from './pages/Reference';
import FeedbackPage from './components/Feedback';
import AdminFeedback from './pages/admin/Feedback';
import AdminLayout, { AdminDashboard, LegacyUsersRedirect } from './pages/admin/AdminLayout';
import AdminRequests from './pages/admin/Requests';
import { AdminLearnerDetail, AdminLearners } from './pages/admin/Learners';
import AdminCohorts from './pages/admin/Cohorts';
import AdminAudit from './pages/admin/Audit';
import AdminVisits from './pages/admin/Visits';
import AdminEmails from './pages/admin/Emails';
import AdminWorkspaces from './pages/admin/Workspaces';
import AdminDiscussions from './pages/admin/Discussions';
import CelebrationsPreview from './pages/admin/CelebrationsPreview';
import { EntityEdit, EntityList } from './pages/admin/Entities';

// The lab & workspace pages bundle Monaco and xterm: load them on demand.
import { Celebrations } from './components/Celebration';
import { DialogHost } from './components/Dialogs';
const LabPage = lazy(() => import('./pages/Lab'));
const WorkspacePage = lazy(() => import('./pages/Workspace'));

function RequireAuth({ children, admin, session = true }: { children: ReactNode; admin?: boolean; session?: boolean }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  // Accounts awaiting approval (or rejected / suspended) only see their status page.
  if (user.status !== 'active') return <Navigate to="/account-status" replace />;
  if (admin && user.role !== 'admin' && user.role !== 'trainer') return <Navigate to="/app" replace />;
  if (session && !admin && !user.has_session) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

/** Records each page shown (public pages and the app; not the admin portal) for the admin "Visits" page. */
function PageTracker() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname.startsWith('/admin')) return;
    fetch('/api/track', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', keepalive: true,
      body: JSON.stringify({ path: pathname, referrer: document.referrer, screen: `${window.screen.width}x${window.screen.height}` }) }).catch(() => { /* statistics only */ });
  }, [pathname]);
  return null;
}

function App() {
  return (
    <Suspense fallback={<Loading />}>
      <PageTracker />
      <Seo />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/paths" element={<PathsPage />} />
        <Route path="/demo" element={<Demo />} />
        <Route path="/certification" element={<CertificationInfo />} />
        <Route path="/guides" element={<GuidesIndex />} />
        <Route path="/guides/:slug" element={<GuidePage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/account-status" element={<AccountStatus />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/onboarding" element={<RequireAuth session={false}><Onboarding /></RequireAuth>} />
        <Route path="/app/labs/:id" element={<RequireAuth><LabPage /></RequireAuth>} />
        <Route path="/app/workspace" element={<RequireAuth><WorkspacePage /></RequireAuth>} />
        <Route path="/app/mock-exams/attempt/:id" element={<RequireAuth><MockExam /></RequireAuth>} />
        <Route path="/app" element={<RequireAuth><AppShell /></RequireAuth>}>
          <Route index element={<Dashboard />} />
          <Route path="plan" element={<Plan />} />
          <Route path="modules/:id" element={<ModulePage />} />
          <Route path="modules/:id/review" element={<ChapterReview />} />
          <Route path="train/:id" element={<Train />} />
          <Route path="notes" element={<Notes />} />
          {/* The SQL Bootcamp is part of every learning plan (no separate page any more): old links open the plan. */}
          <Route path="bootcamp" element={<Navigate to="/app/plan" replace />} />
          <Route path="lessons/:id" element={<LessonPage />} />
          <Route path="labs" element={<LabsPage />} />
          <Route path="quiz/:id" element={<QuizPage />} />
          <Route path="quiz-results/:id" element={<QuizResults />} />
          <Route path="errors" element={<ErrorNotebook />} />
          <Route path="certification" element={<Certification />} />
          <Route path="mock-exams" element={<MockExams />} />
          <Route path="mock-exams/results/:id" element={<MockResult />} />
          <Route path="mock-exams/:id" element={<MockExamIntro />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
          <Route path="badges" element={<BadgesPage />} />
          <Route path="practice" element={<Practice />} />
          <Route path="reference" element={<Reference />} />
          <Route path="feedback" element={<FeedbackPage />} />
        </Route>
        <Route path="/admin" element={<RequireAuth admin><AdminLayout /></RequireAuth>}>
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<LegacyUsersRedirect />} />
          <Route path="requests" element={<AdminRequests />} />
          <Route path="learners" element={<AdminLearners />} />
          <Route path="learners/:id" element={<AdminLearnerDetail />} />
          <Route path="cohorts" element={<AdminCohorts />} />
          <Route path="audit" element={<AdminAudit />} />
          <Route path="visits" element={<AdminVisits />} />
          <Route path="emails" element={<AdminEmails />} />
          <Route path="workspaces" element={<AdminWorkspaces />} />
          <Route path="discussions" element={<AdminDiscussions />} />
          <Route path="celebrations" element={<CelebrationsPreview />} />
          <Route path="feedback" element={<AdminFeedback />} />
          <Route path=":entity" element={<EntityList />} />
          <Route path=":entity/:id" element={<EntityEdit />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

/** Keeps the language of the browser and of the account in step (see i18n/LangSwitch). */
function AccountLocale() { useSyncAccountLocale(); return null; }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AccountLocale />
        <App />
        <Toasts />
        <Celebrations />
        <DialogHost />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
