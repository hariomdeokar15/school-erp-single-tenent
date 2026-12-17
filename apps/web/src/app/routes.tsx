import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "../features/auth/AuthContext";
import { SignInPage } from "../features/auth/SignInPage";
import { ChangePasswordPage } from "../features/auth/ChangePasswordPage";
import { RequireAuth } from "../features/auth/RequireAuth";
import { WorkspaceLayout } from "../features/workspace/WorkspaceLayout";
import { PermissionRoute } from "../features/workspace/PermissionRoute";
import { DashboardRouter } from "../features/dashboards/shared/DashboardRouter";
import { AcademicPage, MyClassesPage } from "../features/academic/AcademicPage";
import { StudentProfilePage } from "../features/students/StudentProfilePage";
import { StudentsPage } from "../features/students/StudentsPage";
import { StudentPromotionPage } from "../features/students/StudentPromotionPage";
import { StaffUsersPage } from "../features/staff/StaffUsersPage";
import { ForgotPasswordPage } from "../features/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "../features/auth/ResetPasswordPage";
import { VerifyEmailPage } from "../features/auth/VerifyEmailPage";
import { FamilySetupPage } from "../features/auth/FamilySetupPage";
import { AcademicReportsPage } from "../features/reports/AcademicReportsPage";
import { AttendancePage } from "../features/attendance/AttendancePage";

export function AppRoutes() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<SignInRoute />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/family-setup" element={<FamilySetupPage />} />
          <Route path="/change-password" element={<ChangePasswordRoute />} />
          <Route
            element={
              <RequireAuth>
                <WorkspaceLayout />
              </RequireAuth>
            }
          >
            <Route index element={<DashboardRouter />} />
            <Route
              path="academic"
              element={
                <PermissionRoute permission="academic:read">
                  <AcademicPage />
                </PermissionRoute>
              }
            />
            <Route
              path="my-classes"
              element={
                <PermissionRoute permission="academic:read">
                  <MyClassesPage />
                </PermissionRoute>
              }
            />
            <Route
              path="attendance"
              element={
                <PermissionRoute permission="attendance:read">
                  <AttendancePage />
                </PermissionRoute>
              }
            />
            <Route
              path="students"
              element={
                <PermissionRoute permission="student:read">
                  <StudentsPage />
                </PermissionRoute>
              }
            />
            <Route
              path="students/:id"
              element={
                <PermissionRoute permission="student:read">
                  <StudentProfilePage />
                </PermissionRoute>
              }
            />
            <Route
              path="students/promote"
              element={
                <PermissionRoute permission="student:write">
                  <StudentPromotionPage />
                </PermissionRoute>
              }
            />
            <Route
              path="reports/academic"
              element={
                <PermissionRoute permission="student:read">
                  <AcademicReportsPage />
                </PermissionRoute>
              }
            />
            <Route
              path="staff-users"
              element={
                <PermissionRoute permission="user:manage">
                  <StaffUsersPage />
                </PermissionRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

function SignInRoute() {
  const { user } = useAuth();
  return user ? (
    <Navigate to={user.mustChangePassword ? "/change-password" : "/"} replace />
  ) : (
    <SignInPage />
  );
}

function ChangePasswordRoute() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return user.mustChangePassword ? (
    <ChangePasswordPage />
  ) : (
    <Navigate to="/" replace />
  );
}
