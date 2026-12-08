import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import {
  clearStoredTokens,
  getAccessToken,
  getRefreshToken,
  refreshAccessToken,
} from "./authRefresh";

function decodeRole(token) {
  if (!token) return "";
  try {
    const decoded = jwtDecode(token);
    const raw =
      decoded?.role ||
      decoded?.user_role ||
      decoded?.user?.role ||
      (Array.isArray(decoded?.groups) ? decoded.groups[0] : "") ||
      "";
    return String(raw).trim().toLowerCase();
  } catch {
    return "";
  }
}

function isTokenExpired(token) {
  if (!token) return true;
  try {
    const { exp } = jwtDecode(token);
    if (!exp) return false;
    return Date.now() >= exp * 1000 - 5000;
  } catch {
    return true;
  }
}

export default function ProtectedRoute({
  children,
  allowedRoles = [],
  redirectTo = "/signin",
}) {
  const location = useLocation();
  const [status, setStatus] = useState("checking");
  const [role, setRole] = useState("");

  useEffect(() => {
    let active = true;

    async function verifyAuth() {
      let token = getAccessToken("");
      const refresh = getRefreshToken("");

      if (!token && !refresh) {
        if (active) setStatus("denied");
        return;
      }

      if ((!token || isTokenExpired(token)) && refresh) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          token = refreshed;
        }
      }

      if (!token) {
        clearStoredTokens();
        if (active) setStatus("denied");
        return;
      }

      const resolvedRole =
        decodeRole(token) ||
        String(localStorage.getItem("user_role") || "")
          .trim()
          .toLowerCase();

      if (active) {
        setRole(resolvedRole);
        setStatus("allowed");
      }
    }

    verifyAuth();
    return () => {
      active = false;
    };
  }, [location.pathname]);

  if (status === "checking") {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs font-bold text-[#10002b]">
        Verifying session...
      </div>
    );
  }

  if (status === "denied") {
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  if (allowedRoles.length > 0) {
    const normalizedAllowed = allowedRoles.map((r) => String(r).toLowerCase());
    if (!normalizedAllowed.includes(role)) {
      return <Navigate to={redirectTo} state={{ from: location }} replace />;
    }
  }

  return children;
}