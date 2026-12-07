import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import ProtectedRoute from '../ProtectedRoute';
import Sidebar from '../Sidebar';
import TeacherDashboard from './TeacherDashboard';
import AdminDashboard from './AdminDashboard';
import StudentDashboard from './StudentDashboard';
import ParentDashboard from './ParentDashboard';
import { jwtDecode } from 'jwt-decode';

function resolveTabFromPath(pathname) {
  // Teacher tabs
  if (pathname.includes('/dashboard/teacher/reports')) return 'reports';
  if (pathname.includes('/dashboard/teacher/submissions')) return 'submissions';
  if (pathname.includes('/dashboard/teacher/revisions')) return 'revisions';
  if (pathname.includes('/dashboard/teacher/overview')) return 'overview';

  // Admin tabs
  if (pathname.includes('/dashboard/admin/fees')) return 'fees';
  if (pathname.includes('/dashboard/admin/parents')) return 'parents';
  if (pathname.includes('/dashboard/admin/teachers')) return 'teachers';
  if (pathname.includes('/dashboard/admin/students')) return 'students';
  if (pathname.includes('/dashboard/admin/classrooms')) return 'classrooms';
  if (pathname.includes('/dashboard/admin/attendance')) return 'attendance';
  if (pathname.includes('/dashboard/admin/workers')) return 'workers';
  if (pathname.includes('/dashboard/admin/overview')) return 'overview';

  // Worker tabs
  if (pathname.includes('/dashboard/worker/attendance')) return 'attendance';
  if (pathname.includes('/dashboard/worker/overview')) return 'overview';

  // Parent tabs
  if (pathname.includes('/dashboard/parent/fees')) return 'fees';
  if (pathname.includes('/dashboard/parent/submissions')) return 'submissions';
  if (pathname.includes('/dashboard/parent/marks')) return 'marks';
  if (pathname.includes('/dashboard/parent/report-card')) return 'report-card';
  if (pathname.includes('/dashboard/parent/overview')) return 'overview';

  return null;
}

export default function MainDashboard() {
  const location = useLocation();

  // Start from the URL so the first render already shows the right tab.
  const [activeTab, setActiveTab] = useState(
    () => resolveTabFromPath(location.pathname) || 'overview'
  );

  const token =
    localStorage.getItem('access_token') || localStorage.getItem('access') || '';
  let userRole = 'student';

  if (token) {
    try {
      const decoded = jwtDecode(token);
      userRole = decoded.role || 'student';
    } catch {
      userRole = 'student';
    }
  }

  let displayRole = userRole;
  if (location.pathname.includes('/dashboard/student')) {
    displayRole = 'student';
  } else if (location.pathname.includes('/dashboard/teacher')) {
    displayRole = 'teacher';
  } else if (location.pathname.includes('/dashboard/admin')) {
    displayRole = 'admin';
  } else if (location.pathname.includes('/dashboard/worker')) {
    displayRole = 'worker';
  } else if (location.pathname.includes('/dashboard/parent')) {
    displayRole = 'parent';
  }

  const fallbackRole = ['student', 'teacher', 'admin', 'worker', 'parent'].includes(
    displayRole
  )
    ? displayRole
    : 'student';

  useEffect(() => {
    const matchedTab = resolveTabFromPath(location.pathname);
    if (matchedTab) {
      setActiveTab(matchedTab);
    }
  }, [location.pathname]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar
        userRole={displayRole}
        baseRole={userRole}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
      />

      <div className="flex-1 overflow-y-auto">
        <Routes>
          <Route
            path="student/:subpage"
            element={
              <ProtectedRoute allowedRoles={['student', 'admin', 'teacher']}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="student"
            element={
              <ProtectedRoute allowedRoles={['student', 'admin', 'teacher']}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />

          {/* Dedicated Teacher Report Forms Route */}
          <Route
            path="teacher/reports"
            element={
              <ProtectedRoute allowedRoles={['teacher', 'admin']}>
                <TeacherDashboard
                  token={token}
                  activeTab="reports"
                  setActiveTab={setActiveTab}
                />
              </ProtectedRoute>
            }
          />

          {/* Catch-all Teacher Routes */}
          <Route
            path="teacher/*"
            element={
              <ProtectedRoute allowedRoles={['teacher', 'admin']}>
                <TeacherDashboard
                  token={token}
                  activeTab={activeTab}
                  setActiveTab={setActiveTab}
                />
              </ProtectedRoute>
            }
          />

          {/* Admin: AdminDashboard reads the tab from the URL itself
              (including /fees and /workers), so one catch-all route is enough. */}
          <Route
            path="admin/*"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* Worker routes (replace element with your WorkerAttendance / WorkerDashboard component when ready) */}
          <Route
            path="worker/*"
            element={
              <ProtectedRoute allowedRoles={['worker', 'admin']}>
                <Navigate to="/dashboard/admin/overview" replace />
              </ProtectedRoute>
            }
          />

          {/* Dedicated Parent Fees Route */}
          <Route
            path="parent/fees"
            element={
              <ProtectedRoute allowedRoles={['parent', 'admin']}>
                <ParentDashboard
                  token={token}
                  activeTab="fees"
                  setActiveTab={setActiveTab}
                />
              </ProtectedRoute>
            }
          />

          {/* Catch-all Parent Routes */}
          <Route
            path="parent/*"
            element={
              <ProtectedRoute allowedRoles={['parent', 'admin']}>
                <ParentDashboard
                  token={token}
                  activeTab={activeTab}
                  setActiveTab={setActiveTab}
                />
              </ProtectedRoute>
            }
          />

          <Route
            path="*"
            element={<Navigate to={`/dashboard/${fallbackRole}/overview`} replace />}
          />
        </Routes>
      </div>
    </div>
  );
}