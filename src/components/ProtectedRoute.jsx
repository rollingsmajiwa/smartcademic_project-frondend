import React, { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import {
  clearStoredTokens,
  getAccessToken,
  getRefreshToken,
  refreshAccessToken,
} from "../authRefresh";

const ADMIN_ROLE_ALIASES = new Set([
  "admin",
  "school_admin",
  "principal",
  "hr",
  "bursar",
  "superuser",
]);

function normalizeRole(role) {
  const clean = String(role || "").trim().toLowerCase();
  return ADMIN_ROLE_ALIASES.has(clean) ? "admin" : clean;
}

function resolveUserRole(decoded) {
  const tokenRole =
    decoded?.role ||
    decoded?.user_role ||
    decoded?.user?.role ||
    decoded?.groups?.[0];

  if (tokenRole) {
    return normalizeRole(tokenRole);
  }

  const savedRole = localStorage.getItem("user_role");
  if (savedRole) {
    return normalizeRole(savedRole);
  }

  try {
    const rawUser = localStorage.getItem("current_user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed?.is_staff || parsed?.is_superuser) return "admin";
      const uRole = parsed?.role || parsed?.user_type || parsed?.account_type;
      if (uRole) return normalizeRole(uRole);
    }
  } catch {
    // Ignore malformed JSON in localStorage
  }

  return "";
}

function isTokenExpired(decoded) {
  if (!decoded || typeof decoded.exp !== "number") {
    return false;
  }
  const nowInSeconds = Math.floor(Date.now() / 1000);
  return decoded.exp <= nowInSeconds;
}

export default function ProtectedRoute({ children, allowedRoles }) {
  const location = useLocation();
  const initialToken = getAccessToken("");
  const [activeToken, setActiveToken] = useState(initialToken);
  const [checkingRefresh, setCheckingRefresh] = useState(() => {
    if (!initialToken) return false;
    try {
      const decoded = jwtDecode(initialToken);
      return isTokenExpired(decoded) && Boolean(getRefreshToken());
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let cancelled = false;
    const current = getAccessToken("");

    if (!current) {
      setActiveToken("");
      setCheckingRefresh(false);
      return;
    }

    try {
      const decoded = jwtDecode(current);
      if (!isTokenExpired(decoded)) {
        setActiveToken(current);
        setCheckingRefresh(false);
        return;
      }

      if (!getRefreshToken()) {
        clearStoredTokens();
        setActiveToken("");
        setCheckingRefresh(false);
        return;
      }

      setCheckingRefresh(true);
      refreshAccessToken().then((refreshed) => {
        if (cancelled) return;
        if (refreshed) {
          setActiveToken(refreshed);
        } else {
          clearStoredTokens();
          setActiveToken("");
        }
        setCheckingRefresh(false);
      });
    } catch {
      clearStoredTokens();
      setActiveToken("");
      setCheckingRefresh(false);
    }

    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  if (checkingRefresh) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center p-6 text-sm font-semibold text-[#5a189a]">
        Refreshing session...
      </div>
    );
  }

  if (!activeToken) {
    return <Navigate to="/signin" state={{ from: location }} replace />;
  }

  try {
    const decoded = jwtDecode(activeToken);
    const userRole = resolveUserRole(decoded);

    if (allowedRoles && allowedRoles.length > 0) {
      const normalizedAllowed = allowedRoles.map((r) => normalizeRole(r));
      if (!normalizedAllowed.includes(userRole)) {
        if (userRole === "worker") {
          return <Navigate to="/dashboard/worker/workers" replace />;
        }
        if (userRole) {
          return <Navigate to={`/dashboard/${userRole}/overview`} replace />;
        }
        return <Navigate to="/signin" replace />;
      }
    }

    return children;
  } catch {
    clearStoredTokens();
    return <Navigate to="/signin" replace />;
  }
}