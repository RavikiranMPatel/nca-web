import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Home from "./pages/Home";
import StarPerformer from "./pages/admin/StarPerformer";
import ProtectedRoute from "./auth/ProtectedRoute";
import RequireActiveBooking from "./auth/RequireActiveBooking";
import AppLayout from "./layout/AppLayout";
import BookSlot from "./pages/book-slot/BookSlot";
import MyBookings from "./pages/book-slot/MyBookings";
import ConfirmBooking from "./pages/book-slot/ConfirmBooking";
import Payment from "./pages/book-slot/Payment";
import BookingSuccess from "./pages/book-slot/BookingSuccess";
import AdminSliderManager from "./pages/AdminSliderManager";
import AdminDashboard from "./pages/AdminDashboard";
import AdminUsers from "./pages/AdminUsers";
import AttendancePage from "./pages/regular-camp-attendance/AttendancePage";
import AttendanceDayHistoryPage from "./pages/regular-camp-attendance/AttendanceDayHistoryPage";
import AttendanceStatsPage from "./pages/regular-camp-attendance/AttendanceStatsPage";
import AttendanceExcludedDatesPage from "./pages/regular-camp-attendance/AttendanceExcludedDatesPage";
import RegisterPlayer from "./pages/player/RegisterPlayer";
import PlayersListPage from "./pages/player/PlayersListPage";
import PlayerOverviewPage from "./pages/player/PlayerOverviewPage";
import PlayerInfoPage from "./pages/player/PlayerInfoPage";
import PlayerStatsPage from "./pages/player/PlayerStatsPage";
import UpdatePlayer from "./pages/player/UpdatePlayer";
import AddCricketStats from "./pages/player/AddCricketStats";
import PendingStatReviewPage from "./pages/admin/PendingStatReviewPage";
import MyStatsSubmitPage from "./pages/player/MyStatsSubmitPage";
import MySubmissionsPage from "./pages/player/MySubmissionsPage";
import BatchManagementPage from "./pages/BatchManagementPage";
import SlotTemplateManagement from "./pages/slot-templates/SlotTemplateManagement";
import CreateEditTemplate from "./pages/slot-templates/CreateEditTemplate";
import ManageResources from "./pages/ManageResources";
import CalendarView from "./pages/CalendarView";
import ViewAllBookings from "./pages/book-slot/ViewAllBookings";
import AcademySettings from "./pages/admin/AcademySettings";
import EnquiryListPage from "./pages/enquiry/EnquiryListPage";
import AddEnquiryPage from "./pages/enquiry/AddEnquiryPage";
import EnquiryDetailsPage from "./pages/enquiry/EnquiryDetailsPage";
import UpdateEnquiryPage from "./pages/enquiry/UpdateEnquiryPage";
import RegistrationFormsListPage from "./pages/admin/RegistrationFormsListPage";
import RegistrationFormEntriesPage from "./pages/admin/RegistrationFormEntriesPage";
import PublicRegistrationPage from "./pages/PublicRegistrationPage";
import SummerCampList from "./pages/summercamp/SummerCampList";
import SummerCampCreate from "./pages/summercamp/SummerCampCreate";
import SummerCampDetails from "./pages/summercamp/SummerCampDetails";
import SummerCampEdit from "./pages/summercamp/SummerCampEdit";
import SummerCampEnrollments from "./pages/summercamp/SummerCampEnrollments";
import SummerCampConversion from "./pages/summercamp/SummerCampConversion";
import SummerCampAttendance from "./pages/summercamp/SummerCampAttendance";
import SummerCampEnrollmentDetail from "./pages/summercamp/SummerCampEnrollmentDetail";
import PlayerAttendanceHistoryPage from "./pages/regular-camp-attendance/PlayerAttendanceHistoryPage";
import PlayerAnalysisPage from "./pages/player/PlayerAnalysisPage";
import PlayerDrillsTab from "./pages/player/PlayerDrillsTab";
import DrillRecordingPage from "./pages/drills/DrillRecordingPage";
import PlayerAssessmentDashboardPage from "./pages/player/PlayerAssessmentDashboardPage";
import PlayerFeesTab from "./pages/player/PlayerFeesTab";
import PlayerAttendanceReportTab from "./pages/player/PlayerAttendanceReportTab";
// import PlayerMediaPage from "./pages/player/PlayerMediaPage"; // disabled 2026-07-31 — Media tab hidden pending content strategy
import OnboardingPage from "./pages/OnboardingPage";
import { checkOnboardingStatus } from "./api/auth.api";
import TeamMembersAdmin from "./pages/admin/TeamMembersAdmin";
import GenerateSlots from "./pages/slot-templates/GenerateSlots";
import ManageUsersPage from "./pages/ManageUsersPage";
import ManageBranchesPage from "./pages/ManageBranchesPage";
import AdminAuditPage from "./pages/admin/AdminAuditPage";
import AdminManualBooking from "./pages/book-slot/AdminManualBooking";
import AdminMembersPage from "./pages/admin/AdminMembersPage";
import AdminWhatsAppInbox from "./pages/admin/AdminWhatsAppInbox";
import MySubscription from "./pages/book-slot/MySubscription";
import UserProfilePage from "./pages/UserProfilePage";
import AdminRevenueDashboard from "./pages/admin/AdminRevenueDashboard";
import AdminExcelImportPage from "./pages/admin/AdminExcelImportPage";
import FeesDuePage from "./pages/admin/FeesDuePage";
import CyclesBehindPage from "./pages/admin/CyclesBehindPage";
import MerchandisePage from "./pages/admin/MerchandisePage";
import MonthSummaryPage from "./pages/admin/MonthSummaryPage";
// import PlayerCoachingPage from "./pages/player/PlayerCoachingPage"; // disabled 2026-07-31 — Coaching tab hidden pending content strategy
import CoachingDashboardPage from "./pages/coaching/CoachingDashboardPage";
import PlayerCoachingViewPage from "./pages/player/PlayerCoachingViewPage";
import UserFormPage from "./pages/UserFormPage";
import MatchSetupPage from "./pages/scoring/MatchSetupPage";
import LiveScorerPage from "./pages/scoring/LiveScorerPage";
import ManualEntryPage from "./pages/scoring/ManualEntryPage";
import PublicScorecardPage from "./pages/scoring/PublicScorecardPage";
import PublicPlayerProfilePage from "./pages/scoring/PublicPlayerProfilePage";
import MatchListPage from "./pages/scoring/MatchListPage";
import TournamentCreatePage from "./pages/scoring/TournamentCreatePage";
import TournamentDetailPage from "./pages/scoring/TournamentDetailPage";
import TournamentListPage from "./pages/scoring/TournamentListPage";
import CricketStatsPage from "./pages/CricketStatsPage";
import UmpireAssistPage from "./pages/umpire/UmpireAssistPage";
import PlayerSignupPage from "./pages/PlayerSignupPage";

