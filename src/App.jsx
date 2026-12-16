import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import RouteLoader from './components/ui/RouteLoader';
import { ROLES } from './utils/roles';
import { isAdminRole, isModeratorOnly } from './utils/roles';

const StudentLayout = lazy(() => import('./components/StudentLayout'));
const AuthPage = lazy(() => import('./pages/auth/AuthPage'));
/* The live login (/auth/login); sign-up stays on AuthPage. */
const LoginNext = lazy(() => import('./pages/auth/LoginNext'));
const AuthActionPage = lazy(() => import('./pages/auth/AuthActionPage'));
const Home = lazy(() => import('./pages/student/Home'));
/* The parallel rebuild. Unlinked from the navigation on purpose: it is
   reachable by URL for testing while /app/home keeps serving everyone. */
const HomeNext = lazy(() => import('./pages/student/HomeNext'));
const StitchPage = lazy(() => import('./components/stitchHome/StitchPage'));
const StitchSettings = lazy(() => import('./components/stitchHome/StitchSettings'));
const StitchSupport = lazy(() => import('./components/stitchHome/StitchSupport'));
const CourseDetail = lazy(() => import('./pages/student/CourseDetail'));
const MBWPage = lazy(() => import('./pages/student/MBWPage'));
const BM100Page = lazy(() => import('./pages/student/BM100Page'));
const LEPPage = lazy(() => import('./pages/student/LEPPage'));
const LEPNextPage = lazy(() => import('./pages/student/LEPNextPage'));
const Calendar = lazy(() => import('./pages/student/Calendar'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const SuperAdminDashboard = lazy(() => import('./pages/superadmin/SuperAdminDashboard'));
const PortalGate = lazy(() => import('./pages/portal/PortalGate'));
const CXLayout = lazy(() => import('./components/cx/CXLayout'));
const CXHome = lazy(() => import('./pages/cx/CXHome'));
const CXBatches = lazy(() => import('./pages/cx/CXBatches'));
const CXBatchAnalysis = lazy(() => import('./pages/cx/CXBatchAnalysis'));
const CXDashboards = lazy(() => import('./pages/cx/CXDashboards'));
const CXProfile = lazy(() => import('./pages/cx/CXProfile'));
const CXReviews = lazy(() => import('./pages/cx/CXReviews'));
const CXTaskReview = lazy(() => import('./pages/cx/CXTaskReview'));
const StitchBrandScriptPreviewPage = lazy(() =>
  import('./pages/dev/StitchBrandScriptPreviewPage')
);
const StitchCoreStoryPreviewPage = lazy(() =>
  import('./pages/dev/StitchCoreStoryPreviewPage')
);

function RouteFallback() {
  return <RouteLoader label="Loading page" />;
}

function RoleRedirect() {
  const { user, loading, role } = useAuth();
  if (loading) {
    return <RouteLoader label="Signing you in" />;
  }
  if (!user) return <Navigate to="/auth/login" replace />;
  if (isModeratorOnly(role)) return <Navigate to="/cx/home" replace />;
  if (isAdminRole(role)) return <Navigate to="/portal" replace />;
  return <Navigate to="/app/home" replace />;
}

/* An old address of a page that moved: same query (e.g. ?lesson=) and hash. */
function MovedTo({ to }) {
  const location = useLocation();
  return <Navigate to={`${to}${location.search}${location.hash}`} replace />;
}

/* Guests keep the old Home (banner carousel and programme preview); everyone
   else gets the Stitch dashboard. StudentLayout hides the old chrome on the
   same condition. */
function HomeRoute() {
  const { isGuest } = useAuth();
  return isGuest ? <Home /> : <HomeNext />;
}

/* The old Calendar address (Home's dates, notifications, bookmarks) opens the new
   Schedule on the same date. Guests keep the old page: it tells them to sign in. */
function CalendarRoute() {
  const { isGuest } = useAuth();
  return isGuest ? <Calendar /> : <MovedTo to="/app/schedule" />;
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<RoleRedirect />} />

        <Route path="/auth/login" element={<LoginNext />} />
        <Route path="/auth/login-next" element={<MovedTo to="/auth/login" />} />
        {/* The previous login, kept for a quick fallback. */}
        <Route path="/auth/login-old" element={<AuthPage mode="login" />} />
        <Route path="/auth/signup" element={<AuthPage mode="signup" />} />
        <Route path="/auth/action" element={<AuthActionPage />} />

        <Route
          path="/portal"
          element={
            <ProtectedRoute minRole={ROLES.MODERATOR}>
              <PortalGate />
            </ProtectedRoute>
          }
        />

        <Route
          path="/app"
          element={
            <ProtectedRoute>
              <StudentLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="home" replace />} />
          <Route path="home" element={<HomeRoute />} />
          <Route path="home-next" element={<MovedTo to="/app/home" />} />
          {/* The previous Home, kept for a quick fallback. */}
          <Route path="home-old" element={<Home />} />
          {/* Same loader, schedule body. */}
          <Route path="schedule" element={<HomeNext view="schedule" />} />
          <Route path="browse" element={<HomeNext view="browse" />} />
          <Route path="dashboard" element={<Navigate to="/app/home" replace />} />
          <Route path="progress" element={<HomeNext view="progress" />} />
          <Route path="calendar" element={<CalendarRoute />} />
          {/* The previous Calendar, kept for a quick fallback. */}
          <Route path="calendar-old" element={<Calendar />} />
          {/* Wrapped at the route so every return path inside the page — the
              guest branch included — gets the same chrome. */}
          <Route
            path="profile"
            element={
              <StitchPage activeId="settings" subtitle="">
                <StitchSettings />
              </StitchPage>
            }
          />
          <Route
            path="support"
            element={
              <StitchPage activeId="support" subtitle="">
                <StitchSupport />
              </StitchPage>
            }
          />
          <Route path="course/:courseId" element={<CourseDetail />} />
          <Route path="mbw" element={<MBWPage />} />
          <Route path="100bm" element={<BM100Page />} />
          <Route path="lep" element={<LEPNextPage />} />
          <Route path="lep-next" element={<MovedTo to="/app/lep" />} />
          {/* The previous LEP page, kept for a quick fallback. */}
          <Route path="lep-old" element={<LEPPage />} />
          <Route path="design/brand-script" element={<StitchBrandScriptPreviewPage />} />
          <Route path="design/core-story" element={<StitchCoreStoryPreviewPage />} />
        </Route>

        <Route
          path="/cx"
          element={
            <ProtectedRoute minRole={ROLES.MODERATOR}>
              <CXLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="home" replace />} />
          <Route path="home" element={<CXHome />} />
          <Route path="batches" element={<CXBatches />} />
          <Route path="batches/:batchId" element={<CXBatchAnalysis />} />
          <Route path="reviews" element={<CXReviews />} />
          <Route path="dashboards" element={<CXDashboards />} />
          <Route path="profile" element={<CXProfile />} />
          <Route path="review/:userId/:taskId" element={<CXTaskReview />} />
        </Route>

        <Route
          path="/admin"
          element={
            <ProtectedRoute minRole={ROLES.MODERATOR}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/superadmin"
          element={
            <ProtectedRoute minRole={ROLES.SUPERADMIN}>
              <SuperAdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
