import { useEffect, useMemo, useState } from "react";
import { jwtDecode } from "jwt-decode";
import Pagination, { usePagination } from "./Pagination";

const API_ORIGIN =
  import.meta.env.VITE_API_URL || "https://smartcademic-project.onrender.com";

const WORKER_CATEGORIES = [
  "Cook",
  "Groundsman",
  "Watchman / Security",
  "Cleaner",
  "Driver",
  "Support Staff",
];

const EMPLOYMENT_TYPES = ["Contract", "Casual", "Permanent"];
const WORKER_STATUSES = ["Active", "On Leave", "Inactive"];
const PAYMENT_METHODS = ["M-Pesa", "Bank Transfer", "Cash"];
const ADMIN_ROLES = new Set([
  "admin",
  "school_admin",
  "principal",
  "hr",
  "bursar",
  "superuser",
]);

const EMPTY_FORM = {
  id: null,
  staff_no: "",
  full_name: "",
  role: "",
  category: "Groundsman",
  employment_type: "Contract",
  phone_number: "",
  date_joined: new Date().toISOString().slice(0, 10),
  monthly_pay: "",
  duty_area: "",
  status: "Active",
};

const EMPTY_PAY_FORM = {
  worker: null,
  amount: "",
  pay_period: new Date().toISOString().slice(0, 7),
  payment_method: "M-Pesa",
  reference_code: "",
  notes: "",
};

const CONTROL_CLASS =
  "rounded-xl border border-[#c77dff]/60 bg-white px-3 py-2 text-sm font-medium text-[#10002b] focus:border-[#7b2cbf] focus:outline-none focus:ring-2 focus:ring-[#c77dff]/40";

function resolveRole(propRole, currentUser) {
  if (propRole) return String(propRole).trim().toLowerCase();
  if (currentUser?.is_staff || currentUser?.is_superuser) return "admin";

  const userObjRole =
    currentUser?.role || currentUser?.user_type || currentUser?.account_type;
  if (userObjRole) return String(userObjRole).trim().toLowerCase();

  const storedRole = localStorage.getItem("user_role");
  if (storedRole) return String(storedRole).trim().toLowerCase();

  const token =
    localStorage.getItem("access_token") || localStorage.getItem("access");
  if (token) {
    try {
      const decoded = jwtDecode(token);
      const tokenRole =
        decoded?.role ||
        decoded?.user_role ||
        decoded?.user?.role ||
        decoded?.groups?.[0];
      if (tokenRole) return String(tokenRole).trim().toLowerCase();
    } catch {
      // Ignore malformed token
    }
  }
  return "";
}

function getStoredToken(propToken) {
  return (
    propToken ||
    localStorage.getItem("access_token") ||
    localStorage.getItem("access") ||
    localStorage.getItem("worker_access_token") ||
    ""
  );
}

function formatKes(value) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return "0.00";
  return num.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatTime(isoStr) {
  if (!isoStr) return "-";
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  return dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getCurrentPositionAsync(options = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported on this device or browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
      ...options,
    });
  });
}

function formatGeolocationError(err) {
  if (!err) return "Unable to retrieve your current location.";
  if (err.code === 1) {
    return "Location permission was denied. Allow location access in browser/device settings and try again.";
  }
  if (err.code === 2) {
    return "Your location could not be determined. Move to a clearer area or check GPS.";
  }
  if (err.code === 3) {
    return "Location request timed out. Please try again.";
  }
  return err.message || "Unable to read GPS coordinates.";
}

async function apiRequest(url, { method = "GET", token = "", body = null } = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : null,
  });
  if (res.status === 204) return {};
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || data.message || `Request failed (${res.status})`);
  }
  return data;
}

