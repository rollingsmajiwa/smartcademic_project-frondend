import React, { useState, useEffect, useMemo } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "../pages/Footer";
import Sidebar from "./Sidebar";

const SIDEBAR_ROLES = new Set(["admin", "teacher", "student", "parent", "worker"]);

function resolveRole(userRole, pathname) {
  const propRole = String(userRole || "").trim().toLowerCase();
  if (SIDEBAR_ROLES.has(propRole)) {
    return propRole;
  }
  const pathRole = pathname
    .split("/")
    .filter(Boolean)
    .find((seg) => SIDEBAR_ROLES.has(seg.toLowerCase()));
  return pathRole ? pathRole.toLowerCase() : "";
}

function MainLayout({ userRole, children }) {
  const location = useLocation();

  const normalizedRole = useMemo(
    () => resolveRole(userRole, location.pathname),
    [userRole, location.pathname]
  );

  const [activeTab, setActiveTab] = useState(() =>
    normalizedRole === "worker" ? "workers" : "overview"
  );

  useEffect(() => {
    if (!normalizedRole) return;
    const parts = location.pathname.split("/").filter(Boolean);
    const dashboardIndex = parts.indexOf("dashboard");
    const subTab =
      dashboardIndex !== -1 && parts[dashboardIndex + 1] === normalizedRole
        ? parts[dashboardIndex + 2]
        : null;

    const nextTab =
      subTab || (normalizedRole === "worker" ? "workers" : "overview");

    setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
  }, [location.pathname, normalizedRole]);

  if (normalizedRole && SIDEBAR_ROLES.has(normalizedRole)) {
    const content = children
      ? React.isValidElement(children)
        ? React.cloneElement(children, {
            key: location.pathname,
            activeTab,
            setActiveTab,
            userRole: normalizedRole,
          })
        : children
      : (
        <Outlet
          context={{
            activeTab,
            setActiveTab,
            userRole: normalizedRole,
          }}
        />
      );

    return (
      <div className="min-h-screen flex flex-col lg:flex-row bg-[#faf5ff] text-[#10002b]">
        <Sidebar
          userRole={normalizedRole}
          baseRole={normalizedRole}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
        />
        <div className="flex-1 min-w-0">{content}</div>
      </div>
    );
  }

  return (
    <>
      <Navbar />
      {children ?? <Outlet />}
      <Footer />
    </>
  );
}

export default MainLayout;