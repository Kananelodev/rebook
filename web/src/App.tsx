import { lazy, useEffect, type ComponentType } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AuthProvider } from "./lib/auth.tsx";
import { AppShell, PublicLayout, RequireAuth } from "./components/layout.tsx";
import { ToastProvider } from "./components/ui.tsx";
import { SignIn } from "./features/auth/SignIn.tsx";
import { SignUp } from "./features/auth/SignUp.tsx";

/** A route's page, downloaded the first time someone opens it. */
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy(() => load().then((module) => ({ default: module[name] })));
}

// Every page is split out of the main bundle; the layouts show a loader while one arrives.
// The landing page also carries the Motion library, so app screens never download it.
const Landing = page(() => import("./features/landing/Landing.tsx"), "Landing");
const TermsPage = page(() => import("./features/legal/TermsPage.tsx"), "TermsPage");
const AcceptTermsPage = page(() => import("./features/legal/TermsPage.tsx"), "AcceptTermsPage");
const Home = page(() => import("./features/home/Home.tsx"), "Home");
const VaultPage = page(() => import("./features/vault/VaultPage.tsx"), "VaultPage");
const Directory = page(() => import("./features/creator-hub/Directory.tsx"), "Directory");
const PublicHubPage = page(() => import("./features/creator-hub/PublicHubPage.tsx"), "PublicHubPage");
const CreatorReview = page(() => import("./features/creator-hub/CreatorReview.tsx"), "CreatorReview");
const ReviewQueue = page(() => import("./features/creator-hub/CreatorReview.tsx"), "ReviewQueue");
const HubEditor = page(() => import("./features/creator-hub/HubEditor.tsx"), "HubEditor");
const StudioPage = page(() => import("./features/studio-ai/StudioPage.tsx"), "StudioPage");
const VerifyPage = page(() => import("./features/trust/VerifyPage.tsx"), "VerifyPage");
const ReportsPage = page(() => import("./features/admin/AdminPages.tsx"), "ReportsPage");
const VerificationsPage = page(() => import("./features/admin/AdminPages.tsx"), "VerificationsPage");
const DraftPage = page(() => import("./features/studio-ai/DraftPage.tsx"), "DraftPage");
const BookService = page(() => import("./features/marketplace/BookService.tsx"), "BookService");
const BookingsPage = page(() => import("./features/marketplace/BookingsPage.tsx"), "BookingsPage");
const BookingDetail = page(() => import("./features/marketplace/BookingDetail.tsx"), "BookingDetail");
const EarningsPage = page(() => import("./features/earnings/EarningsPage.tsx"), "EarningsPage");
const JobsPage = page(() => import("./features/jobs/JobsPage.tsx"), "JobsPage");
const NewJobPage = page(() => import("./features/jobs/NewJobPage.tsx"), "NewJobPage");
const JobDetail = page(() => import("./features/jobs/JobDetail.tsx"), "JobDetail");
const MatchPage = page(() => import("./features/matching/MatchPage.tsx"), "MatchPage");
const CatalogPage = page(() => import("./features/academy/CatalogPage.tsx"), "CatalogPage");
const CoursePage = page(() => import("./features/academy/CatalogPage.tsx"), "CoursePage");
const AcademyHome = page(() => import("./features/academy/LearnPage.tsx"), "AcademyHome");
const LearnPage = page(() => import("./features/academy/LearnPage.tsx"), "LearnPage");
const CourseEditor = page(() => import("./features/academy/TeachPage.tsx"), "CourseEditor");
const TeachPage = page(() => import("./features/academy/TeachPage.tsx"), "TeachPage");
const CourseReviewPage = page(() => import("./features/academy/CourseReviewPage.tsx"), "CourseReviewPage");
const PaymentsPage = page(() => import("./features/earnings/PaymentsPage.tsx"), "PaymentsPage");

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route index element={<Landing />} />
              <Route path="signin" element={<SignIn />} />
              <Route path="terms/accept" element={<AcceptTermsPage />} />
              <Route path="terms" element={<TermsPage />} />
              <Route path="signup" element={<SignUp />} />
              <Route path="creators" element={<Directory />} />
              <Route path="academy" element={<CatalogPage />} />
              <Route path="academy/:id" element={<CoursePage />} />
              <Route path="c/:handle" element={<PublicHubPage />} />
              <Route path="c/:handle/book/:serviceId" element={<RequireAuth><BookService /></RequireAuth>} />
            </Route>
            <Route path="app" element={<RequireAuth><AppShell /></RequireAuth>}>
              <Route index element={<Home />} />
              <Route path="vault" element={<VaultPage />} />
              <Route path="creator-review" element={<CreatorReview />} />
              <Route path="review-queue" element={<ReviewQueue />} />
              <Route path="hub" element={<HubEditor />} />
              <Route path="studio" element={<StudioPage />} />
              <Route path="studio/:id" element={<DraftPage />} />
              <Route path="match" element={<MatchPage />} />
              <Route path="academy" element={<AcademyHome />} />
              <Route path="academy/:id" element={<LearnPage />} />
              <Route path="teach" element={<TeachPage />} />
              <Route path="teach/new" element={<CourseEditor />} />
              <Route path="teach/:id" element={<CourseEditor />} />
              <Route path="admin/courses" element={<CourseReviewPage />} />
              <Route path="jobs" element={<JobsPage />} />
              <Route path="jobs/new" element={<NewJobPage />} />
              <Route path="jobs/:id" element={<JobDetail />} />
              <Route path="bookings" element={<BookingsPage />} />
              <Route path="bookings/:id" element={<BookingDetail />} />
              <Route path="earnings" element={<EarningsPage />} />
              <Route path="payments" element={<PaymentsPage />} />
              <Route path="verify" element={<VerifyPage />} />
              <Route path="admin/verifications" element={<VerificationsPage />} />
              <Route path="admin/reports" element={<ReportsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