function AdminWorkersView({ token, apiBase }) {
  const [workers, setWorkers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payForm, setPayForm] = useState(EMPTY_PAY_FORM);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");

  const [deletingId, setDeletingId] = useState(null);

  async function loadWorkersAndPayments() {
    setLoading(true);
    setError("");
    try {
      const [workersRes, paymentsRes] = await Promise.all([
        apiRequest(apiBase, { token }),
        apiRequest(`${apiBase}payments/`, { token }).catch(() => ({ payments: [] })),
      ]);
      const list = Array.isArray(workersRes)
        ? workersRes
        : workersRes.workers || workersRes.results || [];
      setWorkers(list);
      setPayments(Array.isArray(paymentsRes.payments) ? paymentsRes.payments : []);
    } catch (err) {
      setError(err.message || "Could not load workers directory.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWorkersAndPayments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBase, token]);

  const filteredWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workers.filter((w) => {
      if (categoryFilter !== "ALL" && w.category !== categoryFilter) return false;
      if (statusFilter !== "ALL" && w.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(w.full_name || "").toLowerCase().includes(q) ||
        String(w.staff_no || "").toLowerCase().includes(q) ||
        String(w.role || "").toLowerCase().includes(q) ||
        String(w.phone_number || "").toLowerCase().includes(q) ||
        String(w.duty_area || "").toLowerCase().includes(q)
      );
    });
  }, [workers, search, categoryFilter, statusFilter]);

  const pager = usePagination(filteredWorkers, 10);
  const paymentsPager = usePagination(payments, 6);

  const stats = useMemo(() => {
    const total = workers.length;
    const active = workers.filter((w) => w.status === "Active").length;
    const onLeave = workers.filter((w) => w.status === "On Leave").length;
    const payrollTotal = workers
      .filter((w) => w.status !== "Inactive")
      .reduce((sum, w) => sum + Number(w.monthly_pay || 0), 0);
    return { total, active, onLeave, payrollTotal };
  }, [workers]);

  function openCreateModal() {
    setForm({
      ...EMPTY_FORM,
      staff_no: `WRK-${String(workers.length + 1).padStart(3, "0")}`,
    });
    setFormError("");
    setModalOpen(true);
  }

  function openEditModal(worker) {
    setForm({
      id: worker.id,
      staff_no: worker.staff_no || "",
      full_name: worker.full_name || "",
      role: worker.role || "",
      category: worker.category || "Groundsman",
      employment_type: worker.employment_type || "Contract",
      phone_number: worker.phone_number || "",
      date_joined: (worker.date_joined || "").slice(0, 10) || "",
      monthly_pay: worker.monthly_pay ?? "",
      duty_area: worker.duty_area || "",
      status: worker.status || "Active",
    });
    setFormError("");
    setModalOpen(true);
  }

  function openPayModal(worker) {
    setPayForm({
      ...EMPTY_PAY_FORM,
      worker,
      amount: worker.monthly_pay ? String(Number(worker.monthly_pay)) : "",
      notes: worker.phone_number ? `Phone: ${worker.phone_number}` : "",
    });
    setPayError("");
    setPayModalOpen(true);
  }

  async function handleSaveWorker(e) {
    e.preventDefault();
    setFormError("");
    setNotice("");

    if (!form.full_name.trim()) {
      setFormError("Worker full name is required.");
      return;
    }

    setSaving(true);
    const payload = {
      staff_no: form.staff_no.trim(),
      full_name: form.full_name.trim(),
      role: (form.role || form.category).trim(),
      category: form.category,
      employment_type: form.employment_type,
      phone_number: form.phone_number.trim(),
      date_joined: form.date_joined || null,
      monthly_pay: form.monthly_pay === "" ? 0 : Number(form.monthly_pay),
      duty_area: form.duty_area.trim(),
      status: form.status,
    };

    try {
      if (form.id) {
        const updated = await apiRequest(`${apiBase}${form.id}/`, {
          method: "PATCH",
          token,
          body: payload,
        });
        const record = updated.worker || updated;
        setWorkers((prev) =>
          prev.map((item) => (item.id === form.id ? { ...item, ...record, id: form.id } : item))
        );
        setNotice(`Updated ${payload.full_name}.`);
      } else {
        const created = await apiRequest(apiBase, {
          method: "POST",
          token,
          body: payload,
        });
        const record = created.worker || created;
        setWorkers((prev) => [
          { ...payload, ...record, id: record.id ?? Date.now() },
          ...prev,
        ]);
        setNotice(
          record.invite_token
            ? `Added ${payload.full_name}. Invite code: ${record.invite_token}`
            : `Added ${payload.full_name} to workers directory.`
        );
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err.message || "Failed to save worker details.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePaySubmit(e) {
    e.preventDefault();
    if (!payForm.worker) return;
    setPayError("");
    setNotice("");
    setPaying(true);

    try {
      const res = await apiRequest(`${apiBase}${payForm.worker.id}/pay/`, {
        method: "POST",
        token,
        body: {
          amount: payForm.amount,
          pay_period: payForm.pay_period.trim(),
          payment_method: payForm.payment_method,
          reference_code: payForm.reference_code.trim(),
          notes: payForm.notes.trim(),
        },
      });
      if (res.payment) {
        setPayments((prev) => [res.payment, ...prev]);
      }
      if (res.worker) {
        setWorkers((prev) =>
          prev.map((w) => (w.id === res.worker.id ? res.worker : w))
        );
      }
      setNotice(
        `Paid KES ${formatKes(payForm.amount)} to ${payForm.worker.full_name} (${res.payment?.reference_code || "Recorded"}).`
      );
      setPayModalOpen(false);
    } catch (err) {
      setPayError(err.message || "Failed to record worker payment.");
    } finally {
      setPaying(false);
    }
  }

  async function handleDeleteWorker(worker) {
    setError("");
    setNotice("");
    setDeletingId(worker.id);
    try {
      await apiRequest(`${apiBase}${worker.id}/`, { method: "DELETE", token });
      setWorkers((prev) => prev.filter((w) => w.id !== worker.id));
      setNotice(`Removed ${worker.full_name} from workers directory.`);
    } catch (err) {
      setError(err.message || "Could not delete worker.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleQuickStatusToggle(worker) {
    const nextStatus = worker.status === "Active" ? "On Leave" : "Active";
    setNotice("");
    setError("");
    try {
      await apiRequest(`${apiBase}${worker.id}/`, {
        method: "PATCH",
        token,
        body: { status: nextStatus },
      });
      setWorkers((prev) =>
        prev.map((w) => (w.id === worker.id ? { ...w, status: nextStatus } : w))
      );
      setNotice(`${worker.full_name} marked as ${nextStatus}.`);
    } catch (err) {
      setError(err.message || "Could not update worker status.");
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 text-[#10002b]">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff]">
        <div>
          <h2 className="text-xl font-bold text-[#10002b]">School Workers & Payroll</h2>
          <p className="text-xs font-medium text-[#10002b]/80 mt-1">
            Manage cooks, groundsmen, watchmen/security, cleaners, drivers, and support staff
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadWorkersAndPayments}
            className="px-3.5 py-2 rounded-xl border border-[#c77dff]/60 bg-white text-xs font-bold text-[#5a189a] hover:bg-[#f3e8ff] cursor-pointer"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-[#7b2cbf] text-white text-xs font-bold hover:bg-[#5a189a] cursor-pointer"
          >
            + Add Worker
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff]">
          <p className="text-xs font-bold uppercase text-[#5a189a]">Total Workers</p>
          <p className="text-xl font-bold text-[#10002b] mt-1">{stats.total}</p>
        </div>
        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff]">
          <p className="text-xs font-bold uppercase text-[#5a189a]">Active Workers</p>
          <p className="text-xl font-bold text-emerald-700 mt-1">{stats.active}</p>
        </div>
        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff]">
          <p className="text-xs font-bold uppercase text-[#5a189a]">On Leave</p>
          <p className="text-xl font-bold text-amber-700 mt-1">{stats.onLeave}</p>
        </div>
        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff]">
          <p className="text-xs font-bold uppercase text-[#5a189a]">Monthly Wage Bill</p>
          <p className="text-xl font-bold text-[#5a189a] mt-1">
            KES {formatKes(stats.payrollTotal)}
          </p>
        </div>
      </div>

      <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-white grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            pager.setPage(1);
          }}
          placeholder="Search name, staff ID, role, phone..."
          aria-label="Search workers"
          className={CONTROL_CLASS}
        />

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            pager.setPage(1);
          }}
          aria-label="Filter by category"
          className={CONTROL_CLASS}
        >
          <option value="ALL">All Categories</option>
          {WORKER_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            pager.setPage(1);
          }}
          aria-label="Filter by status"
          className={CONTROL_CLASS}
        >
          <option value="ALL">All Statuses</option>
          {WORKER_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-red-300 bg-red-50 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}
      {notice && !error && (
        <div className="p-3.5 rounded-xl border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="p-6 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff] text-sm font-medium text-[#10002b]/75">
          Loading workers directory...
        </div>
      ) : filteredWorkers.length === 0 ? (
        <div className="p-6 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff] text-sm font-medium text-[#10002b]/75">
          No workers match the selected filters.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-[#c77dff]/60 bg-white">
            <table className="w-full text-left text-sm text-[#10002b]">
              <thead className="bg-[#faf5ff] border-b border-[#c77dff]/60 text-xs font-bold text-[#10002b]">
                <tr>
                  <th className="p-3">Staff No</th>
                  <th className="p-3">Worker</th>
                  <th className="p-3">Category & Type</th>
                  <th className="p-3">Duty / Area</th>
                  <th className="p-3">Phone</th>
                  <th className="p-3">Monthly Pay</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pager.pageItems.map((worker) => {
                  const statusBadge =
                    worker.status === "Active"
                      ? "bg-emerald-100 text-emerald-800"
                      : worker.status === "On Leave"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-red-100 text-red-800";

                  return (
                    <tr
                      key={worker.id}
                      className="border-b border-[#c77dff]/25 last:border-b-0 hover:bg-[#faf5ff]/60"
                    >
                      <td className="p-3 font-mono text-xs font-semibold">
                        {worker.staff_no || "-"}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{worker.full_name}</div>
                        {worker.role && worker.role !== worker.category && (
                          <div className="text-xs text-[#10002b]/65">{worker.role}</div>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-medium text-[#5a189a]">{worker.category}</div>
                        <div className="text-xs text-[#10002b]/65">
                          {worker.employment_type || "Contract"}
                        </div>
                      </td>
                      <td className="p-3 text-xs">{worker.duty_area || "-"}</td>
                      <td className="p-3 text-xs">{worker.phone_number || "-"}</td>
                      <td className="p-3 font-semibold whitespace-nowrap">
                        <div>KES {formatKes(worker.monthly_pay)}</div>
                        {worker.last_paid_at && (
                          <div className="text-[11px] font-normal text-emerald-700">
                            Last paid: KES {formatKes(worker.last_paid_amount)}
                          </div>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusBadge}`}>
                          {worker.status || "Active"}
                        </span>
                      </td>
                      <td className="p-3 whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openPayModal(worker)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 cursor-pointer"
                        >
                          Pay
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(worker)}
                          className="px-2.5 py-1 rounded-lg border border-[#c77dff] bg-[#faf5ff] text-[#5a189a] text-xs font-bold hover:bg-[#f3e8ff] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickStatusToggle(worker)}
                          className="px-2.5 py-1 rounded-lg bg-[#7b2cbf] text-white text-xs font-bold hover:bg-[#5a189a] cursor-pointer"
                        >
                          {worker.status === "Active" ? "Set Leave" : "Activate"}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === worker.id}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete ${worker.full_name} (${worker.staff_no})? Workers with payment or attendance history cannot be deleted.`
                              )
                            ) {
                              handleDeleteWorker(worker);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg border border-red-300 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                        >
                          {deletingId === worker.id ? "..." : "Delete"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Pagination pager={pager} unit="Workers" />
        </div>
      )}

      <section className="p-4 rounded-2xl border border-[#c77dff]/60 bg-white space-y-3">
        <h3 className="text-sm font-bold text-[#10002b]">Recent Worker Payments</h3>
        {payments.length === 0 ? (
          <p className="text-xs font-medium text-[#10002b]/75">
            No worker payments recorded yet.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-[#c77dff]/40">
              <table className="w-full text-left text-sm text-[#10002b]">
                <thead className="bg-[#faf5ff] border-b border-[#c77dff]/60 text-xs font-bold text-[#10002b]">
                  <tr>
                    <th className="p-3">Reference</th>
                    <th className="p-3">Worker</th>
                    <th className="p-3">Period</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentsPager.pageItems.map((pmt) => (
                    <tr
                      key={pmt.id}
                      className="border-b border-[#c77dff]/20 last:border-b-0 hover:bg-[#faf5ff]/60"
                    >
                      <td className="p-3 font-mono text-xs font-semibold">
                        {pmt.reference_code}
                      </td>
                      <td className="p-3 font-semibold">{pmt.worker_name}</td>
                      <td className="p-3 text-xs">{pmt.pay_period}</td>
                      <td className="p-3 text-xs">{pmt.payment_method}</td>
                      <td className="p-3 font-bold text-emerald-700">
                        KES {formatKes(pmt.amount)}
                      </td>
                      <td className="p-3 text-xs">{pmt.notes || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pager={paymentsPager} unit="Payments" />
          </div>
        )}
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#10002b]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={form.id ? "Edit worker" : "Add worker"}
        >
          <div className="w-full max-w-xl rounded-2xl border border-[#c77dff] bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#c77dff]/30 pb-3">
              <h3 className="text-lg font-bold text-[#10002b]">
                {form.id ? "Edit Worker Record" : "Add New Worker"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-xs font-bold text-[#5a189a] hover:underline cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveWorker} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">Full Name *</label>
                <input
                  type="text"
                  value={form.full_name}
                  onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
                  placeholder="e.g. Peter Kamau"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Staff Number *</label>
                <input
                  type="text"
                  value={form.staff_no}
                  onChange={(e) => setForm((p) => ({ ...p, staff_no: e.target.value }))}
                  placeholder="e.g. WRK-001"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  className={`${CONTROL_CLASS} w-full`}
                >
                  {WORKER_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Employment Type</label>
                <select
                  value={form.employment_type}
                  onChange={(e) => setForm((p) => ({ ...p, employment_type: e.target.value }))}
                  className={`${CONTROL_CLASS} w-full`}
                >
                  {EMPLOYMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Specific Role / Title</label>
                <input
                  type="text"
                  value={form.role}
                  onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                  placeholder="e.g. Head Cook, Night Watchman"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={form.phone_number}
                  onChange={(e) => setForm((p) => ({ ...p, phone_number: e.target.value }))}
                  placeholder="e.g. 0712345678"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Assigned Area / Shift</label>
                <input
                  type="text"
                  value={form.duty_area}
                  onChange={(e) => setForm((p) => ({ ...p, duty_area: e.target.value }))}
                  placeholder="e.g. Kitchen, Playing Field, Gate B"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Monthly Pay (KES)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.monthly_pay}
                  onChange={(e) => setForm((p) => ({ ...p, monthly_pay: e.target.value }))}
                  placeholder="e.g. 18000"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Date Joined</label>
                <input
                  type="date"
                  value={form.date_joined}
                  onChange={(e) => setForm((p) => ({ ...p, date_joined: e.target.value }))}
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                  className={`${CONTROL_CLASS} w-full`}
                >
                  {WORKER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {formError && (
                <p className="sm:col-span-2 text-xs font-semibold text-red-700">{formError}</p>
              )}

              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff] text-xs font-bold text-[#10002b] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#7b2cbf] text-white text-xs font-bold hover:bg-[#5a189a] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? "Saving..." : form.id ? "Save Changes" : "Create Worker"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {payModalOpen && payForm.worker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#10002b]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pay worker"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#c77dff] bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#c77dff]/30 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#10002b]">Pay Worker</h3>
                <p className="text-xs text-[#10002b]/75">
                  {payForm.worker.full_name} ({payForm.worker.staff_no} · {payForm.worker.category})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="text-xs font-bold text-[#5a189a] hover:underline cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handlePaySubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">Amount (KES) *</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={payForm.amount}
                  onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))}
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Pay Period *</label>
                <input
                  type="text"
                  value={payForm.pay_period}
                  onChange={(e) => setPayForm((p) => ({ ...p, pay_period: e.target.value }))}
                  placeholder="e.g. 2026-12"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Payment Method</label>
                <select
                  value={payForm.payment_method}
                  onChange={(e) => setPayForm((p) => ({ ...p, payment_method: e.target.value }))}
                  className={`${CONTROL_CLASS} w-full`}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Transaction / Receipt Reference (optional)
                </label>
                <input
                  type="text"
                  value={payForm.reference_code}
                  onChange={(e) => setPayForm((p) => ({ ...p, reference_code: e.target.value }))}
                  placeholder="Auto-generated if left blank"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Notes</label>
                <input
                  type="text"
                  value={payForm.notes}
                  onChange={(e) => setPayForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="e.g. December salary via M-Pesa"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              {payError && (
                <p className="text-xs font-semibold text-red-700">{payError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff] text-xs font-bold text-[#10002b] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paying}
                  className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {paying ? "Recording..." : "Record Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function WorkerPortalView({
  token: propToken,
  loginUrl,
  activateUrl,
  checkInUrl,
  checkOutUrl,
  attendanceUrl,
}) {
  const [token, setToken] = useState(() => getStoredToken(propToken));
  const [authMode, setAuthMode] = useState("login");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authNotice, setAuthNotice] = useState("");

  const [inviteToken, setInviteToken] = useState("");
  const [staffNo, setStaffNo] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [clocking, setClocking] = useState(false);
  const [gpsPreview, setGpsPreview] = useState(null);
  const [notes, setNotes] = useState("");
  const [statusBanner, setStatusBanner] = useState(null);

  useEffect(() => {
    if (propToken) setToken(propToken);
  }, [propToken]);

  async function loadAttendance(activeToken = token) {
    if (!activeToken) return;
    setLoadingLogs(true);
    try {
      const data = await apiRequest(attendanceUrl, { token: activeToken });
      setLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch (err) {
      setStatusBanner({
        type: "err",
        text: err.message || "Could not load attendance history.",
      });
    } finally {
      setLoadingLogs(false);
    }
  }

  useEffect(() => {
    if (token) {
      loadAttendance(token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayLog = useMemo(
    () => logs.find((item) => item.work_date === todayIso) || null,
    [logs, todayIso]
  );

  const pager = usePagination(logs, 8);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError("");
    setAuthNotice("");
    setAuthLoading(true);
    try {
      const data = await apiRequest(loginUrl, {
        method: "POST",
        body: { username: username.trim(), password },
      });
      const accessToken = data.access || data.access_token || data.token || "";
      if (!accessToken) {
        throw new Error("Login succeeded but no access token was returned.");
      }
      localStorage.setItem("worker_access_token", accessToken);
      setToken(accessToken);
      setPassword("");
    } catch (err) {
      setAuthError(err.message || "Sign-in failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleActivate(e) {
    e.preventDefault();
    setAuthError("");
    setAuthNotice("");

    if (newPassword.length < 8) {
      setAuthError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setAuthError("Passwords do not match.");
      return;
    }

    setAuthLoading(true);
    try {
      const res = await apiRequest(activateUrl, {
        method: "POST",
        body: {
          invite_token: inviteToken.trim(),
          staff_no: staffNo.trim(),
          password: newPassword,
        },
      });
      setAuthMode("login");
      setUsername(res.username || staffNo.trim().toLowerCase());
      setPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setAuthNotice(
        res.detail || "Account activated. Enter your password below to sign in."
      );
    } catch (err) {
      setAuthError(err.message || "Account activation failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem("worker_access_token");
    setToken("");
    setLogs([]);
    setGpsPreview(null);
    setStatusBanner(null);
  }

  async function handleClockAction(direction) {
    setStatusBanner(null);
    setClocking(direction);

    try {
      const pos = await getCurrentPositionAsync();
      const coords = {
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
        accuracy_meters:
          typeof pos.coords.accuracy === "number"
            ? Math.round(pos.coords.accuracy)
            : null,
      };
      setGpsPreview(coords);

      const endpoint = direction === "in" ? checkInUrl : checkOutUrl;
      const result = await apiRequest(endpoint, {
        method: "POST",
        token,
        body: {
          ...coords,
          notes: notes.trim(),
        },
      });

      const att = result.attendance;
      setNotes("");
      setStatusBanner({
        type: "ok",
        text:
          direction === "in"
            ? `Clocked in at ${formatTime(att?.check_in_at)} (${att?.check_in_distance_m ?? "-"}m from campus center).`
            : `Clocked out at ${formatTime(att?.check_out_at)} (${att?.hours_worked ?? "-"} hrs logged).`,
      });
      await loadAttendance(token);
    } catch (err) {
      const message =
        err && typeof err.code === "number"
          ? formatGeolocationError(err)
          : err.message || "Attendance action failed.";
      setStatusBanner({ type: "err", text: message });
    } finally {
      setClocking(false);
    }
  }

  if (!token) {
    return (
      <div className="max-w-md mx-auto p-4 pt-20 lg:pt-8 sm:p-6 text-[#10002b]">
        <div className="rounded-2xl border border-[#c77dff]/60 bg-white p-6 space-y-5 shadow-sm">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[#10002b]">Worker Attendance Portal</h1>
            <p className="text-xs font-medium text-[#10002b]/75">
              For cooks, groundsmen, watchmen/security, cleaners, drivers, and support staff
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#faf5ff] p-1 border border-[#c77dff]/40">
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setAuthError("");
              }}
              className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                authMode === "login"
                  ? "bg-[#7b2cbf] text-white"
                  : "text-[#10002b] hover:bg-white/70"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("activate");
                setAuthError("");
                setAuthNotice("");
              }}
              className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                authMode === "activate"
                  ? "bg-[#7b2cbf] text-white"
                  : "text-[#10002b] hover:bg-white/70"
              }`}
            >
              Activate Invite
            </button>
          </div>

          {authNotice && (
            <div className="p-3 rounded-xl border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800">
              {authNotice}
            </div>
          )}
          {authError && (
            <div className="p-3 rounded-xl border border-red-300 bg-red-50 text-xs font-semibold text-red-700">
              {authError}
            </div>
          )}

          {authMode === "login" ? (
            <form onSubmit={handleLogin} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">Username / Staff No</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. wrk-001"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 rounded-xl bg-[#7b2cbf] text-white text-xs font-bold hover:bg-[#5a189a] disabled:opacity-60 cursor-pointer"
              >
                {authLoading ? "Signing in..." : "Sign In to Clock In/Out"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleActivate} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">Staff Number *</label>
                <input
                  type="text"
                  value={staffNo}
                  onChange={(e) => setStaffNo(e.target.value)}
                  placeholder="e.g. WRK-001"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Invite Code *</label>
                <input
                  type="text"
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  placeholder="Paste invite code from school admin"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Create Password (min 8 chars) *
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Confirm Password *</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 rounded-xl bg-[#7b2cbf] text-white text-xs font-bold hover:bg-[#5a189a] disabled:opacity-60 cursor-pointer"
              >
                {authLoading ? "Activating..." : "Activate Worker Account"}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const hasClockedIn = Boolean(todayLog?.check_in_at);
  const hasClockedOut = Boolean(todayLog?.check_out_at);

  return (
    <div className="max-w-5xl mx-auto p-4 pt-20 lg:pt-6 sm:p-6 space-y-6 text-[#10002b]">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff]">
        <div>
          <h1 className="text-2xl font-bold text-[#10002b]">Geofenced Attendance</h1>
          <p className="text-xs font-medium text-[#10002b]/80 mt-1">
            Date: <strong>{todayIso}</strong> · Must be inside the active school geofence to clock in or out
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadAttendance(token)}
            className="px-3.5 py-2 rounded-xl border border-[#c77dff]/60 bg-white text-xs font-bold text-[#5a189a] hover:bg-[#f3e8ff] cursor-pointer"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="px-3.5 py-2 rounded-xl border border-[#c77dff]/60 bg-white text-xs font-bold text-[#10002b] hover:bg-[#f3e8ff] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>

      <div className="p-5 rounded-2xl border border-[#c77dff]/60 bg-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#10002b]">Today&apos;s Shift Status</h2>
            <p className="text-xs text-[#10002b]/75 mt-0.5">
              Clock In: <strong>{formatTime(todayLog?.check_in_at)}</strong> · Clock Out:{" "}
              <strong>{formatTime(todayLog?.check_out_at)}</strong> · Hours:{" "}
              <strong>{todayLog?.hours_worked ?? "-"}</strong>
            </p>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              hasClockedOut
                ? "bg-emerald-100 text-emerald-800"
                : hasClockedIn
                ? "bg-amber-100 text-amber-800"
                : "bg-[#faf5ff] text-[#5a189a] border border-[#c77dff]/50"
            }`}
          >
            {hasClockedOut
              ? "Shift Completed"
              : hasClockedIn
              ? "Clocked In"
              : "Not Clocked In"}
          </span>
        </div>

        <div>
          <label htmlFor="attendance-notes" className="block text-xs font-bold mb-1">
            Optional Duty Note
          </label>
          <input
            id="attendance-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Morning kitchen prep, Field maintenance, Gate shift"
            className={`${CONTROL_CLASS} w-full`}
          />
        </div>

        {statusBanner && (
          <div
            role="status"
            className={`p-3.5 rounded-xl border text-xs font-semibold ${
              statusBanner.type === "ok"
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-red-300 bg-red-50 text-red-700"
            }`}
          >
            {statusBanner.text}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={Boolean(clocking) || hasClockedIn}
            onClick={() => handleClockAction("in")}
            className="px-5 py-2.5 rounded-xl bg-[#7b2cbf] text-white text-xs font-bold hover:bg-[#5a189a] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {clocking === "in"
              ? "Verifying GPS & Clocking In..."
              : hasClockedIn
              ? "Already Clocked In"
              : "Clock In (Verify Location)"}
          </button>

          <button
            type="button"
            disabled={Boolean(clocking) || !hasClockedIn || hasClockedOut}
            onClick={() => handleClockAction("out")}
            className="px-5 py-2.5 rounded-xl border border-[#7b2cbf] bg-[#faf5ff] text-[#5a189a] text-xs font-bold hover:bg-[#f3e8ff] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {clocking === "out"
              ? "Verifying GPS & Clocking Out..."
              : hasClockedOut
              ? "Already Clocked Out"
              : "Clock Out (Verify Location)"}
          </button>
        </div>

        {gpsPreview && (
          <p className="text-[11px] font-medium text-[#10002b]/65">
            Last GPS reading: {gpsPreview.latitude}, {gpsPreview.longitude}
            {gpsPreview.accuracy_meters != null
              ? ` (±${gpsPreview.accuracy_meters}m accuracy)`
              : ""}
          </p>
        )}
      </div>

      <section className="p-4 rounded-2xl border border-[#c77dff]/60 bg-white space-y-3">
        <h2 className="text-sm font-bold text-[#10002b]">Recent Attendance Logs</h2>

        {loadingLogs ? (
          <p className="text-xs font-medium text-[#10002b]/75">Loading logs...</p>
        ) : logs.length === 0 ? (
          <p className="text-xs font-medium text-[#10002b]/75">
            No attendance logs recorded yet.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-[#c77dff]/40">
              <table className="w-full text-left text-sm text-[#10002b]">
                <thead className="bg-[#faf5ff] border-b border-[#c77dff]/60 text-xs font-bold text-[#10002b]">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Clock In</th>
                    <th className="p-3">Clock Out</th>
                    <th className="p-3">Hours</th>
                    <th className="p-3">Distance</th>
                    <th className="p-3">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.pageItems.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-[#c77dff]/20 last:border-b-0 hover:bg-[#faf5ff]/60"
                    >
                      <td className="p-3 font-semibold whitespace-nowrap">
                        {row.work_date}
                      </td>
                      <td className="p-3 text-xs whitespace-nowrap">
                        {formatTime(row.check_in_at)}
                      </td>
                      <td className="p-3 text-xs whitespace-nowrap">
                        {formatTime(row.check_out_at)}
                      </td>
                      <td className="p-3 font-bold text-[#5a189a]">
                        {row.hours_worked ?? "-"}
                      </td>
                      <td className="p-3 text-xs whitespace-nowrap">
                        {row.check_in_distance_m != null
                          ? `${row.check_in_distance_m}m`
                          : "-"}
                      </td>
                      <td className="p-3 text-xs">{row.notes || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination pager={pager} unit="Logs" />
          </div>
        )}
      </section>
    </div>
  );
}

export default function WorkersSection({
  token: propToken,
  currentUser = null,
  role = "",
  userRole = "",
  apiBase = `${API_ORIGIN}/api/admin/workers/`,
  loginUrl = `${API_ORIGIN}/api/accounts/auth/login/password/`,
  activateUrl = `${API_ORIGIN}/api/workers/activate/`,
  checkInUrl = `${API_ORIGIN}/api/workers/check-in/`,
  checkOutUrl = `${API_ORIGIN}/api/workers/check-out/`,
  attendanceUrl = `${API_ORIGIN}/api/workers/attendance/`,
}) {
  const token = getStoredToken(propToken);
  const effectiveRole = resolveRole(role || userRole, currentUser);
  const isAdmin = ADMIN_ROLES.has(effectiveRole);

  if (isAdmin) {
    return <AdminWorkersView token={token} apiBase={apiBase} />;
  }

  return (
    <WorkerPortalView
      token={token}
      loginUrl={loginUrl}
      activateUrl={activateUrl}
      checkInUrl={checkInUrl}
      checkOutUrl={checkOutUrl}
      attendanceUrl={attendanceUrl}
    />
  );
}