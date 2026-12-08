const API_ORIGIN =
  import.meta.env.VITE_API_URL || "https://smartcademic-project.onrender.com";

const REFRESH_URL = `${API_ORIGIN}/api/accounts/token/refresh/`;

const TOKEN_KEYS = [
  "access_token",
  "access",
  "refresh_token",
  "refresh",
  "worker_access_token",
  "worker_refresh_token",
];

let refreshInFlight = null;

export function getAccessToken(fallback = "") {
  return (
    localStorage.getItem("access_token") ||
    localStorage.getItem("access") ||
    localStorage.getItem("worker_access_token") ||
    fallback ||
    ""
  );
}

export function getRefreshToken(fallback = "") {
  return (
    localStorage.getItem("refresh_token") ||
    localStorage.getItem("refresh") ||
    localStorage.getItem("worker_refresh_token") ||
    fallback ||
    ""
  );
}

export function clearStoredTokens() {
  TOKEN_KEYS.forEach((key) => localStorage.removeItem(key));
}

function saveTokens(access, refresh) {
  if (access) {
    localStorage.setItem("access_token", access);
    localStorage.setItem("access", access);
  }
  if (refresh) {
    localStorage.setItem("refresh_token", refresh);
    localStorage.setItem("refresh", refresh);
  }
}

export async function refreshAccessToken() {
  if (refreshInFlight) return refreshInFlight;

  const refresh = getRefreshToken("");
  if (!refresh) return "";

  refreshInFlight = (async () => {
    try {
      const res = await fetch(REFRESH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (!res.ok) return "";
      const data = await res.json().catch(() => ({}));
      const nextAccess = data.access || data.access_token || "";
      const nextRefresh = data.refresh || data.refresh_token || refresh;
      if (nextAccess) {
        saveTokens(nextAccess, nextRefresh);
      }
      return nextAccess;
    } catch {
      return "";
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export function installAxiosRefresh(axiosInstance) {
  if (!axiosInstance?.interceptors?.response) return () => {};

  const interceptorId = axiosInstance.interceptors.response.use(
    (response) => response,
    async (error) => {
      const originalRequest = error?.config;
      if (
        error?.response?.status === 401 &&
        originalRequest &&
        !originalRequest._retry
      ) {
        originalRequest._retry = true;
        const fresh = await refreshAccessToken();
        if (fresh) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${fresh}`;
          return axiosInstance(originalRequest);
        }
      }
      return Promise.reject(error);
    }
  );

  return () => axiosInstance.interceptors.response.eject(interceptorId);
}