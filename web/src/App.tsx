import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AuthProvider } from "./lib/auth.tsx";
import { AppShell, PublicLayout, RequireAuth } from "./components/layout.tsx";
import { PageLoader, ToastProvider } from "./components/ui.tsx";

// The landing page carries the Motion library; app screens never download it.
const Landing = lazy(() => import("./features/landing/Landing.tsx").then((module) => ({ default: module.Landing })));
import { AcceptTermsPage, TermsPage } from "./features/legal/TermsPage.tsx";
import { SignIn } from "./features/auth/SignIn.tsx";
import { SignUp } from "./features/auth/SignUp.tsx";
import { Home } from "./features/home/Home.tsx";
import { VaultPage } from "./features/vault/VaultPage.tsx";
import { Directory } from "./features/creator-hub/Directory.tsx";
import { PublicHubPage } from "./features/creator-hub/PublicHubPage.tsx";
import { CreatorReview, ReviewQueue } from "./features/creator-hub/CreatorReview.tsx";
import { HubEditor } from "./features/creator-hub/HubEditor.tsx";
import { StudioPage } from "./features/studio-ai/StudioPage.tsx";
import { VerifyPage } from "./features/trust/VerifyPage.tsx";
import { ReportsPage, VerificationsPage } from "./features/admin/AdminPages.tsx";
import { DraftPage } from "./features/studio-ai/DraftPage.tsx";
import { BookService } from "./features/marketplace/BookService.tsx";
import { BookingsPage } from "./features/marketplace/BookingsPage.tsx";
import { BookingDetail } from "./features/marketplace/BookingDetail.tsx";
import { EarningsPage } from "./features/earnings/EarningsPage.tsx";
import { JobsPage } from "./features/jobs/JobsPage.tsx";
import { NewJobPage } from "./features/jobs/NewJobPage.tsx";
import { JobDetail } from "./features/jobs/JobDetail.tsx";
import { MatchPage } from "./features/matching/MatchPage.tsx";
import { CatalogPage, CoursePage } from "./features/academy/CatalogPage.tsx";
import { AcademyHome, LearnPage } from "./features/academy/LearnPage.tsx";
import { CourseEditor, TeachPage } from "./features/academy/TeachPage.tsx";
import { CourseReviewPage } from "./features/academy/CourseReviewPage.tsx";
import { PaymentsPage } from "./features/earnings/PaymentsPage.tsx";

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
              <Route index element={<Suspense fallback={<PageLoader />}><Landing /></Suspense>} />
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
