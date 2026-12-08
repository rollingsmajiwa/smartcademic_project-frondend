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

const CATEGORY_LABEL_MAP = Object.fromEntries(
  CATEGORIES.map((c) => [c.value, c.label])
);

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

const formatQty = (value, unit = "") => {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return unit ? `0 ${unit}` : "0";
  const clean = Number.isInteger(num) ? String(num) : num.toFixed(2);
  return unit ? `${clean} ${unit}` : clean;
};

const escapeCsv = (val) => {
  const str = String(val ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const formatApiError = (err, fallback) => {
  const data = err?.response?.data;
  if (typeof data?.detail === "string" && data.detail.trim()) {
    return data.detail;
  }
  if (typeof data?.message === "string" && data.message.trim()) {
    return data.message;
  }
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const parts = Object.entries(data).map(([field, val]) => {
      const text = Array.isArray(val)
        ? val
            .map((item) =>
              typeof item === "object" ? JSON.stringify(item) : String(item)
            )
            .join(", ")
        : typeof val === "object" && val !== null
        ? JSON.stringify(val)
        : String(val);
      return `${field}: ${text}`;
    });
    if (parts.length > 0) return parts.join(" | ");
  }
  return err?.message || fallback;
};

const EMPTY_EXPENSE_FORM = {
  category: "MEALS",
  allocation_id: "",
  auto_resource_title: "",
  resource_name: "",
  payee: "",
  description: "",
  quantity: "1",
  unit_label: "bags",
  unit_price: "",
  amount: "",
  expense_date: new Date().toISOString().slice(0, 10),
  payment_method: "M-Pesa",
  reference_code: "",
};

const EMPTY_ALLOC_FORM = {
  category: "MEALS",
  title: "",
  unit_label: "bags",
  budgeted_quantity: "",
  unit_price: "",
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

  // Modals
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState(EMPTY_EXPENSE_FORM);
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState("");

  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [allocForm, setAllocForm] = useState(EMPTY_ALLOC_FORM);
  const [savingAlloc, setSavingAlloc] = useState(false);
  const [allocError, setAllocError] = useState("");

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetForm, setBudgetForm] = useState(() =>
    createEmptyBudgetForm(currentYear)
  );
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
      setAllocations(
        Array.isArray(res.data?.allocations) ? res.data.allocations : []
      );
      setCategoryBreakdown(
        Array.isArray(res.data?.category_breakdown)
          ? res.data.category_breakdown
          : []
      );
      setExpenses(Array.isArray(res.data?.expenses) ? res.data.expenses : []);
      setSummary(res.data?.summary || null);

      if (
        Array.isArray(res.data?.available_years) &&
        res.data.available_years.length > 0
      ) {
        setAvailableYears(res.data.available_years);
      }
      if (res.data?.summary?.opening_balance != null) {
        setOpeningBalanceInput(String(res.data.summary.opening_balance));
      }
    } catch (err) {
      if (
        axios.isCancel(err) ||
        err?.name === "CanceledError" ||
        !mountedRef.current
      ) {
        return;
      }
      if (err.response?.status !== 404) {
        setError(
          formatApiError(err, "Could not load school budget & account summary.")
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

  const groupedAllocations = useMemo(() => {
    const groups = new Map();
    for (const alloc of allocations) {
      const catKey = alloc.category || "OTHER";
      if (!groups.has(catKey)) {
        groups.set(catKey, {
          category: catKey,
          label:
            CATEGORY_LABEL_MAP[catKey] || alloc.category_display || catKey,
          items: [],
        });
      }
      groups.get(catKey).items.push(alloc);
    }
    return Array.from(groups.values());
  }, [allocations]);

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
        (totalAllocated > 0
          ? Number(((totalUsed / totalAllocated) * 100).toFixed(1))
          : 0);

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
    return {
      opening,
      fees,
      recordedExpenses: recordedSum,
      workerPayroll: 0,
      bomPayroll: 0,
      totalUsed: recordedSum,
      netBalance: opening + fees - recordedSum,
      totalAllocated: allocatedSum,
      remainingBudget: allocatedSum - recordedSum,
      utilizationPct:
        allocatedSum > 0
          ? Number(((recordedSum / allocatedSum) * 100).toFixed(1))
          : 0,
    };
  }, [summary, expenses, allocations, feesCollectedFallback, openingBalanceInput]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((item) => {
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        String(item.resource_name || "").toLowerCase().includes(q) ||
        String(item.payee || "").toLowerCase().includes(q) ||
        String(item.description || "").toLowerCase().includes(q) ||
        String(item.reference_code || "").toLowerCase().includes(q)
      );
    });
  }, [expenses, categoryFilter, search]);

  const resourcePager = usePagination(allocations, 6);
  const pager = usePagination(filteredExpenses, 8);

  const computedAllocTotal = useMemo(() => {
    const q = Number(allocForm.budgeted_quantity || 0);
    const p = Number(allocForm.unit_price || 0);
    if (q > 0 && p > 0) return (q * p).toFixed(2);
    return allocForm.allocated_amount;
  }, [
    allocForm.budgeted_quantity,
    allocForm.unit_price,
    allocForm.allocated_amount,
  ]);

  const computedExpenseTotal = useMemo(() => {
    const q = Number(expenseForm.quantity || 0);
    const p = Number(expenseForm.unit_price || 0);
    if (q > 0 && p > 0) return (q * p).toFixed(2);
    return expenseForm.amount;
  }, [expenseForm.quantity, expenseForm.unit_price, expenseForm.amount]);

  function handleAllocationSelectChange(chosenId) {
    const found = allocations.find((a) => String(a.id) === String(chosenId));
    setExpenseForm((prev) => {
      const currentName = prev.resource_name.trim();
      const wasAutoFilled =
        !currentName ||
        (prev.auto_resource_title &&
          currentName.toLowerCase() === prev.auto_resource_title.toLowerCase());

      if (!found) {
        return {
          ...prev,
          allocation_id: "",
          auto_resource_title: "",
          resource_name: wasAutoFilled ? "" : prev.resource_name,
        };
      }

      return {
        ...prev,
        allocation_id: String(found.id),
        category: found.category || prev.category,
        unit_label: found.unit_label || prev.unit_label,
        auto_resource_title: found.title || "",
        resource_name: wasAutoFilled ? found.title || "" : prev.resource_name,
      };
    });
  }

  function resolveAllocationId(form) {
    if (form.allocation_id) return Number(form.allocation_id);
    const targetName = String(form.resource_name || form.description || "")
      .trim()
      .toLowerCase();
    const sameCat = allocations.filter((a) => a.category === form.category);
    if (!sameCat.length) return null;

    if (targetName) {
      const exact = sameCat.find(
        (a) => String(a.title || "").trim().toLowerCase() === targetName
      );
      if (exact) return exact.id;

      const partial = sameCat.find((a) => {
        const t = String(a.title || "").trim().toLowerCase();
        return t && (t.includes(targetName) || targetName.includes(t));
      });
      if (partial) return partial.id;
    }

    if (sameCat.length === 1) return sameCat[0].id;
    return null;
  }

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
      [
        "Recorded Expenses (Meals, Bills, Operations)",
        computedSummary.recordedExpenses.toFixed(2),
      ],
      ["Worker Payroll Paid", computedSummary.workerPayroll.toFixed(2)],
      ["BoM Teacher Payroll Paid", computedSummary.bomPayroll.toFixed(2)],
      ["Total Used (All Outflows)", computedSummary.totalUsed.toFixed(2)],
      ["Net Account Balance", computedSummary.netBalance.toFixed(2)],
      ["Total Allocated Budget", computedSummary.totalAllocated.toFixed(2)],
      ["Remaining Budget vs. Spend", computedSummary.remainingBudget.toFixed(2)],
      [],
      [
        "BUDGETED RESOURCES",
        "Category",
        "Resource / Line",
        "Budgeted Qty",
        "Unit",
        "Unit Price (KES)",
        "Allocated (KES)",
        "Used Qty",
        "Used Amount (KES)",
        "Remaining (KES)",
      ],
      ...allocations.map((a) => [
        escapeCsv(a.category_display || a.category),
        escapeCsv(a.title),
        Number(a.budgeted_quantity || 0).toFixed(2),
        escapeCsv(a.unit_label || "units"),
        Number(a.unit_price || 0).toFixed(2),
        Number(a.allocated_amount || 0).toFixed(2),
        Number(a.spent_quantity || 0).toFixed(2),
        Number(a.spent_amount || 0).toFixed(2),
        Number(a.remaining_amount || 0).toFixed(2),
      ]),
      [],
      [
        "ITEMIZED EXPENSE LEDGER",
        "Date",
        "Category",
        "Resource / Bill",
        "Payee",
        "Quantity",
        "Unit",
        "Unit Price (KES)",
        "Total Used (KES)",
        "Reference",
        "Status",
      ],
      ...filteredExpenses.map((e) => [
        escapeCsv(e.expense_date),
        escapeCsv(e.category_display || e.category),
        escapeCsv(e.resource_name || e.description || ""),
        escapeCsv(e.payee),
        Number(e.quantity || 0).toFixed(2),
        escapeCsv(e.unit_label || "units"),
        Number(e.unit_price || 0).toFixed(2),
        Number(e.amount || 0).toFixed(2),
        escapeCsv(e.reference_code || ""),
        escapeCsv(e.status || "RECORDED"),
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
    setNotice(`Exported itemized budget & account report (${periodTag}).`);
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
      setNotice(`Saved ${yearNum} (${budgetForm.term}) budget.`);
    } catch (err) {
      if (!mountedRef.current) return;
      setBudgetModalError(
        formatApiError(err, "Could not create term budget.")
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
      setError(formatApiError(err, "Could not update opening balance."));
    } finally {
      if (mountedRef.current) setSavingOpening(false);
    }
  }

  async function handleAddAllocation(e) {
    e.preventDefault();
    setAllocError("");
    setNotice("");

    if (!allocForm.title.trim()) {
      setAllocError(
        "Enter the specific resource or bill name (e.g. Maize Bags, KPLC)."
      );
      return;
    }

    const finalAmount = Number(computedAllocTotal || 0);
    if (finalAmount < 0) {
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
          unit_label: (allocForm.unit_label || "units").trim(),
          budgeted_quantity: Number(allocForm.budgeted_quantity || 0),
          unit_price: Number(allocForm.unit_price || 0),
          allocated_amount: finalAmount,
        },
        authConfig
      );
      if (!mountedRef.current) return;
      setAllocModalOpen(false);
      setAllocForm(EMPTY_ALLOC_FORM);
      resourcePager.setPage(1);
      setNotice("Added budgeted resource line.");
      await fetchBudgetOverview();
    } catch (err) {
      if (!mountedRef.current) return;
      setAllocError(
        formatApiError(err, "Could not save budget allocation.")
      );
    } finally {
      if (mountedRef.current) setSavingAlloc(false);
    }
  }

  async function handleRecordExpense(e) {
    e.preventDefault();
    setExpenseError("");
    setNotice("");

    const resource = (
      expenseForm.resource_name || expenseForm.description
    ).trim();
    if (!resource) {
      setExpenseError(
        "Specify the resource or bill used (e.g. Maize Flour, Cooking Oil, KPLC Bill)."
      );
      return;
    }
    if (!expenseForm.payee.trim()) {
      setExpenseError("Specify the supplier or biller.");
      return;
    }
    const qty = Number(expenseForm.quantity || 0);
    if (Number.isNaN(qty) || qty <= 0) {
      setExpenseError("Enter a quantity greater than zero.");
      return;
    }
    const totalAmt = Number(computedExpenseTotal || 0);
    if (Number.isNaN(totalAmt) || totalAmt <= 0) {
      setExpenseError(
        "Enter unit price or total amount greater than zero."
      );
      return;
    }

    const unitPriceVal =
      expenseForm.unit_price !== "" && !Number.isNaN(Number(expenseForm.unit_price))
        ? Number(Number(expenseForm.unit_price).toFixed(2))
        : Number((totalAmt / qty).toFixed(2));

    const matchedAllocationId = resolveAllocationId(expenseForm);

    setSavingExpense(true);
    try {
      await axios.post(
        `${apiBase}expenses/`,
        {
          ...(budget?.id ? { budget: budget.id } : {}),
          allocation: matchedAllocationId,
          category: expenseForm.category,
          resource_name: resource,
          payee: expenseForm.payee.trim(),
          description: (expenseForm.description || resource).trim(),
          quantity: qty,
          unit_label: (expenseForm.unit_label || "units").trim(),
          unit_price: unitPriceVal,
          amount: Number(totalAmt.toFixed(2)),
          expense_date: expenseForm.expense_date,
          payment_method: expenseForm.payment_method,
          reference_code: expenseForm.reference_code.trim(),
        },
        authConfig
      );
      if (!mountedRef.current) return;
      setExpenseModalOpen(false);
      setExpenseForm(EMPTY_EXPENSE_FORM);
      pager.setPage(1);
      setNotice(
        "Recorded itemized expense and updated budgeted resource usage."
      );
      await fetchBudgetOverview();
    } catch (err) {
      if (!mountedRef.current) return;
      setExpenseError(formatApiError(err, "Failed to record expense."));
    } finally {
      if (mountedRef.current) setSavingExpense(false);
    }
  }

  async function handleVoidExpense(expenseId) {
    if (
      !window.confirm(
        "Void this expense entry? It will no longer count toward spending."
      )
    ) {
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
      setError(formatApiError(err, "Could not void expense."));
    }
  }

  return (
    <div className="space-y-8 text-[#10002b]">
      {/* 1. Top Bar: Period Filter & Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-5 rounded-2xl border border-[#c77dff]/60 bg-[#faf5ff]">
        <div>
          <h2 className="text-lg font-extrabold text-[#10002b]">
            School Budget, Itemized Usage & Account Balance
          </h2>
          <p className="text-xs text-[#10002b]/75 mt-1">
            {budget ? `${budget.name} (${budget.period_label}) · ` : ""}
            Clear record of budgeted resources, exact quantities & prices used, fees collected, and account balance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(e.target.value);
              resourcePager.setPage(1);
              pager.setPage(1);
            }}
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
            onChange={(e) => {
              setSelectedTerm(e.target.value);
              resourcePager.setPage(1);
              pager.setPage(1);
            }}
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
            Print
          </button>

          <button
            type="button"
            onClick={() => {
              setAllocForm(EMPTY_ALLOC_FORM);
              setAllocError("");
              setAllocModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-[#c77dff] bg-white text-xs font-bold text-[#10002b] hover:bg-[#f3e8ff] cursor-pointer"
          >
            + Budget Resource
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
            + Record Item Used
          </button>
        </div>
      </div>

      {/* 2. Final Account Balance Summary (4 Clean Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-white space-y-1">
          <p className="text-[11px] font-bold uppercase text-[#5a189a]">
            School Fees Collected
          </p>
          <p className="text-xl font-extrabold text-emerald-700">
            KES {formatKes(computedSummary.fees)}
          </p>
          <p className="text-[11px] text-[#10002b]/65">
            Opening Balance: KES {formatKes(computedSummary.opening)}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-white space-y-1">
          <p className="text-[11px] font-bold uppercase text-red-700">
            Total Used (Items & Payroll)
          </p>
          <p className="text-xl font-extrabold text-red-700">
            KES {formatKes(computedSummary.totalUsed)}
          </p>
          <p className="text-[11px] text-[#10002b]/65">
            Items/Bills: KES {formatKes(computedSummary.recordedExpenses)} ·
            Payroll: KES{" "}
            {formatKes(computedSummary.workerPayroll + computedSummary.bomPayroll)}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-white space-y-1">
          <p className="text-[11px] font-bold uppercase text-[#5a189a]">
            Net Account Balance
          </p>
          <p
            className={`text-xl font-extrabold ${
              computedSummary.netBalance >= 0
                ? "text-[#10002b]"
                : "text-red-700"
            }`}
          >
            KES {formatKes(computedSummary.netBalance)}
          </p>
          <p className="text-[11px] text-[#10002b]/65">
            Opening + Fees Collected − Total Used
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-white space-y-1">
          <p className="text-[11px] font-bold uppercase text-[#5a189a]">
            Total Budget ({computedSummary.utilizationPct.toFixed(1)}% Used)
          </p>
          <p className="text-xl font-extrabold text-[#5a189a]">
            KES {formatKes(computedSummary.totalAllocated)}
          </p>
          <p className="text-[11px] text-[#10002b]/65">
            Remaining Budget: KES {formatKes(computedSummary.remainingBudget)}
          </p>
        </div>
      </div>

      {/* Opening Balance Setter */}
      <form
        onSubmit={handleSaveOpeningBalance}
        className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-[#c77dff]/60 bg-white"
      >
        <div>
          <label
            htmlFor="opening-balance-input"
            className="block text-xs font-bold text-[#10002b]"
          >
            Opening Account Balance (KES)
          </label>
          <span className="text-[11px] text-[#10002b]/70">
            Carry-over balance for the selected budget period
          </span>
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

      {/* 3. General Category Overview */}
      {categoryBreakdown.length > 0 && (
        <section className="p-5 rounded-2xl border border-[#c77dff]/60 bg-white space-y-4">
          <h3 className="text-sm font-extrabold text-[#10002b]">
            General Category Summary
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {categoryBreakdown.map((cat) => {
              const allocAmt = Number(cat.allocated || 0);
              const spentAmt = Number(cat.spent || 0);
              const remAmt = Number(cat.remaining || 0);
              const pct = Number(cat.utilization_pct || 0);

              return (
                <div
                  key={cat.category}
                  className="p-4 rounded-xl border border-[#c77dff]/40 bg-[#faf5ff]/60 space-y-2.5"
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
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span>Used: KES {formatKes(spentAmt)}</span>
                    <span>Budget: KES {formatKes(allocAmt)}</span>
                  </div>
                  <p
                    className={`text-[11px] font-bold ${
                      remAmt < 0 ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    Balance / Variance: KES {formatKes(remAmt)} ({pct.toFixed(1)}
                    %)
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Budgeted Resources (Specific Items, Quantities & Unit Prices Under General Heads) */}
      <section className="p-5 rounded-2xl border border-[#c77dff]/60 bg-white space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#10002b]">
              Budgeted Resources & Quantities by Category
            </h3>
            <p className="text-[11px] text-[#10002b]/70">
              Planned items (cereals, flour, oil, bills) and how much has been used against each.
            </p>
          </div>
        </div>

        {allocations.length === 0 ? (
          <p className="text-xs text-[#10002b]/70">
            No budgeted resources added yet. Click &ldquo;+ Budget Resource&rdquo; to add items.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-[#c77dff]/40">
              <table className="w-full text-left text-xs min-w-[820px]">
                <thead className="bg-[#10002b] text-white uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3">Category</th>
                    <th className="p-3">Resource / Bill</th>
                    <th className="p-3">Budgeted Qty</th>
                    <th className="p-3">Unit Price</th>
                    <th className="p-3">Budget Total</th>
                    <th className="p-3">Used Qty</th>
                    <th className="p-3">Used Amount</th>
                    <th className="p-3">Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#c77dff]/30">
                  {resourcePager.pageItems.map((alloc) => {
                    const unit = alloc.unit_label || "units";
                    const remAmt = Number(alloc.remaining_amount ?? 0);
                    return (
                      <tr key={alloc.id} className="hover:bg-[#faf5ff]/70">
                        <td className="p-3 whitespace-nowrap">
                          {alloc.category_display || alloc.category}
                        </td>
                        <td className="p-3 font-bold">{alloc.title}</td>
                        <td className="p-3 font-mono whitespace-nowrap">
                          {formatQty(alloc.budgeted_quantity, unit)}
                        </td>
                        <td className="p-3 font-mono whitespace-nowrap">
                          KES {formatKes(alloc.unit_price)} / {unit}
                        </td>
                        <td className="p-3 font-bold whitespace-nowrap">
                          KES {formatKes(alloc.allocated_amount)}
                        </td>
                        <td className="p-3 font-mono whitespace-nowrap">
                          {formatQty(alloc.spent_quantity, unit)}
                        </td>
                        <td className="p-3 font-bold text-red-700 whitespace-nowrap">
                          KES {formatKes(alloc.spent_amount)}
                        </td>
                        <td
                          className={`p-3 font-bold whitespace-nowrap ${
                            remAmt < 0 ? "text-red-700" : "text-emerald-700"
                          }`}
                        >
                          KES {formatKes(remAmt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination pager={resourcePager} unit="Resources" />
          </div>
        )}
      </section>

      {/* 5. Itemized Expense Ledger (Exact Item, Quantity, Unit Price & Total Used) */}
      <section className="p-5 rounded-2xl border border-[#c77dff]/60 bg-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#10002b]">
              Itemized Record of What Was Used or Paid
            </h3>
            <p className="text-[11px] text-[#10002b]/70">
              Shows exact cereal, flour, oil, or bill paid, quantity, unit price, and total used.
            </p>
          </div>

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
              placeholder="Search item, payee, or ref..."
              aria-label="Search expenses"
              className={`${CONTROL_CLASS} w-52`}
            />
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-[#10002b]/75">Loading records...</p>
        ) : filteredExpenses.length === 0 ? (
          <p className="text-xs text-[#10002b]/75">
            No itemized expenses recorded yet. Click &ldquo;+ Record Item Used&rdquo; to add one.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-[#c77dff]/40">
              <table className="w-full text-left text-xs min-w-[860px]">
                <thead className="bg-[#10002b] text-white uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Item / Bill Used</th>
                    <th className="p-3">Payee / Supplier</th>
                    <th className="p-3">Quantity</th>
                    <th className="p-3">Unit Price</th>
                    <th className="p-3">Total Used</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#c77dff]/30">
                  {pager.pageItems.map((exp) => {
                    const isVoided = exp.status === "VOIDED";
                    const unit = exp.unit_label || "units";
                    const itemTitle = exp.resource_name || exp.description || "-";
                    return (
                      <tr
                        key={exp.id}
                        className={
                          isVoided
                            ? "opacity-55 bg-gray-50"
                            : "hover:bg-[#faf5ff]/70"
                        }
                      >
                        <td className="p-3 font-mono whitespace-nowrap">
                          {exp.expense_date}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          {exp.category_display || exp.category}
                        </td>
                        <td className="p-3 font-bold">
                          <div>{itemTitle}</div>
                          {exp.reference_code && (
                            <div className="text-[10px] font-mono text-[#10002b]/60">
                              Ref: {exp.reference_code} · {exp.payment_method}
                            </div>
                          )}
                        </td>
                        <td className="p-3">{exp.payee}</td>
                        <td className="p-3 font-mono whitespace-nowrap">
                          {formatQty(exp.quantity, unit)}
                        </td>
                        <td className="p-3 font-mono whitespace-nowrap">
                          KES {formatKes(exp.unit_price)}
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
            <Pagination pager={pager} unit="Records" />
          </div>
        )}
      </section>

      {/* Modal 1: Create / Set Term Budget */}
      {budgetModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#10002b]/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Create term budget"
        >
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#c77dff] bg-white p-5 space-y-4 shadow-2xl">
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

            <form onSubmit={handleCreateTermBudget} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Academic Year *
                  </label>
                  <input
                    type="number"
                    min="2020"
                    max="2100"
                    value={budgetForm.academic_year}
                    onChange={(e) =>
                      setBudgetForm((p) => ({
                        ...p,
                        academic_year: e.target.value,
                      }))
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
                  Budget Name (optional)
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
                  Opening Balance (KES)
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
                  placeholder="e.g. Term budget approved for kitchen & utilities"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              {budgetModalError && (
                <p className="text-xs font-semibold text-red-700">
                  {budgetModalError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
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

      {/* Modal 2: Budget Specific Resource & Quantity Under Category */}
      {allocModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#10002b]/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Add budgeted resource"
        >
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#c77dff] bg-white p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#c77dff]/30 pb-2.5">
              <h4 className="text-base font-extrabold text-[#10002b]">
                Budget Specific Resource
              </h4>
              <button
                type="button"
                onClick={() => setAllocModalOpen(false)}
                className="text-xs font-bold text-[#5a189a] hover:underline cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleAddAllocation} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">
                  General Category *
                </label>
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
                  Specific Item / Bill Name *
                </label>
                <input
                  type="text"
                  value={allocForm.title}
                  onChange={(e) =>
                    setAllocForm((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="e.g. Maize flour, Cooking Oil, Electricity (KPLC)"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold mb-1">Quantity</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={allocForm.budgeted_quantity}
                    onChange={(e) =>
                      setAllocForm((p) => ({
                        ...p,
                        budgeted_quantity: e.target.value,
                      }))
                    }
                    placeholder="e.g. 20"
                    className={`${CONTROL_CLASS} w-full`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Unit</label>
                  <input
                    type="text"
                    value={allocForm.unit_label}
                    onChange={(e) =>
                      setAllocForm((p) => ({ ...p, unit_label: e.target.value }))
                    }
                    placeholder="bags / litres / kWh"
                    className={`${CONTROL_CLASS} w-full`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Unit Price (KES)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={allocForm.unit_price}
                    onChange={(e) =>
                      setAllocForm((p) => ({ ...p, unit_price: e.target.value }))
                    }
                    placeholder="e.g. 1000"
                    className={`${CONTROL_CLASS} w-full`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Budgeted Total (KES)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={computedAllocTotal}
                  onChange={(e) =>
                    setAllocForm((p) => ({
                      ...p,
                      allocated_amount: e.target.value,
                      budgeted_quantity: "",
                      unit_price: "",
                    }))
                  }
                  placeholder="Auto-calculated from Qty × Unit Price"
                  className={`${CONTROL_CLASS} w-full font-mono`}
                />
              </div>

              {allocError && (
                <p className="text-xs font-semibold text-red-700">{allocError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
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
                  {savingAlloc ? "Saving..." : "Save Resource"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Record Item or Bill Used (Exact Resource, Quantity, Price & Total) */}
      {expenseModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#10002b]/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Record item or bill used"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#c77dff] bg-white p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#c77dff]/30 pb-2.5">
              <h4 className="text-base font-extrabold text-[#10002b]">
                Record Item or Bill Used
              </h4>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="text-xs font-bold text-[#5a189a] hover:underline cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleRecordExpense} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="expense-budgeted-resource"
                    className="block text-xs font-bold mb-1"
                  >
                    Budgeted Resource (optional)
                  </label>
                  <select
                    id="expense-budgeted-resource"
                    value={expenseForm.allocation_id}
                    onChange={(e) => handleAllocationSelectChange(e.target.value)}
                    className={`${CONTROL_CLASS} w-full`}
                  >
                    <option value="">
                      -- Auto-match by category & item --
                    </option>
                    {groupedAllocations.map((group) => (
                      <optgroup key={group.category} label={group.label}>
                        {group.items.map((a) => {
                          const rem = Number(a.remaining_amount ?? 0);
                          const unit = a.unit_label || "units";
                          return (
                            <option key={a.id} value={String(a.id)}>
                              {a.title} ({unit} · KES {formatKes(rem)} left)
                            </option>
                          );
                        })}
                      </optgroup>
                    ))}
                  </select>
                  <span className="block text-[10px] text-[#10002b]/65 mt-1">
                    Select a budget line to link spend, then specify the exact item or bill below.
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="expense-category"
                    className="block text-xs font-bold mb-1"
                  >
                    Category *
                  </label>
                  <select
                    id="expense-category"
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Specific Item / Bill Used *
                  </label>
                  <input
                    type="text"
                    value={expenseForm.resource_name}
                    onChange={(e) =>
                      setExpenseForm((p) => ({
                        ...p,
                        resource_name: e.target.value,
                      }))
                    }
                    placeholder="e.g. KPLC Bill, Water Bill, Internet Bill"
                    className={`${CONTROL_CLASS} w-full`}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Date Used/Paid *
                  </label>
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
                  Supplier / Biller *
                </label>
                <input
                  type="text"
                  value={expenseForm.payee}
                  onChange={(e) =>
                    setExpenseForm((p) => ({ ...p, payee: e.target.value }))
                  }
                  placeholder="e.g. Kenya Power (KPLC), Water Co., ISP"
                  className={`${CONTROL_CLASS} w-full`}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={expenseForm.quantity}
                    onChange={(e) =>
                      setExpenseForm((p) => ({ ...p, quantity: e.target.value }))
                    }
                    className={`${CONTROL_CLASS} w-full`}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Unit *</label>
                  <input
                    type="text"
                    value={expenseForm.unit_label}
                    onChange={(e) =>
                      setExpenseForm((p) => ({
                        ...p,
                        unit_label: e.target.value,
                      }))
                    }
                    placeholder="bags, kg, litres, kWh"
                    className={`${CONTROL_CLASS} w-full`}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Price per Unit (KES)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={expenseForm.unit_price}
                    onChange={(e) =>
                      setExpenseForm((p) => ({
                        ...p,
                        unit_price: e.target.value,
                      }))
                    }
                    placeholder="e.g. 950"
                    className={`${CONTROL_CLASS} w-full`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Total Used (KES) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={computedExpenseTotal}
                    onChange={(e) =>
                      setExpenseForm((p) => ({
                        ...p,
                        amount: e.target.value,
                        unit_price: "",
                      }))
                    }
                    placeholder="Qty × Unit Price"
                    className={`${CONTROL_CLASS} w-full font-mono`}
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

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Receipt / Ref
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
                    placeholder="Optional"
                    className={`${CONTROL_CLASS} w-full`}
                  />
                </div>
              </div>

              {expenseError && (
                <p className="text-xs font-semibold text-red-700">
                  {expenseError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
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
                  {savingExpense ? "Saving..." : "Save Record"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}