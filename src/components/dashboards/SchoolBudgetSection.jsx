import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import Pagination, { usePagination } from "./Pagination";

const API_ORIGIN =
  import.meta.env.VITE_API_URL || "https://smartcademic-project.onrender.com";

const CATEGORIES = [
  { value: "MEALS", label: "Meals & Kitchen" },
  { value: "UTILITIES", label: "Bills & Utilities" },
  { value: "PAYROLL", label: "Staff & Payroll" },
  { value: "ACADEMICS", label: "Teaching & Learning" },
  { value: "MAINTENANCE", label: "Maintenance & Operations" },
  { value: "OTHER", label: "General & Contingency" },
];

const TERMS = [
  { value: "ALL", label: "All Terms" },
  { value: "T1", label: "Term 1" },
  { value: "T2", label: "Term 2" },
  { value: "T3", label: "Term 3" },
  { value: "ANNUAL", label: "Full Year" },
];

const BUDGET_TERM_OPTIONS = TERMS.filter((t) => t.value !== "ALL");

const PAYMENT_METHODS = ["M-Pesa", "Bank Transfer", "Cash"];

const CONTROL_CLASS =
  "rounded-xl border border-[#c77dff]/60 bg-white px-3 py-2 text-xs font-medium text-[#10002b] focus:border-[#7b2cbf] focus:outline-none focus:ring-2 focus:ring-[#c77dff]/40";

