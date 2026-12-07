import React from 'react';
import { Navigate } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';

function resolveUserRole(decoded) {
  const tokenRole =
    decoded?.role ||
    decoded?.user_role ||
    decoded?.user?.role ||
    decoded?.groups?.[0];

  if (tokenRole) {
    return String(tokenRole).trim().toLowerCase();
  }

  const savedRole = localStorage.getItem('user_role');
  if (savedRole) {
    return String(savedRole).trim().toLowerCase();
  }

  try {
    const rawUser = localStorage.getItem('current_user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const uRole = parsed?.role || parsed?.user_type || parsed?.account_type;
      if (uRole) return String(uRole).trim().toLowerCase();
    }
  } catch {
    // Ignore malformed JSON in localStorage
  }

  return '';
}

function isTokenExpired(decoded) {
  if (!decoded || typeof decoded.exp !== 'number') {
    return false;
  }
  const nowInSeconds = Math.floor(Date.now() / 1000);
  return decoded.exp <= nowInSeconds;
}

function clearAuthStorage() {
  localStorage.removeItem('access_token');
  localStorage.removeItem('access');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('refresh');
  localStorage.removeItem('worker_access_token');
  localStorage.removeItem('user_role');
  localStorage.removeItem('current_user');
}

export default function ProtectedRoute({ children, allowedRoles }) {
  const token =
    localStorage.getItem('access_token') ||
    localStorage.getItem('access') ||
    localStorage.getItem('worker_access_token');

  if (!token) {
    return <Navigate to="/signin" replace />;
  }

  try {
    const decoded = jwtDecode(token);
    if (isTokenExpired(decoded)) {
      clearAuthStorage();
      return <Navigate to="/signin" replace />;
    }

    const userRole = resolveUserRole(decoded);

    if (allowedRoles && allowedRoles.length > 0) {
      const normalizedAllowed = allowedRoles.map((r) => String(r).trim().toLowerCase());
      if (!normalizedAllowed.includes(userRole)) {
        if (userRole === 'worker') {
          return <Navigate to="/dashboard/worker/workers" replace />;
        }
        if (userRole) {
          return <Navigate to={`/dashboard/${userRole}`} replace />;
        }
        return <Navigate to="/signin" replace />;
      }
    }

    return children;
  } catch {
    clearAuthStorage();
    return <Navigate to="/signin" replace />;
  }
}