// Same fallback as AdminDashboard.jsx so every page talks to the same backend.
const API_BASE =
  import.meta.env.VITE_API_URL || "https://smartcademic-project.onrender.com";

function authHeaders(token) {
  const headers = { "Content-Type": "application/json" };
  const resolved =
    token ||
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

async function parseResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractMessage(data, res.status));
  }
  return data;
}

// NOTE: no `credentials: "include"`. We authenticate with a Bearer token,
// and credentialed requests break CORS unless the server is configured for it.
async function requestJson(path, token) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "GET",
    headers: authHeaders(token),
  });
  return parseResponse(res);
}

async function mutateJson(path, token, body, method = "POST") {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  return parseResponse(res);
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

// ---------- Parent fees (NEW) ----------
// ParentFeesView reads ?child= (not student_id) and ?term=
export function fetchParentFees(token, { studentId, term } = {}) {
  const qs = buildQuery({ child: studentId, term });
  return requestJson(`/api/parents/me/fees/${qs}`, token);
}

// payload: { child_id, fee_account_id, amount, phone_number }
export function payParentFee(token, payload) {
  return mutateJson("/api/parents/me/fees/pay/", token, payload);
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

// ---------- Admin fee endpoints (NEW) ----------
// filters: { status, term, student, classroom }
export function fetchAdminFeePayments(token, filters = {}) {
  const qs = buildQuery(filters);
  return requestJson(`/api/admin/fees/payments/${qs}`, token);
}

export function fetchAdminFeeAccounts(token, filters = {}) {
  const qs = buildQuery(filters);
  return requestJson(`/api/admin/fees/accounts/${qs}`, token);
}