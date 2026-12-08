import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';
import ProtectedRoute from '../ProtectedRoute';
import TeacherDashboard from './TeacherDashboard';
import AdminDashboard from './AdminDashboard';
import StudentDashboard from './StudentDashboard';
import ParentDashboard from './ParentDashboard';
import { getAccessToken } from '../authRefresh';

function resolveTabFromPath(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  const dashIdx = parts.indexOf('dashboard');
  if (dashIdx !== -1 && parts[dashIdx + 2]) {
    return parts[dashIdx + 2];
  }
  return null;
}

function resolveRoleFromPathOrToken(pathname, token) {
  if (pathname.includes('/dashboard/student')) return 'student';
  if (pathname.includes('/dashboard/teacher')) return 'teacher';
  if (pathname.includes('/dashboard/admin')) return 'admin';
  if (pathname.includes('/dashboard/worker')) return 'worker';
  if (pathname.includes('/dashboard/parent')) return 'parent';

  if (token) {
    try {
      const decoded = jwtDecode(token);
      if (decoded?.role) return String(decoded.role).trim().toLowerCase();
    } catch {
      // Ignore malformed token
    }
  }
  return 'student';
}

export default function MainDashboard() {
  const location = useLocation();
  const token = getAccessToken('');

  const [activeTab, setActiveTab] = useState(
    () => resolveTabFromPath(location.pathname) || 'overview'
  );

  useEffect(() => {
    const matchedTab = resolveTabFromPath(location.pathname);
    if (matchedTab) {
      setActiveTab((prev) => (prev === matchedTab ? prev : matchedTab));
    }
  }, [location.pathname]);

  const activeRole = resolveRoleFromPathOrToken(location.pathname, token);

  return (
    <div className="flex-1 min-w-0 overflow-y-auto">
      <Routes>
        {/* Student routes */}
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

        {/* Teacher routes */}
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

        {/* Admin routes (relative to /dashboard/...) */}
        <Route
          path="admin/*"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard activeTab={activeTab} setActiveTab={setActiveTab} />
            </ProtectedRoute>
          }
        />

        {/* Worker routes */}
        <Route
          path="worker/*"
          element={
            <ProtectedRoute allowedRoles={['worker', 'admin']}>
              <Navigate to="/dashboard/admin/overview" replace />
            </ProtectedRoute>
          }
        />

        {/* Parent routes */}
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

        {/* Fallback */}
        <Route
          path="*"
          element={<Navigate to={`/dashboard/${activeRole}/overview`} replace />}
        />
      </Routes>
    </div>
  );
}