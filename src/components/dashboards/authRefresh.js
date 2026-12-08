const API_BASE =
  import.meta.env.VITE_API_URL || "https://smartcademic-project.onrender.com";
const REFRESH_URL =
  import.meta.env.VITE_TOKEN_REFRESH_URL ||
  `${API_BASE}/api/accounts/token/refresh/`;

const ACCESS_KEYS = ["access_token", "access", "worker_access_token"];
const REFRESH_KEYS = ["refresh_token", "refresh", "worker_refresh_token"];

export function getAccessToken(fallbackToken = "") {
  if (fallbackToken) return fallbackToken;
  for (const key of ACCESS_KEYS) {
    const val = localStorage.getItem(key);
    if (val) return val;
  }
  return "";
}

export function getRefreshToken() {
  for (const key of REFRESH_KEYS) {
    const val = localStorage.getItem(key);
    if (val) return val;
  }
  return "";
}

export function saveTokens({ access, refresh } = {}) {
  if (access) {
    if (localStorage.getItem("access_token") !== null) {
      localStorage.setItem("access_token", access);
    }
    if (localStorage.getItem("access") !== null) {
      localStorage.setItem("access", access);
    }
    if (
      localStorage.getItem("access_token") === null &&
      localStorage.getItem("access") === null
    ) {
      localStorage.setItem("access_token", access);
    }
    if (localStorage.getItem("worker_access_token") !== null) {
      localStorage.setItem("worker_access_token", access);
    }
  }

  if (refresh) {
    if (localStorage.getItem("refresh_token") !== null) {
      localStorage.setItem("refresh_token", refresh);
    }
    if (localStorage.getItem("refresh") !== null) {
      localStorage.setItem("refresh", refresh);
    }
    if (
      localStorage.getItem("refresh_token") === null &&
      localStorage.getItem("refresh") === null
    ) {
      localStorage.setItem("refresh_token", refresh);
    }
    if (localStorage.getItem("worker_refresh_token") !== null) {
      localStorage.setItem("worker_refresh_token", refresh);
    }
  }
}

export function clearStoredTokens() {
  [...ACCESS_KEYS, ...REFRESH_KEYS].forEach((key) =>
    localStorage.removeItem(key)
  );
}

export function endSession(loginPath = "/signin") {
  clearStoredTokens();
  if (
    typeof window !== "undefined" &&
    !window.location.pathname.startsWith(loginPath)
  ) {
    window.location.assign(loginPath);
  }
}

let inFlightRefresh = null;

export function refreshAccessToken() {
  const refresh = getRefreshToken();
  if (!refresh) return Promise.resolve("");

  if (!inFlightRefresh) {
    inFlightRefresh = fetch(REFRESH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
    })
      .then(async (res) => {
        if (!res.ok) return "";
        const data = await res.json().catch(() => ({}));
        const nextAccess =
          data.access || data.access_token || data.token || "";
        const nextRefresh = data.refresh || data.refresh_token || "";
        if (nextAccess) {
          saveTokens({ access: nextAccess, refresh: nextRefresh });
        }
        return nextAccess;
      })
      .catch(() => "")
      .finally(() => {
        inFlightRefresh = null;
      });
  }

  return inFlightRefresh;
}

export function installAxiosRefresh(axiosInstance, loginPath = "/signin") {
  const id = axiosInstance.interceptors.response.use(
    (response) => response,
    async (error) => {
      const original = error.config;
      const isRefreshCall = String(original?.url || "").includes(
        "/token/refresh/"
      );

      if (
        error.response?.status === 401 &&
        original &&
        !original._retry &&
        !isRefreshCall
      ) {
        original._retry = true;
        const hadRefreshToken = Boolean(getRefreshToken());
        const nextAccess = await refreshAccessToken();

        if (nextAccess) {
          original.headers = {
            ...(original.headers || {}),
            Authorization: `Bearer ${nextAccess}`,
          };
          return axiosInstance(original);
        }

        if (hadRefreshToken) {
          endSession(loginPath);
        }
      }

      return Promise.reject(error);
    }
  );

  return () => axiosInstance.interceptors.response.eject(id);
}