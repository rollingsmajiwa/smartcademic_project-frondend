import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import MainLayout from "./components/MainLayout";
import Home from "./pages/Home";
import Services from "./pages/Services";
import Contact from "./pages/Contact";
import About from "./pages/About";
import SignIn from "./pages/SignIn";
import SignUp from "./pages/SignUP";
import PrivacyPolicy from "./pages/Privacy";
import TermsOfService from "./pages/TermsOfService";
import ProtectedRoute from "./components/ProtectedRoute";
import ParentDashboard from "./components/dashboards/ParentDashboard";
import AdminDashboard from "./components/dashboards/AdminDashboard";
import TeacherDashboard from "./components/dashboards/TeacherDashboard";
import StudentDashboard from "./components/dashboards/StudentDashboard";
import WorkersSection from "./components/dashboards/WorkersSection";

function getStoredToken() {
  return (
    localStorage.getItem("access_token") ||
    localStorage.getItem("access") ||
    localStorage.getItem("worker_access_token") ||
    ""
  );
}

function getStoredUser() {
  try {
    const rawUser = localStorage.getItem("current_user");
    return rawUser ? JSON.parse(rawUser) : null;
  } catch {
    return null;
  }
}

function resolveStoredRole(token) {
  const savedRole = localStorage.getItem("user_role");
  if (savedRole) {
    return String(savedRole).trim().toLowerCase();
  }
  const storedUser = getStoredUser();
  if (storedUser?.role) {
    return String(storedUser.role).trim().toLowerCase();
  }
  if (!token) return "";
  try {
    const decoded = jwtDecode(token);
    const role =
      decoded?.role ||
      decoded?.user_role ||
      decoded?.user?.role ||
      decoded?.groups?.[0] ||
      "";
    return String(role).trim().toLowerCase();
  } catch {
    return "";
  }
}

function DashboardRedirect() {
  const token = getStoredToken();

  if (!token) {
    return <Navigate to="/signin" replace />;
  }

  const role = resolveStoredRole(token);
  if (role === "worker") {
    return <Navigate to="/dashboard/worker/workers" replace />;
  }
  if (role) {
    return <Navigate to={`/dashboard/${role}/overview`} replace />;
  }

  return <Navigate to="/signin" replace />;
}

function AdminDashboardRouteView() {
  const currentUser = getStoredUser();
  return <AdminDashboard currentUser={currentUser} />;
}

function WorkerPortalRouteView() {
  const token = getStoredToken();
  const currentUser = getStoredUser();

  return <WorkersSection currentUser={currentUser} role="worker" token={token} />;
}

function App() {
  return (
    <Routes>
      {/* Public Pages */}
      <Route element={<MainLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/services" element={<Services />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
      </Route>

      {/* Auth Pages */}
      <Route path="/signin" element={<SignIn />} />
      <Route path="/signup" element={<SignUp />} />

      {/* Dashboard Entry */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute
            allowedRoles={["parent", "student", "teacher", "admin", "worker"]}
          >
            <DashboardRedirect />
          </ProtectedRoute>
        }
      />

      {/* Parent Dashboard */}
      <Route
        path="/dashboard/parent/*"
        element={
          <ProtectedRoute allowedRoles={["parent"]}>
            <MainLayout userRole="parent">
              <ParentDashboard />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Admin Dashboard (includes /dashboard/admin/workers for workers & payroll) */}
      <Route
        path="/dashboard/admin/*"
        element={
          <ProtectedRoute allowedRoles={["admin"]}>
            <MainLayout userRole="admin">
              <AdminDashboardRouteView />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Teacher Dashboard (includes BoM teachers using standard teacher login & flow) */}
      <Route
        path="/dashboard/teacher/*"
        element={
          <ProtectedRoute allowedRoles={["teacher"]}>
            <MainLayout userRole="teacher">
              <TeacherDashboard />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Student Dashboard */}
      <Route
        path="/dashboard/student/*"
        element={
          <ProtectedRoute allowedRoles={["student"]}>
            <MainLayout userRole="student">
              <StudentDashboard />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Worker Portal Route (cooks, groundsmen, watchmen, cleaners, drivers, support staff) */}
      <Route
        path="/dashboard/worker/*"
        element={
          <ProtectedRoute allowedRoles={["worker", "admin"]}>
            <MainLayout userRole="worker">
              <WorkerPortalRouteView />
            </MainLayout>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export default App;