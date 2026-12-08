import {
  clearStoredTokens,
  getAccessToken,
  refreshAccessToken,
} from "../authRefresh";

// Same fallback as AdminDashboard.jsx so every page talks to the same backend.
const API_BASE =
  import.meta.env.VITE_API_URL || "https://smartcademic-project.onrender.com";

function authHeaders(token) {
  const headers = { "Content-Type": "application/json" };
  const resolved =
    token ||
    getAccessToken("") ||
    localStorage.getItem("access_token") ||
    localStorage.getItem("access");
  if (resolved) headers.Authorization = `Bearer ${resolved}`;
  return headers;
}

// Turns DRF error shapes ({detail}, {error}, {field: ["msg"]}) into one readable message.
function extractMessage(data, status) {
  if (data && typeof data === "object") {
    if (data.detail) return data.detail;
    if (data.error) return data.error;
    for (const value of Object.values(data)) {
      if (Array.isArray(value) && value.length) return String(value[0]);
      if (typeof value === "string" && value) return value;
    }
  }
  return `Request failed (${status})`;
}

async function fetchWithRefresh(path, token, options = {}) {
  const url = `${API_BASE}${path}`;
  let res = await fetch(url, {
    ...options,
    headers: {
      ...authHeaders(token),
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      res = await fetch(url, {
        ...options,
        headers: {
          ...authHeaders(nextToken),
          ...(options.headers || {}),
        },
      });
    }
  }

  // 204 No Content (deletes) has no body, so this falls back to {}.
  const data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    clearStoredTokens();
    if (!window.location.pathname.startsWith("/signin")) {
      window.location.assign("/signin");
    }
  }

  if (!res.ok) {
    throw new Error(extractMessage(data, res.status));
  }
  return data;
}

// NOTE: no `credentials: "include"`. We authenticate with a Bearer token,
// and credentialed requests break CORS unless the server is configured for it.
function requestJson(path, token) {
  return fetchWithRefresh(path, token, { method: "GET" });
}

function mutateJson(path, token, body, method = "POST") {
  return fetchWithRefresh(path, token, {
    method,
    body: JSON.stringify(body),
  });
}

function deleteJson(path, token) {
  return fetchWithRefresh(path, token, { method: "DELETE" });
}

function buildQuery(paramsObj = {}) {
  const params = new URLSearchParams();
  Object.entries(paramsObj).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      params.set(key, String(value).trim());
    }
  });
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

// ---------- Parent portal endpoints ----------
export function fetchParentMe(token) {
  return requestJson("/api/parents/me/", token);
}

export function updateParentMe(token, payload) {
  return mutateJson("/api/parents/me/", token, payload, "PATCH");
}

export function fetchParentChildren(token) {
  return requestJson("/api/parents/me/children/", token);
}

export function fetchParentReportCard(token, { studentId, term, year } = {}) {
  const qs = buildQuery({ student_id: studentId, term, year });
  return requestJson(`/api/parents/me/report-card/${qs}`, token);
}

export function fetchParentMarks(token, { studentId, term, year } = {}) {
  const qs = buildQuery({ student_id: studentId, term, year });
  return requestJson(`/api/parents/me/marks/${qs}`, token);
}

export function fetchParentSubmissions(token, { studentId } = {}) {
  const qs = buildQuery({ student_id: studentId });
  return requestJson(`/api/parents/me/submissions/${qs}`, token);
}

// ---------- Parent fees ----------
// ParentFeesView reads ?child= (not student_id) and ?term=
export function fetchParentFees(token, { studentId, term } = {}) {
  const qs = buildQuery({ child: studentId, term });
  return requestJson(`/api/parents/me/fees/${qs}`, token);
}

// payload: { child_id, fee_account_id, amount, phone_number }
export function payParentFee(token, payload) {
  return mutateJson("/api/parents/me/fees/pay/", token, payload);
}

// Poll one payment. If the M-Pesa callback is late, the server asks Daraja directly.
// Returns { id, status, status_display, reference_code, amount, balance, message, reason }
export function fetchParentPaymentStatus(token, paymentId) {
  return requestJson(`/api/parents/me/fees/payments/${paymentId}/status/`, token);
}

// ---------- Admin parent-linking endpoints ----------
export function fetchAdminParents(token, query = "") {
  const qs = buildQuery({ q: query });
  return requestJson(`/api/parents/admin/parents/${qs}`, token);
}

export function searchAdminStudents(token, query = "") {
  const qs = buildQuery({ q: query });
  return requestJson(`/api/parents/admin/students/${qs}`, token);
}

export function updateParentChildren(token, parentId, payload) {
  return mutateJson(`/api/parents/admin/${parentId}/children/`, token, payload);
}

// ---------- Admin fees: payments ----------
// filters: { status, term, student, classroom }
export function fetchAdminFeePayments(token, filters = {}) {
  const qs = buildQuery(filters);
  return requestJson(`/api/admin/fees/payments/${qs}`, token);
}

// payload: { fee_account, amount, method: CASH|BANK|MPESA, reference_code?, payer_phone? }
export function recordAdminFeePayment(token, payload) {
  return mutateJson("/api/admin/fees/payments/record/", token, payload);
}

// ---------- Admin fees: structures ----------
export function fetchAdminFeeStructures(token, filters = {}) {
  const qs = buildQuery(filters);
  return requestJson(`/api/admin/fees/structures/${qs}`, token);
}

export function createAdminFeeStructure(token, payload) {
  return mutateJson("/api/admin/fees/structures/", token, payload);
}

export function updateAdminFeeStructure(token, id, payload) {
  return mutateJson(`/api/admin/fees/structures/${id}/`, token, payload, "PATCH");
}

export function deleteAdminFeeStructure(token, id) {
  return deleteJson(`/api/admin/fees/structures/${id}/`, token);
}

// Creates an account for every student in the structure's class who lacks one.
export function generateAdminFeeAccounts(token, structureId) {
  return mutateJson(
    `/api/admin/fees/structures/${structureId}/generate-accounts/`,
    token,
    {}
  );
}

// ---------- Admin fees: student accounts ----------
// filters: { term, student, classroom }
export function fetchAdminFeeAccounts(token, filters = {}) {
  const qs = buildQuery(filters);
  return requestJson(`/api/admin/fees/accounts/${qs}`, token);
}

// payload: { student, fee_structure, arrears_carried_forward?, discount_or_bursary? }
export function createAdminFeeAccount(token, payload) {
  return mutateJson("/api/admin/fees/accounts/", token, payload);
}

// payload: { arrears_carried_forward?, discount_or_bursary? }
export function updateAdminFeeAccount(token, id, payload) {
  return mutateJson(`/api/admin/fees/accounts/${id}/`, token, payload, "PATCH");
}

export function deleteAdminFeeAccount(token, id) {
  return deleteJson(`/api/admin/fees/accounts/${id}/`, token);
}