const formatKes = (value) => {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return "0.00";
  return num.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const escapeCsv = (val) => {
  const str = String(val ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const EMPTY_EXPENSE_FORM = {
  category: "MEALS",
  payee: "",
  description: "",
  amount: "",
  expense_date: new Date().toISOString().slice(0, 10),
  payment_method: "M-Pesa",
  reference_code: "",
};

const EMPTY_ALLOC_FORM = {
  category: "MEALS",
  title: "",
  allocated_amount: "",
};

const createEmptyBudgetForm = (year) => ({
  academic_year: String(year || new Date().getFullYear()),
  term: "T1",
  name: "",
  opening_balance: "0.00",
  notes: "",
});

export default function SchoolBudgetSection({
  token = "",
  feesCollectedFallback = 0,
  apiBase = `${API_ORIGIN}/api/admin/budget/`,
}) {
  const mountedRef = useRef(true);
  const abortRef = useRef(null);

  const currentYear = String(new Date().getFullYear());
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedTerm, setSelectedTerm] = useState("ALL");
  const [availableYears, setAvailableYears] = useState([Number(currentYear)]);

  const [budget, setBudget] = useState(null);
  const [allocations, setAllocations] = useState([]);
  const [categoryBreakdown, setCategoryBreakdown] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  // Expense modal
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState(EMPTY_EXPENSE_FORM);
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState("");

  // Budget line allocation modal
  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [allocForm, setAllocForm] = useState(EMPTY_ALLOC_FORM);
  const [savingAlloc, setSavingAlloc] = useState(false);
  const [allocError, setAllocError] = useState("");

  // Create/configure term budget modal
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetForm, setBudgetForm] = useState(() => createEmptyBudgetForm(currentYear));
  const [savingBudget, setSavingBudget] = useState(false);
  const [budgetModalError, setBudgetModalError] = useState("");

  const [openingBalanceInput, setOpeningBalanceInput] = useState("0.00");
  const [savingOpening, setSavingOpening] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const authConfig = useMemo(
    () => ({
      headers: {
        Authorization: token ? `Bearer ${token}` : "",
        "Content-Type": "application/json",
      },
    }),
    [token]
  );

  const fetchBudgetOverview = useCallback(async () => {
    if (!token) return;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (mountedRef.current) {
      setLoading(true);
      setError("");
    }

    try {
      const params = new URLSearchParams();
      if (selectedYear && selectedYear !== "ALL") params.set("year", selectedYear);
      if (selectedTerm && selectedTerm !== "ALL") params.set("term", selectedTerm);
      const qs = params.toString();
      const url = qs ? `${apiBase}?${qs}` : apiBase;

      const res = await axios.get(url, {
        ...authConfig,
        signal: controller.signal,
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      setBudget(res.data?.budget || null);
      setAllocations(Array.isArray(res.data?.allocations) ? res.data.allocations : []);
      setCategoryBreakdown(
        Array.isArray(res.data?.category_breakdown) ? res.data.category_breakdown : []
      );
      setExpenses(Array.isArray(res.data?.expenses) ? res.data.expenses : []);
      setSummary(res.data?.summary || null);

      if (Array.isArray(res.data?.available_years) && res.data.available_years.length > 0) {
        setAvailableYears(res.data.available_years);
      }
      if (res.data?.summary?.opening_balance != null) {
        setOpeningBalanceInput(String(res.data.summary.opening_balance));
      }
    } catch (err) {
      if (axios.isCancel(err) || err?.name === "CanceledError" || !mountedRef.current) {
        return;
      }
      if (err.response?.status !== 404) {
        setError(
          err.response?.data?.detail ||
            err.response?.data?.message ||
            "Could not load school budget & account summary."
        );
      }
    } finally {
      if (mountedRef.current && !controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [apiBase, authConfig, selectedTerm, selectedYear, token]);

  useEffect(() => {
    fetchBudgetOverview();
  }, [fetchBudgetOverview]);

  const computedSummary = useMemo(() => {
    const activeExpenses = expenses.filter((e) => e.status !== "VOIDED");
    const recordedSum = activeExpenses.reduce(
      (sum, e) => sum + Number(e.amount || 0),
      0
    );
    const allocatedSum = allocations.reduce(
      (sum, a) => sum + Number(a.allocated_amount || 0),
      0
    );

    if (summary) {
      const opening = Number(summary.opening_balance ?? 0);
      const fees = Number(summary.fees_collected ?? feesCollectedFallback ?? 0);
      const totalUsed = Number(summary.total_used ?? recordedSum);
      const netBalance = Number(
        summary.net_account_balance ?? opening + fees - totalUsed
      );
      const totalAllocated = Number(summary.total_allocated ?? allocatedSum);
      const remainingBudget = Number(
        summary.remaining_budget ?? totalAllocated - totalUsed
      );
      const utilizationPct =
        Number(summary.budget_utilization_pct) ||
        (totalAllocated > 0 ? Number(((totalUsed / totalAllocated) * 100).toFixed(1)) : 0);

      return {
        opening,
        fees,
        recordedExpenses: Number(summary.recorded_expenses ?? recordedSum),
        workerPayroll: Number(summary.worker_payroll_paid ?? 0),
        bomPayroll: Number(summary.bom_payroll_paid ?? 0),
        totalUsed,
        netBalance,
        totalAllocated,
        remainingBudget,
        utilizationPct,
      };
    }

    const opening = Number(openingBalanceInput || 0);
    const fees = Number(feesCollectedFallback || 0);
    const totalUsed = recordedSum;
    return {
      opening,
      fees,
      recordedExpenses: recordedSum,
      workerPayroll: 0,
      bomPayroll: 0,
      totalUsed,
      netBalance: opening + fees - totalUsed,
      totalAllocated: allocatedSum,
      remainingBudget: allocatedSum - totalUsed,
      utilizationPct:
        allocatedSum > 0 ? Number(((totalUsed / allocatedSum) * 100).toFixed(1)) : 0,
    };
  }, [summary, expenses, allocations, feesCollectedFallback, openingBalanceInput]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((item) => {
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        String(item.payee || "").toLowerCase().includes(q) ||
        String(item.description || "").toLowerCase().includes(q) ||
        String(item.reference_code || "").toLowerCase().includes(q) ||
        String(item.category_display || item.category || "").toLowerCase().includes(q)
      );
    });
  }, [expenses, categoryFilter, search]);

  const pager = usePagination(filteredExpenses, 8);

  function handleExportCsv() {
    const periodTag = `${selectedYear === "ALL" ? "AllYears" : selectedYear}_${
      selectedTerm === "ALL" ? "AllTerms" : selectedTerm
    }`;
    const lines = [
      ["SCHOOL BUDGET & ACCOUNT STATEMENT", periodTag],
      [],
      ["ACCOUNT SUMMARY", "AMOUNT (KES)"],
      ["Opening Balance", computedSummary.opening.toFixed(2)],
      ["School Fees Collected", computedSummary.fees.toFixed(2)],
      ["Recorded Expenses (Meals, Bills, Operations)", computedSummary.recordedExpenses.toFixed(2)],
      ["Worker Payroll Paid", computedSummary.workerPayroll.toFixed(2)],
      ["BoM Teacher Payroll Paid", computedSummary.bomPayroll.toFixed(2)],
      ["Total Used (All Outflows)", computedSummary.totalUsed.toFixed(2)],
      ["Net Account Balance", computedSummary.netBalance.toFixed(2)],
      ["Total Allocated Budget", computedSummary.totalAllocated.toFixed(2)],
      ["Remaining Budget vs. Spend", computedSummary.remainingBudget.toFixed(2)],
      ["Budget Utilization (%)", `${computedSummary.utilizationPct.toFixed(1)}%`],
      [],
      ["BUDGET LINES (BUDGET VS ACTUAL)", "Category", "Allocated (KES)", "Actual Spent (KES)", "Remaining (KES)", "Utilization %", "Status"],
      ...allocations.map((a) => [
        escapeCsv(a.title),
        escapeCsv(a.category_display || a.category),
        Number(a.allocated_amount || 0).toFixed(2),
        Number(a.spent_amount || 0).toFixed(2),
        Number(a.remaining_amount || 0).toFixed(2),
        `${Number(a.utilization_pct || 0).toFixed(1)}%`,
        escapeCsv(a.status_label || ""),
      ]),
      [],
      ["EXPENSE LEDGER", "Date", "Reference", "Category", "Payee", "Description", "Method", "Status", "Amount (KES)"],
      ...filteredExpenses.map((e) => [
        escapeCsv(e.expense_date),
        escapeCsv(e.reference_code || ""),
        escapeCsv(e.category_display || e.category),
        escapeCsv(e.payee),
        escapeCsv(e.description),
        escapeCsv(e.payment_method),
        escapeCsv(e.status || "RECORDED"),
        Number(e.amount || 0).toFixed(2),
      ]),
    ];

    const csvContent = lines.map((row) => row.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `school-budget-account-${periodTag}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setNotice(`Exported school budget & account report (${periodTag}).`);
  }

  async function handleCreateTermBudget(e) {
    e.preventDefault();
    setBudgetModalError("");
    setNotice("");

    const yearNum = Number(budgetForm.academic_year);
    if (!yearNum || yearNum < 2000 || yearNum > 2100) {
      setBudgetModalError("Enter a valid academic year (e.g. 2026).");
      return;
    }

    setSavingBudget(true);
    try {
      await axios.post(
        `${apiBase}config/`,
        {
          academic_year: yearNum,
          term: budgetForm.term,
          name: budgetForm.name.trim(),
          opening_balance: Number(budgetForm.opening_balance || 0),
          notes: budgetForm.notes.trim(),
          is_active: true,
        },
        authConfig
      );
      if (!mountedRef.current) return;
      setBudgetModalOpen(false);
      setSelectedYear(String(yearNum));
      setSelectedTerm(budgetForm.term);
      setNotice(`Created/updated ${yearNum} (${budgetForm.term}) school budget.`);
    } catch (err) {
      if (!mountedRef.current) return;
      setBudgetModalError(
        err.response?.data?.detail || "Could not create term budget."
      );
    } finally {
      if (mountedRef.current) setSavingBudget(false);
    }
  }

  async function handleSaveOpeningBalance(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSavingOpening(true);
    try {
      await axios.put(
        `${apiBase}config/`,
        {
          ...(budget?.id ? { id: budget.id } : {}),
          opening_balance: Number(openingBalanceInput || 0),
        },
        authConfig
      );
      if (!mountedRef.current) return;
      setNotice("Updated opening account balance.");
      await fetchBudgetOverview();
    } catch (err) {
      if (!mountedRef.current) return;
      setError(
        err.response?.data?.detail || "Could not update opening balance."
      );
    } finally {
      if (mountedRef.current) setSavingOpening(false);
    }
  }

  async function handleAddAllocation(e) {
    e.preventDefault();
    setAllocError("");
    setNotice("");

    if (!allocForm.title.trim()) {
      setAllocError("Enter a budget line title (e.g. Kitchen Food Supplies).");
      return;
    }
    if (Number(allocForm.allocated_amount) < 0) {
      setAllocError("Allocated amount cannot be negative.");
      return;
    }

    setSavingAlloc(true);
    try {
      await axios.post(
        `${apiBase}allocations/`,
        {
          ...(budget?.id ? { budget: budget.id } : {}),
          category: allocForm.category,
          title: allocForm.title.trim(),
          allocated_amount: Number(allocForm.allocated_amount || 0),
        },
        authConfig
      );
      if (!mountedRef.current) return;
      setAllocModalOpen(false);
      setAllocForm(EMPTY_ALLOC_FORM);
      setNotice("Added budget line.");
      await fetchBudgetOverview();
    } catch (err) {
      if (!mountedRef.current) return;
      setAllocError(
        err.response?.data?.detail || "Could not save budget allocation."
      );
    } finally {
      if (mountedRef.current) setSavingAlloc(false);
    }
  }

  async function handleUpdateAllocationAmount(allocId, nextAmount) {
    setError("");
    setNotice("");
    try {
      await axios.patch(
        `${apiBase}allocations/${allocId}/`,
        { allocated_amount: Number(nextAmount || 0) },
        authConfig
      );
      if (!mountedRef.current) return;
      setNotice("Updated budget allocation.");
      await fetchBudgetOverview();
    } catch (err) {
      if (!mountedRef.current) return;
      setError(
        err.response?.data?.detail || "Could not update allocation."
      );
    }
  }

  async function handleRecordExpense(e) {
    e.preventDefault();
    setExpenseError("");
    setNotice("");

    if (!expenseForm.payee.trim()) {
      setExpenseError("Payee / supplier / biller is required.");
      return;
    }
    if (!expenseForm.description.trim()) {
      setExpenseError("Expense description is required.");
      return;
    }
    if (!expenseForm.amount || Number(expenseForm.amount) <= 0) {
      setExpenseError("Enter an expense amount greater than zero.");
      return;
    }

    setSavingExpense(true);
    try {
      await axios.post(
        `${apiBase}expenses/`,
        {
          ...(budget?.id ? { budget: budget.id } : {}),
          category: expenseForm.category,
          payee: expenseForm.payee.trim(),
          description: expenseForm.description.trim(),
          amount: Number(expenseForm.amount),
          expense_date: expenseForm.expense_date,
          payment_method: expenseForm.payment_method,
          reference_code: expenseForm.reference_code.trim(),
        },
        authConfig
      );
      if (!mountedRef.current) return;
      setExpenseModalOpen(false);
      setExpenseForm(EMPTY_EXPENSE_FORM);
      setNotice("Recorded school expense and updated account summary.");
      await fetchBudgetOverview();
    } catch (err) {
      if (!mountedRef.current) return;
      setExpenseError(
        err.response?.data?.detail || "Failed to record school expense."
      );
    } finally {
      if (mountedRef.current) setSavingExpense(false);
    }
  }

  async function handleVoidExpense(expenseId) {
    if (!window.confirm("Void this expense entry? It will no longer count toward spending.")) {
      return;
    }
    setError("");
    setNotice("");
    try {
      await axios.post(`${apiBase}expenses/${expenseId}/void/`, {}, authConfig);
      if (!mountedRef.current) return;
      setNotice("Expense marked as voided.");
      await fetchBudgetOverview();
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err.response?.data?.detail || "Could not void expense.");
    }
  }

  return (
    <div className="space-y-6 text-[#10002b]">
      {/* Header & Term/Year Filter + Export Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-4 rounded-2xl border border-[#c77dff]/60 bg-[#faf5ff]">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#10002b]">
            School Budget, Expenses & Account Summary
          </h2>
          <p className="text-xs text-[#10002b]/75 mt-0.5">
            {budget ? `${budget.name} (${budget.period_label}) · ` : ""}
            Reconcile meals, bills & payroll against fees collected and opening balance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="Filter budget by year"
            className={CONTROL_CLASS}
          >
            <option value="ALL">All Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>

          <select
            value={selectedTerm}
            onChange={(e) => setSelectedTerm(e.target.value)}
            aria-label="Filter budget by term"
            className={CONTROL_CLASS}
          >
            {TERMS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setBudgetForm(
                createEmptyBudgetForm(
                  selectedYear !== "ALL" ? selectedYear : currentYear
                )
              );
              setBudgetModalError("");
              setBudgetModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-[#c77dff] bg-white text-xs font-bold text-[#5a189a] hover:bg-[#f3e8ff] cursor-pointer"
          >
            + Term Budget
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl border border-[#c77dff] bg-white text-xs font-bold text-[#10002b] hover:bg-[#f3e8ff] cursor-pointer"
          >
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl border border-[#c77dff] bg-white text-xs font-bold text-[#5a189a] hover:bg-[#f3e8ff] cursor-pointer"
          >
            Print Statement
          </button>

          <button
            type="button"
            onClick={() => {
              setAllocForm(EMPTY_ALLOC_FORM);
              setAllocError("");
              setAllocModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-[#c77dff]/60 bg-white text-xs font-bold text-[#10002b] hover:bg-[#f3e8ff] cursor-pointer"
          >
            + Budget Line
          </button>

          <button
            type="button"
            onClick={() => {
              setExpenseForm(EMPTY_EXPENSE_FORM);
              setExpenseError("");
              setExpenseModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-[#10002b] text-white text-xs font-bold hover:bg-[#c77dff] hover:text-[#10002b] transition-all cursor-pointer"
          >
            + Record Expense
          </button>
        </div>
      </div>

      {/* Final Account Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-white">
          <p className="text-[11px] font-bold uppercase text-[#5a189a]">
            School Fees Collected
          </p>
          <p className="text-xl font-extrabold text-emerald-700 mt-1">
            KES {formatKes(computedSummary.fees)}
          </p>
          <p className="text-[11px] text-[#10002b]/65 mt-1">
            Opening Balance: KES {formatKes(computedSummary.opening)}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-white">
          <p className="text-[11px] font-bold uppercase text-red-700">
            Total Used (Expenses & Payroll)
          </p>
          <p className="text-xl font-extrabold text-red-700 mt-1">
            KES {formatKes(computedSummary.totalUsed)}
          </p>
          <p className="text-[11px] text-[#10002b]/65 mt-1">
            Bills/Meals/Other: KES {formatKes(computedSummary.recordedExpenses)} ·
            Payroll: KES {formatKes(computedSummary.workerPayroll + computedSummary.bomPayroll)}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-white">
          <p className="text-[11px] font-bold uppercase text-[#5a189a]">
            Net Account Balance
          </p>
          <p
            className={`text-xl font-extrabold mt-1 ${
              computedSummary.netBalance >= 0 ? "text-[#10002b]" : "text-red-700"
            }`}
          >
            KES {formatKes(computedSummary.netBalance)}
          </p>
          <p className="text-[11px] text-[#10002b]/65 mt-1">
            Opening + Fees Collected − Total Used
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-white">
          <p className="text-[11px] font-bold uppercase text-[#5a189a]">
            Budget Utilization ({computedSummary.utilizationPct.toFixed(1)}%)
          </p>
          <p className="text-xl font-extrabold text-[#5a189a] mt-1">
            KES {formatKes(computedSummary.totalAllocated)}
          </p>
          <p className="text-[11px] text-[#10002b]/65 mt-1">
            Remaining vs. Spend: KES {formatKes(computedSummary.remainingBudget)}
          </p>
        </div>
      </div>

      {/* Opening Balance Bar */}
      <form
        onSubmit={handleSaveOpeningBalance}
        className="flex flex-wrap items-end justify-between gap-3 p-4 rounded-xl border border-[#c77dff]/60 bg-white"
      >
        <div>
          <label
            htmlFor="opening-balance-input"
            className="block text-xs font-bold text-[#10002b]"
          >
            Opening Account Balance (KES)
          </label>
          <p className="text-[11px] text-[#10002b]/70">
            Carry-over cash/bank balance for the selected budget period
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            id="opening-balance-input"
            type="number"
            step="0.01"
            value={openingBalanceInput}
            onChange={(e) => setOpeningBalanceInput(e.target.value)}
            className={`${CONTROL_CLASS} w-40`}
          />
          <button
            type="submit"
            disabled={savingOpening}
            className="px-3.5 py-2 rounded-xl bg-[#7b2cbf] text-white text-xs font-bold hover:bg-[#5a189a] disabled:opacity-60 cursor-pointer"
          >
            {savingOpening ? "Saving..." : "Save Opening"}
          </button>
        </div>
      </form>

      {error && (
        <div className="p-3 rounded-xl border border-red-300 bg-red-50 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}
      {notice && !error && (
        <div className="p-3 rounded-xl border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800">
          {notice}
        </div>
      )}

      {/* Category Analysis Summary */}
      {categoryBreakdown.length > 0 && (
        <section className="p-4 rounded-2xl border border-[#c77dff]/60 bg-white space-y-3">
          <h3 className="text-sm font-extrabold text-[#10002b]">
            Category Analysis (Meals, Bills, Payroll & Operations)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {categoryBreakdown.map((cat) => {
              const allocAmt = Number(cat.allocated || 0);
              const spentAmt = Number(cat.spent || 0);
              const remAmt = Number(cat.remaining || 0);
              const pct = Number(cat.utilization_pct || 0);
              const barWidth = Math.min(100, Math.max(0, pct));

              return (
                <div
                  key={cat.category}
                  className="p-3.5 rounded-xl border border-[#c77dff]/40 bg-[#faf5ff]/60 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#10002b]">
                      {cat.category_label}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        cat.status_label === "Over Budget"
                          ? "bg-red-100 text-red-800"
                          : cat.status_label === "Near Limit"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {cat.status_label}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white overflow-hidden border border-[#c77dff]/30">
                    <div
                      className={`h-full ${
                        pct > 100
                          ? "bg-red-600"
                          : pct >= 80
                          ? "bg-amber-500"
                          : "bg-[#7b2cbf]"
                      }`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span>Spent: KES {formatKes(spentAmt)}</span>
                    <span>Budget: KES {formatKes(allocAmt)}</span>
                  </div>
                  <p
                    className={`text-[11px] font-bold ${
                      remAmt < 0 ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    Variance / Remaining: KES {formatKes(remAmt)} ({pct.toFixed(1)}%)
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Budget Allocations Table */}
      <section className="p-4 rounded-2xl border border-[#c77dff]/60 bg-white space-y-3">
        <h3 className="text-sm font-extrabold text-[#10002b]">
          Budget vs. Actual Spending by Line Item
        </h3>

        {allocations.length === 0 ? (
          <p className="text-xs text-[#10002b]/70">
            No budget lines configured yet. Click &ldquo;+ Budget Line&rdquo; to add one.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#c77dff]/40">
            <table className="w-full text-left text-xs min-w-[740px]">
              <thead className="bg-[#10002b] text-white uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3">Budget Line</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Allocated (KES)</th>
                  <th className="p-3">Actual Spent</th>
                  <th className="p-3">Remaining</th>
                  <th className="p-3">Used %</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#c77dff]/30">
                {allocations.map((alloc) => {
                  const remaining = Number(alloc.remaining_amount ?? 0);
                  return (
                    <tr key={alloc.id} className="hover:bg-[#faf5ff]/70">
                      <td className="p-3 font-bold">{alloc.title}</td>
                      <td className="p-3">{alloc.category_display || alloc.category}</td>
                      <td className="p-3">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          defaultValue={Number(alloc.allocated_amount || 0)}
                          onBlur={(e) => {
                            const val = e.target.value;
                            if (Number(val) !== Number(alloc.allocated_amount || 0)) {
                              handleUpdateAllocationAmount(alloc.id, val);
                            }
                          }}
                          aria-label={`Allocated amount for ${alloc.title}`}
                          className={`${CONTROL_CLASS} w-32 font-mono`}
                        />
                      </td>
                      <td className="p-3 font-bold text-red-700 whitespace-nowrap">
                        KES {formatKes(alloc.spent_amount)}
                      </td>
                      <td
                        className={`p-3 font-bold whitespace-nowrap ${
                          remaining < 0 ? "text-red-700" : "text-emerald-700"
                        }`}
                      >
                        KES {formatKes(remaining)}
                      </td>
                      <td className="p-3 font-mono font-bold">
                        {Number(alloc.utilization_pct || 0).toFixed(1)}%
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            alloc.status_label === "Over Budget"
                              ? "bg-red-100 text-red-800"
                              : alloc.status_label === "Near Limit"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {alloc.status_label || "On Track"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recorded Expenses Ledger */}
      <section className="p-4 rounded-2xl border border-[#c77dff]/60 bg-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-extrabold text-[#10002b]">
            Recorded School Expenses (Meals, Bills & Operations)
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                pager.setPage(1);
              }}
              aria-label="Filter expenses by category"
              className={CONTROL_CLASS}
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                pager.setPage(1);
              }}
              placeholder="Search payee, bill, or reference..."
              aria-label="Search expenses"
              className={`${CONTROL_CLASS} w-56`}
            />
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-[#10002b]/75">Loading expenses...</p>
        ) : filteredExpenses.length === 0 ? (
          <p className="text-xs text-[#10002b]/75">
            No school expenses recorded yet.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-[#c77dff]/40">
              <table className="w-full text-left text-xs min-w-[760px]">
                <thead className="bg-[#10002b] text-white uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Reference</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Payee / Biller</th>
                    <th className="p-3">Description</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#c77dff]/30">
                  {pager.pageItems.map((exp) => {
                    const isVoided = exp.status === "VOIDED";
                    return (
                      <tr
                        key={exp.id}
                        className={isVoided ? "opacity-55 bg-gray-50" : "hover:bg-[#faf5ff]/70"}
                      >
                        <td className="p-3 font-mono whitespace-nowrap">
                          {exp.expense_date}
                        </td>
                        <td className="p-3 font-mono font-bold whitespace-nowrap">
                          {exp.reference_code || "-"}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          {exp.category_display || exp.category}
                        </td>
                        <td className="p-3 font-bold">{exp.payee}</td>
                        <td className="p-3">{exp.description}</td>
                        <td className="p-3 whitespace-nowrap">
                          {exp.payment_method}
                        </td>
                        <td className="p-3 font-extrabold text-red-700 whitespace-nowrap">
                          KES {formatKes(exp.amount)}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isVoided
                                ? "bg-gray-200 text-gray-700"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {exp.status || "RECORDED"}
                          </span>
                        </td>
                        <td className="p-3 text-right whitespace-nowrap">
                          {!isVoided && (
                            <button
                              type="button"
                              onClick={() => handleVoidExpense(exp.id)}
                              className="px-2.5 py-1 rounded-lg border border-red-300 bg-red-50 text-red-700 text-[11px] font-bold hover:bg-red-100 cursor-pointer"
                            >
                              Void
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination pager={pager} unit="Expenses" />
          </div>
        )}
      </section>

      {/* Create / Configure Term Budget Modal */}
      {budgetModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#10002b]/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Create term budget"
        >
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#c77dff] bg-white p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#c77dff]/30 pb-2.5">
              <h4 className="text-base font-extrabold text-[#10002b]">
                Create / Set Term Budget
              </h4>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                className="text-xs font-bold text-[#5a189a] hover:underline cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleCreateTermBudget} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold mb-1">Academic Year *</label>
                  <input
                    type="number"
                    min="2020"
                    max="2100"
                    value={budgetForm.academic_year}
                    onChange={(e) =>
                      setBudgetForm((p) => ({ ...p, academic_year: e.target.value }))
                    }
                    className={`${CONTROL_CLASS} w-full`}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Term *</label>
                  <select
                    value={budgetForm.term}
                    onChange={(e) =>
                      setBudgetForm((p) => ({ ...p, term: e.target.value }))
                    }
                    className={`${CONTROL_CLASS} w-full`}
                  >
                    {BUDGET_TERM_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Budget Title (optional)
                </label>
                <input
                  type="text"
                  value={budgetForm.name}
                  onChange={(e) =>
                    setBudgetForm((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Auto-named e.g. Term 1 2026 Budget"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Opening Account Balance (KES)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={budgetForm.opening_balance}
                  onChange={(e) =>
                    setBudgetForm((p) => ({
                      ...p,
                      opening_balance: e.target.value,
                    }))
                  }
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  value={budgetForm.notes}
                  onChange={(e) =>
                    setBudgetForm((p) => ({ ...p, notes: e.target.value }))
                  }
                  placeholder="e.g. Approved by BoM finance committee"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              {budgetModalError && (
                <p className="text-xs font-semibold text-red-700">
                  {budgetModalError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1.5">
                <button
                  type="button"
                  onClick={() => setBudgetModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff] text-xs font-bold text-[#10002b] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingBudget}
                  className="px-4 py-2 rounded-xl bg-[#7b2cbf] text-white text-xs font-bold hover:bg-[#5a189a] disabled:opacity-60 cursor-pointer"
                >
                  {savingBudget ? "Saving..." : "Save Term Budget"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Expense Modal */}
      {expenseModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#10002b]/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Record school expense"
        >
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#c77dff] bg-white p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#c77dff]/30 pb-2.5">
              <h4 className="text-base font-extrabold text-[#10002b]">
                Record School Expense
              </h4>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="text-xs font-bold text-[#5a189a] hover:underline cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleRecordExpense} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold mb-1">Category *</label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) =>
                      setExpenseForm((p) => ({ ...p, category: e.target.value }))
                    }
                    className={`${CONTROL_CLASS} w-full`}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Date *</label>
                  <input
                    type="date"
                    value={expenseForm.expense_date}
                    onChange={(e) =>
                      setExpenseForm((p) => ({
                        ...p,
                        expense_date: e.target.value,
                      }))
                    }
                    className={`${CONTROL_CLASS} w-full`}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Payee / Supplier / Biller *
                </label>
                <input
                  type="text"
                  value={expenseForm.payee}
                  onChange={(e) =>
                    setExpenseForm((p) => ({ ...p, payee: e.target.value }))
                  }
                  placeholder="e.g. Kenya Power, County Water, Maize Millers"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Description *</label>
                <input
                  type="text"
                  value={expenseForm.description}
                  onChange={(e) =>
                    setExpenseForm((p) => ({
                      ...p,
                      description: e.target.value,
                    }))
                  }
                  placeholder="e.g. Term lunch beans & maize, KPLC token"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Amount (KES) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={expenseForm.amount}
                    onChange={(e) =>
                      setExpenseForm((p) => ({ ...p, amount: e.target.value }))
                    }
                    placeholder="e.g. 12000"
                    className={`${CONTROL_CLASS} w-full`}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Payment Method
                  </label>
                  <select
                    value={expenseForm.payment_method}
                    onChange={(e) =>
                      setExpenseForm((p) => ({
                        ...p,
                        payment_method: e.target.value,
                      }))
                    }
                    className={`${CONTROL_CLASS} w-full`}
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Receipt / Reference (optional)
                </label>
                <input
                  type="text"
                  value={expenseForm.reference_code}
                  onChange={(e) =>
                    setExpenseForm((p) => ({
                      ...p,
                      reference_code: e.target.value,
                    }))
                  }
                  placeholder="Auto-generated if left blank"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              {expenseError && (
                <p className="text-xs font-semibold text-red-700">
                  {expenseError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1.5">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff] text-xs font-bold text-[#10002b] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingExpense}
                  className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingExpense ? "Saving..." : "Save Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Budget Line Modal */}
      {allocModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#10002b]/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Add budget allocation"
        >
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#c77dff] bg-white p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#c77dff]/30 pb-2.5">
              <h4 className="text-base font-extrabold text-[#10002b]">
                Add Budget Line
              </h4>
              <button
                type="button"
                onClick={() => setAllocModalOpen(false)}
                className="text-xs font-bold text-[#5a189a] hover:underline cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleAddAllocation} className="space-y-2.5">
              <div>
                <label className="block text-xs font-bold mb-1">Category *</label>
                <select
                  value={allocForm.category}
                  onChange={(e) =>
                    setAllocForm((p) => ({ ...p, category: e.target.value }))
                  }
                  className={`${CONTROL_CLASS} w-full`}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Budget Line Title *
                </label>
                <input
                  type="text"
                  value={allocForm.title}
                  onChange={(e) =>
                    setAllocForm((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="e.g. Student Meals & Firewood"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Allocated Amount (KES) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={allocForm.allocated_amount}
                  onChange={(e) =>
                    setAllocForm((p) => ({
                      ...p,
                      allocated_amount: e.target.value,
                    }))
                  }
                  placeholder="e.g. 150000"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              {allocError && (
                <p className="text-xs font-semibold text-red-700">{allocError}</p>
              )}

              <div className="flex justify-end gap-2 pt-1.5">
                <button
                  type="button"
                  onClick={() => setAllocModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff] text-xs font-bold text-[#10002b] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAlloc}
                  className="px-4 py-2 rounded-xl bg-[#7b2cbf] text-white text-xs font-bold hover:bg-[#5a189a] disabled:opacity-60 cursor-pointer"
                >
                  {savingAlloc ? "Saving..." : "Add Budget Line"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}