// Add route after /my-bookings route:
<Route
  path="/my-subscription"
  element={
    <ProtectedRoute>
      <AppLayout>
        <MySubscription />
      </AppLayout>
    </ProtectedRoute>
  }
/>;

function App() {
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const navigate = useNavigate();

  // ── Check onboarding status once on app load ─────────────────────────────
  useEffect(() => {
    checkOnboardingStatus()
      .then((status) => {
        setOnboarded(status);
        if (!status) {
          navigate("/onboarding", { replace: true });
        }
      })
      .catch(() => {
        // If check fails (network error etc), allow normal flow
        setOnboarded(true);
      });
  }, []);

  // Show nothing while checking — avoids flash of login page
  if (onboarded === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <Routes>
      {/* DEFAULT */}
      <Route path="/" element={<Navigate to="/home" replace />} />

      {/* ONBOARDING — public, redirected to if not onboarded */}
      <Route path="/onboarding" element={<OnboardingPage />} />

      {/* PUBLIC */}
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/player-signup" element={<PlayerSignupPage />} />
      <Route
        path="/home"
        element={
          <AppLayout>
            <Home />
          </AppLayout>
        }
      />
      <Route
        path="/star-performer"
        element={
          <AppLayout>
            <StarPerformer />
          </AppLayout>
        }
      />

      <Route
        path="/cricket-stats"
        element={
          <AppLayout>
            <CricketStatsPage />
          </AppLayout>
        }
      />

      <Route
        path="/umpire-assist"
        element={
          <AppLayout>
            <UmpireAssistPage />
          </AppLayout>
        }
      />

      <Route
        path="/admin/cms/team"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <TeamMembersAdmin />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      {/* PROTECTED */}
      <Route
        path="/book-slot"
        element={
          <AppLayout>
            <BookSlot />
          </AppLayout>
        }
      />
      <Route path="/confirm-booking" element={<ConfirmBooking />} />
      <Route
        path="/payment"
        element={
          <RequireActiveBooking>
            <AppLayout>
              <Payment />
            </AppLayout>
          </RequireActiveBooking>
        }
      />
      <Route
        path="/booking-success"
        element={
          <AppLayout>
            <BookingSuccess />
          </AppLayout>
        }
      />
      <Route
        path="/my-bookings"
        element={
          <ProtectedRoute>
            <AppLayout>
              <MyBookings />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/my-subscription"
        element={
          <ProtectedRoute>
            <AppLayout>
              <MySubscription />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <AppLayout>
              <UserProfilePage />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      {/* ================= ADMIN ================= */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AdminDashboard />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/attendance"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AttendancePage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/drills"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <DrillRecordingPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/attendance/history/date/:date"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AttendanceDayHistoryPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/attendance/stats"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AttendanceStatsPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/attendance/excluded-dates"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AttendanceExcludedDatesPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/players/:playerId/attendance-history"
        element={<PlayerAttendanceHistoryPage />}
      />
      <Route
        path="/admin/slider"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AdminSliderManager />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/attendance/day/:date"
        element={<AttendanceDayHistoryPage />}
      />
      <Route
        path="/admin/users"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AdminUsers />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/users/new"
        element={
          <ProtectedRoute roles={["ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <UserFormPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/users/:publicId/edit"
        element={
          <ProtectedRoute roles={["ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <UserFormPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/players/register"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <RegisterPlayer />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/settings"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AcademySettings />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin/cricket/matches"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <MatchListPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/cricket/matches/new"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <MatchSetupPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/cricket/matches/:matchId/score"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            {/* No AppLayout — Live scorer is full screen dark UI */}
            <LiveScorerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/cricket/matches/:matchId/enter"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <ManualEntryPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin/cricket/tournaments"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <TournamentListPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/cricket/tournaments/new"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <TournamentCreatePage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/cricket/tournaments/:publicId"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <TournamentDetailPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      {/* ================= PLAYERS ================= */}
      <Route
        path="/admin/players"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <PlayersListPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/batches"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <BatchManagementPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/bookings"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <ViewAllBookings />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin/bookings/manual"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AdminManualBooking />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/whatsapp"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AdminWhatsAppInbox />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/members"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AdminMembersPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/revenue"
        element={
          <ProtectedRoute roles={["ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AdminRevenueDashboard />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/revenue/import"
        element={
          <ProtectedRoute roles={["ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AdminExcelImportPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/merchandise"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <MerchandisePage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/fees-due"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <FeesDuePage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/cycles-behind"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <CyclesBehindPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/month-summary"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <MonthSummaryPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/date-overrides"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <CalendarView />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      {/* PLAYER OVERVIEW WITH NESTED TABS */}
      <Route
        path="/admin/players/:playerPublicId"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <PlayerOverviewPage />
            </AppLayout>
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="info" replace />} />
        <Route path="info" element={<PlayerInfoPage />} />
        <Route path="stats" element={<PlayerStatsPage />} />
        <Route path="analysis" element={<PlayerAnalysisPage />} />
        <Route path="drills" element={<PlayerDrillsTab />} />
        <Route path="attendance-report" element={<PlayerAttendanceReportTab />} />
        <Route
          path="fees"
          element={
            <ProtectedRoute roles={["ROLE_SUPER_ADMIN"]}>
              <PlayerFeesTab />
            </ProtectedRoute>
          }
        />
        {/* <Route path="media" element={<PlayerMediaPage />} /> */}{/* disabled 2026-07-31 */}
        {/* <Route path="coaching" element={<PlayerCoachingPage />} /> */}{/* disabled 2026-07-31 */}
      </Route>

      <Route
        path="/admin/coaching"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <CoachingDashboardPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin/players/:playerPublicId/edit"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <UpdatePlayer />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      {/* ================= CRICKET STATS ================= */}
      <Route
        path="/admin/cricket-stats/add"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AddCricketStats />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/cricket-stats/pending"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <PendingStatReviewPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/player-assessment"
        element={<PlayerAssessmentDashboardPage />}
      />
      <Route
        path="/admin/slot-templates"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <SlotTemplateManagement />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/my-coaching"
        element={
          <ProtectedRoute
            roles={["ROLE_PLAYER", "ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}
          >
            <AppLayout>
              <PlayerCoachingViewPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/my-stats"
        element={
          <ProtectedRoute roles={["ROLE_PLAYER"]}>
            <AppLayout>
              <MySubmissionsPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/my-stats/submit"
        element={
          <ProtectedRoute roles={["ROLE_PLAYER"]}>
            <AppLayout>
              <MyStatsSubmitPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/resources"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <ManageResources />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/slot-templates/create"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <CreateEditTemplate />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/slot-templates/generate"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <GenerateSlots />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/slot-templates/:id/edit"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <CreateEditTemplate />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin/branches"
        element={
          <ProtectedRoute roles={["ROLE_SUPER_ADMIN"]}>
            <ManageBranchesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/users"
        element={
          <ProtectedRoute roles={["ROLE_SUPER_ADMIN"]}>
            <ManageUsersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/audit-log"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AdminAuditPage />
          </ProtectedRoute>
        }
      />

      {/* ================= ENQUIRIES ================= */}
      <Route
        path="/admin/enquiries"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <EnquiryListPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/enquiries/add"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <AddEnquiryPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/enquiries/:enquiryId"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <EnquiryDetailsPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/enquiries/:enquiryId/edit"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <UpdateEnquiryPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      {/* ================= REGISTRATION FORMS ================= */}
      <Route
        path="/admin/registration-forms"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <RegistrationFormsListPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/registration-forms/:publicId/entries"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <RegistrationFormEntriesPage />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      {/* Public, unauthenticated — the WhatsApp-shared link. No AppLayout: this is a
          standalone page for an anonymous visitor, same as /player-signup. */}
      <Route path="/register/:publicId" element={<PublicRegistrationPage />} />

      {/* ================= SUMMER CAMPS ================= */}
      <Route
        path="/admin/summer-camps"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <SummerCampList />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/summer-camps/create"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <SummerCampCreate />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/summer-camps/:campId/edit"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <SummerCampEdit />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/summer-camps/:campId"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <SummerCampDetails />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/summer-camps/:campId/enrollments"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <SummerCampEnrollments />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/summer-camps/:campId/enrollments/:enrollmentId"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <SummerCampEnrollmentDetail />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/summer-camps/:campId/enroll"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <SummerCampEnrollments />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/summer-camps/:campId/attendance"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <SummerCampAttendance />
            </AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/summer-camps/:campId/convert"
        element={
          <ProtectedRoute roles={["ROLE_ADMIN", "ROLE_SUPER_ADMIN"]}>
            <AppLayout>
              <SummerCampConversion />
            </AppLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/match/:matchId/scorecard"
        element={<PublicScorecardPage />}
      />
      <Route
        path="/players/:playerPublicId/profile"
        element={<PublicPlayerProfilePage />}
      />

      {/* CATCH-ALL */}
      <Route path="*" element={<Navigate to="/home" replace />} />
    </Routes>
  );
}

export default App;
