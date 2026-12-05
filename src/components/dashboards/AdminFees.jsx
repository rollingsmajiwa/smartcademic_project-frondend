import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePagination, Pagination } from './Pagination';
import {
  fetchAdminFeeStructures,
  createAdminFeeStructure,
  updateAdminFeeStructure,
  deleteAdminFeeStructure,
  generateAdminFeeAccounts,
  fetchAdminFeeAccounts,
  createAdminFeeAccount,
  updateAdminFeeAccount,
  deleteAdminFeeAccount,
  recordAdminFeePayment,
} from './parentPortal';
import { printReceipt } from './receipt';

// ---------- Shared class strings (same look as AdminDashboard) ----------
const thClass =
  'p-4 bg-[#10002b] text-white font-bold uppercase tracking-wider text-[10px] whitespace-nowrap';
const cardClass = 'sa-card border border-[#c77dff] shadow-xs rounded-2xl w-full';
const tableWrapperClass =
  'sa-table-wrapper border border-[#c77dff] shadow-xs rounded-2xl overflow-x-auto w-full max-w-full';
const addBtnClass =
  'sa-btn-primary py-2.5 px-4 rounded-xl text-xs font-bold bg-[#10002b] text-white hover:bg-[#c77dff] hover:text-[#10002b] transition-all cursor-pointer shadow-xs disabled:opacity-50';
const editBtnClass =
  'sa-btn-secondary py-1.5 px-3 text-xs bg-[#10002b] text-white border border-[#10002b] hover:bg-[#c77dff] hover:text-[#10002b] rounded-xl font-bold transition-all cursor-pointer disabled:opacity-50';
const deleteBtnClass =
  'py-1.5 px-3 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-xl border border-red-200 transition-colors cursor-pointer';
const payBtnClass =
  'py-1.5 px-3 text-xs bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl font-bold transition-all cursor-pointer';
const labelClass = 'block text-xs font-bold text-[#10002b] mb-1';
const inputClass =
  'w-full px-3 py-2.5 text-xs rounded-xl bg-gray-50 border border-gray-300 text-[#10002b] focus:outline-none focus:border-[#c77dff]';
const filterClass =
  'px-3 py-2 text-xs rounded-xl border border-[#c77dff] bg-white text-[#10002b] font-bold cursor-pointer';

const getAccessToken = () =>
  localStorage.getItem('access_token') || localStorage.getItem('access') || '';

const asList = (data) => (Array.isArray(data) ? data : data?.results || []);

const formatKes = (v) =>
  Number(v || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const studentName = (s) =>
  [s.first_name || s.user?.first_name, s.surname, s.last_name || s.user?.last_name]
    .filter(Boolean)
    .join(' ')
    .trim() || `Student ${s.id}`;

function StatusBadge({ status, label }) {
  const cls =
    status === 'COMPLETED'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : status === 'PENDING'
      ? 'bg-amber-100 text-amber-800 border-amber-300'
      : 'bg-red-100 text-red-800 border-red-300';
  return (
    <span
      className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-lg text-[10px] font-extrabold border ${cls}`}
    >
      {label || status}
    </span>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl p-4 sm:p-6 w-full max-w-md max-h-[90vh] overflow-y-auto border border-[#c77dff] shadow-2xl space-y-4">
        <div className="flex justify-between items-center border-b pb-3">
          <h3 className="text-base font-extrabold text-[#10002b]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-gray-400 hover:text-black font-bold text-2xl leading-none px-2 cursor-pointer"
          >
            &times;
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const EMPTY_PAYMENT = {
  fee_account: '',
  method: 'CASH',
  amount: '',
  reference_code: '',
  payer_phone: '',
};

const EMPTY_STRUCTURE = {
  classroom: '',
  term: '',
  tuition_fee: '',
  activity_fee: '0',
  lunch_fee: '0',
  transport_fee: '0',
  due_date: '',
};

export default function AdminFees({
  payments = [],
  paymentsError = '',
  onRefreshPayments,
  classrooms = [],
  students = [],
}) {
  const [view, setView] = useState('payments'); // payments | structures | accounts
  const [structures, setStructures] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [dataError, setDataError] = useState('');
  const [notice, setNotice] = useState('');

  const flash = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 7000);
  };

  const loadStructures = useCallback(async () => {
    try {
      const data = await fetchAdminFeeStructures(getAccessToken());
      setStructures(asList(data));
      setDataError('');
    } catch (err) {
      setDataError(err.message || 'Failed to load fee structures.');
    }
  }, []);

  const loadAccounts = useCallback(async () => {
    try {
      const data = await fetchAdminFeeAccounts(getAccessToken());
      setAccounts(asList(data));
      setDataError('');
    } catch (err) {
      setDataError(err.message || 'Failed to load student fee accounts.');
    }
  }, []);

  useEffect(() => {
    loadStructures();
    loadAccounts();
  }, [loadStructures, loadAccounts]);

  // =====================================================
  // PAYMENTS
  // =====================================================
  const [statusFilter, setStatusFilter] = useState('ALL');

  const filteredPayments = useMemo(
    () =>
      statusFilter === 'ALL' ? payments : payments.filter((p) => p.status === statusFilter),
    [payments, statusFilter]
  );

  const paymentTotals = useMemo(() => {
    const completed = payments.filter((p) => p.status === 'COMPLETED');
    return {
      collected: completed.reduce((sum, p) => sum + Number(p.amount || 0), 0),
      completedCount: completed.length,
      pendingCount: payments.filter((p) => p.status === 'PENDING').length,
      failedCount: payments.filter((p) => p.status === 'FAILED').length,
    };
  }, [payments]);

  const paymentPager = usePagination(filteredPayments, 10);

  const handlePrintReceipt = (p) => {
    const acc = accounts.find((a) => a.student === p.student_id && a.term === p.term);
    printReceipt({
      reference: p.reference_code,
      amount: p.amount,
      method: p.method_display || p.method,
      paidAt: p.paid_at,
      phone: p.payer_phone,
      studentName: p.student_name,
      admissionNumber: p.admission_number,
      className: p.classroom_name,
      term: p.term,
      balance: acc ? acc.balance : null,
      paidBy: p.parent_name,
    });
  };

  const [payModal, setPayModal] = useState(false);
  const [payForm, setPayForm] = useState(EMPTY_PAYMENT);
  const [accountSearch, setAccountSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const openPayModal = (account) => {
    setFormError('');
    setAccountSearch('');
    setPayForm(
      account
        ? { ...EMPTY_PAYMENT, fee_account: String(account.id), amount: String(account.balance) }
        : EMPTY_PAYMENT
    );
    setPayModal(true);
  };

  // Accounts that still owe money, filtered by the search box (max 50 shown).
  const accountOptions = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    const list = accounts
      .filter((a) => Number(a.balance) > 0)
      .filter(
        (a) => !q || `${a.admission_number} ${a.student_name}`.toLowerCase().includes(q)
      )
      .slice(0, 50);
    const selected = accounts.find((a) => String(a.id) === String(payForm.fee_account));
    if (selected && !list.some((a) => a.id === selected.id)) list.unshift(selected);
    return list;
  }, [accounts, accountSearch, payForm.fee_account]);

  const selectedPayAccount = accounts.find(
    (a) => String(a.id) === String(payForm.fee_account)
  );

  const handlePayAccountChange = (id) => {
    const acc = accounts.find((a) => String(a.id) === String(id));
    setPayForm((prev) => ({
      ...prev,
      fee_account: id,
      amount: acc ? String(acc.balance) : prev.amount,
    }));
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!payForm.fee_account) {
      setFormError('Choose a student account.');
      return;
    }
    setSaving(true);
    try {
      await recordAdminFeePayment(getAccessToken(), {
        fee_account: Number(payForm.fee_account),
        method: payForm.method,
        amount: payForm.amount,
        reference_code: payForm.reference_code.trim(),
        payer_phone: payForm.payer_phone.trim(),
      });
      setPayModal(false);
      flash('Payment recorded.');
      await Promise.all([
        typeof onRefreshPayments === 'function' ? onRefreshPayments() : null,
        loadAccounts(),
      ]);
    } catch (err) {
      setFormError(err.message || 'Could not record the payment.');
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // FEE STRUCTURES
  // =====================================================
  const structurePager = usePagination(structures, 10);
  const [structModal, setStructModal] = useState(false);
  const [editingStructureId, setEditingStructureId] = useState(null);
  const [structForm, setStructForm] = useState(EMPTY_STRUCTURE);
  const [busyId, setBusyId] = useState(null);

  const openStructureModal = (structure) => {
    setFormError('');
    if (structure) {
      setEditingStructureId(structure.id);
      setStructForm({
        classroom: String(structure.classroom),
        term: structure.term,
        tuition_fee: String(structure.tuition_fee),
        activity_fee: String(structure.activity_fee),
        lunch_fee: String(structure.lunch_fee),
        transport_fee: String(structure.transport_fee),
        due_date: structure.due_date || '',
      });
    } else {
      setEditingStructureId(null);
      setStructForm(EMPTY_STRUCTURE);
    }
    setStructModal(true);
  };

  const handleStructureSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    const payload = {
      classroom: Number(structForm.classroom),
      term: structForm.term.trim(),
      tuition_fee: structForm.tuition_fee || '0',
      activity_fee: structForm.activity_fee || '0',
      lunch_fee: structForm.lunch_fee || '0',
      transport_fee: structForm.transport_fee || '0',
      due_date: structForm.due_date || null,
    };
    try {
      if (editingStructureId) {
        await updateAdminFeeStructure(getAccessToken(), editingStructureId, payload);
        flash('Fee structure updated.');
      } else {
        await createAdminFeeStructure(getAccessToken(), payload);
        flash('Fee structure created. Use "Generate accounts" to bill the class.');
      }
      setStructModal(false);
      await Promise.all([loadStructures(), loadAccounts()]);
    } catch (err) {
      setFormError(err.message || 'Could not save the fee structure.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async (structure) => {
    setBusyId(structure.id);
    try {
      const res = await generateAdminFeeAccounts(getAccessToken(), structure.id);
      flash(
        `${structure.classroom_name} · ${structure.term}: created ${res.created} account(s), ` +
          `${res.already_existing} already existed (${res.total_students} students in class).`
      );
      await Promise.all([loadStructures(), loadAccounts()]);
    } catch (err) {
      setDataError(err.message || 'Could not generate accounts.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteStructure = async (structure) => {
    const extra = structure.accounts_count
      ? ` This also removes its ${structure.accounts_count} student account(s).`
      : '';
    if (
      !window.confirm(
        `Delete the fee structure for ${structure.classroom_name} · ${structure.term}?${extra}`
      )
    )
      return;
    setBusyId(structure.id);
    try {
      await deleteAdminFeeStructure(getAccessToken(), structure.id);
      flash('Fee structure deleted.');
      await Promise.all([loadStructures(), loadAccounts()]);
    } catch (err) {
      setDataError(err.message || 'Could not delete the fee structure.');
    } finally {
      setBusyId(null);
    }
  };

  // =====================================================
  // STUDENT ACCOUNTS
  // =====================================================
  const [accSearch, setAccSearch] = useState('');
  const [accTerm, setAccTerm] = useState('');
  const [accClass, setAccClass] = useState('');
  const [onlyOwing, setOnlyOwing] = useState(false);

  const termOptions = useMemo(
    () => Array.from(new Set(structures.map((s) => s.term))),
    [structures]
  );

  const filteredAccounts = useMemo(() => {
    const q = accSearch.trim().toLowerCase();
    return accounts.filter((a) => {
      if (accTerm && a.term !== accTerm) return false;
      if (accClass && a.classroom_name !== accClass) return false;
      if (onlyOwing && !(Number(a.balance) > 0)) return false;
      if (q && !`${a.admission_number} ${a.student_name}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [accounts, accSearch, accTerm, accClass, onlyOwing]);

  const accountTotals = useMemo(
    () => ({
      payable: filteredAccounts.reduce((s, a) => s + Number(a.total_payable || 0), 0),
      paid: filteredAccounts.reduce((s, a) => s + Number(a.total_paid || 0), 0),
      balance: filteredAccounts.reduce((s, a) => s + Number(a.balance || 0), 0),
    }),
    [filteredAccounts]
  );

  const accountPager = usePagination(filteredAccounts, 10);

  // Collection summary: expected vs collected for every term and class.
  const [sumTerm, setSumTerm] = useState('');
  const summaryRows = useMemo(() => {
    const groups = new Map();
    accounts.forEach((a) => {
      if (sumTerm && a.term !== sumTerm) return;
      const classroom = a.classroom_name || 'Unassigned';
      const key = `${a.term}||${classroom}`;
      const row = groups.get(key) || {
        term: a.term,
        classroom,
        students: 0,
        expected: 0,
        collected: 0,
        outstanding: 0,
        defaulters: 0,
      };
      row.students += 1;
      row.expected += Number(a.total_payable || 0);
      row.collected += Number(a.total_paid || 0);
      row.outstanding += Math.max(Number(a.balance || 0), 0);
      if (Number(a.balance) > 0) row.defaulters += 1;
      groups.set(key, row);
    });
    return Array.from(groups.values()).sort(
      (x, y) => x.term.localeCompare(y.term) || x.classroom.localeCompare(y.classroom)
    );
  }, [accounts, sumTerm]);

  const summaryTotals = useMemo(
    () =>
      summaryRows.reduce(
        (t, r) => ({
          students: t.students + r.students,
          expected: t.expected + r.expected,
          collected: t.collected + r.collected,
          outstanding: t.outstanding + r.outstanding,
          defaulters: t.defaulters + r.defaulters,
        }),
        { students: 0, expected: 0, collected: 0, outstanding: 0, defaulters: 0 }
      ),
    [summaryRows]
  );

  const rateOf = (collected, expected) =>
    expected > 0 ? Math.min(Math.round((collected / expected) * 100), 100) : 0;

  const downloadAccountsCsv = () => {
    const header = ['Adm No', 'Student', 'Class', 'Term', 'Payable', 'Paid', 'Balance', 'Due date'];
    const rows = filteredAccounts.map((a) => [
      a.admission_number,
      a.student_name,
      a.classroom_name,
      a.term,
      a.total_payable,
      a.total_paid,
      a.balance,
      a.due_date || '',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = onlyOwing ? 'fee-defaulters.csv' : 'fee-accounts.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const [addAccModal, setAddAccModal] = useState(false);
  const [addAccForm, setAddAccForm] = useState({ student: '', fee_structure: '' });
  const [adjustAccount, setAdjustAccount] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    arrears_carried_forward: '0',
    discount_or_bursary: '0',
  });

  const selectedStudent = students.find((s) => String(s.id) === String(addAccForm.student));
  // Only offer structures for the student's own class when it is known.
  const structureChoices = structures.filter(
    (st) => !selectedStudent?.classroom || String(st.classroom) === String(selectedStudent.classroom)
  );

  const handleAddAccount = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await createAdminFeeAccount(getAccessToken(), {
        student: Number(addAccForm.student),
        fee_structure: Number(addAccForm.fee_structure),
      });
      setAddAccModal(false);
      flash('Student fee account created.');
      await Promise.all([loadStructures(), loadAccounts()]);
    } catch (err) {
      setFormError(err.message || 'Could not create the account.');
    } finally {
      setSaving(false);
    }
  };

  const openAdjust = (account) => {
    setFormError('');
    setAdjustAccount(account);
    setAdjustForm({
      arrears_carried_forward: String(account.arrears_carried_forward),
      discount_or_bursary: String(account.discount_or_bursary),
    });
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await updateAdminFeeAccount(getAccessToken(), adjustAccount.id, {
        arrears_carried_forward: adjustForm.arrears_carried_forward || '0',
        discount_or_bursary: adjustForm.discount_or_bursary || '0',
      });
      setAdjustAccount(null);
      flash('Account updated.');
      await loadAccounts();
    } catch (err) {
      setFormError(err.message || 'Could not update the account.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async (account) => {
    if (
      !window.confirm(
        `Remove ${account.student_name}'s account for ${account.term}? This cannot be undone.`
      )
    )
      return;
    try {
      await deleteAdminFeeAccount(getAccessToken(), account.id);
      flash('Account removed.');
      await Promise.all([loadStructures(), loadAccounts()]);
    } catch (err) {
      setDataError(err.message || 'Could not remove the account.');
    }
  };

  // =====================================================
  // RENDER
  // =====================================================
  const tabs = [
    ['payments', 'Payments'],
    ['structures', 'Fee Structures'],
    ['accounts', 'Student Accounts'],
    ['summary', 'Collection Summary'],
  ];

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap justify-between items-end gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#10002b]">School Fees</h2>
          <p className="text-xs text-[#10002b]/70 mt-0.5">
            Set fees per class and term, bill students, and record or track payments. Payments
            refresh every 30 seconds.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 rounded-xl bg-gray-100 border border-gray-200 max-w-2xl">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setView(id)}
            className={`py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
              view === id
                ? 'bg-[#10002b] text-white shadow-xs'
                : 'text-[#10002b]/70 hover:text-[#10002b]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold rounded-xl break-words">
          {notice}
        </div>
      )}
      {dataError && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-bold rounded-xl break-words">
          {dataError}
        </div>
      )}

      {/* ---------------- PAYMENTS ---------------- */}
      {view === 'payments' && (
        <div className="space-y-6">
          {paymentsError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-bold rounded-xl break-words">
              Could not load fee payments: {paymentsError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={() => openPayModal(null)} className={addBtnClass}>
              Record Payment
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => typeof onRefreshPayments === 'function' && onRefreshPayments()}
                className={addBtnClass}
              >
                Refresh
              </button>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by payment status"
                className={filterClass}
              >
                <option value="ALL">All Statuses</option>
                <option value="COMPLETED">Completed</option>
                <option value="PENDING">Pending</option>
                <option value="FAILED">Failed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className={`${cardClass} p-4`} style={{ backgroundColor: 'var(--sa-surface)' }}>
              <p className="text-xs font-bold uppercase text-[#10002b]">Total Collected</p>
              <p className="text-xl font-extrabold text-emerald-700 mt-1">
                KES {formatKes(paymentTotals.collected)}
              </p>
            </div>
            <div className={`${cardClass} p-4`} style={{ backgroundColor: 'var(--sa-surface)' }}>
              <p className="text-xs font-bold uppercase text-[#10002b]">Completed</p>
              <p className="text-xl font-extrabold text-[#10002b] mt-1">
                {paymentTotals.completedCount}
              </p>
            </div>
            <div className={`${cardClass} p-4`} style={{ backgroundColor: 'var(--sa-surface)' }}>
              <p className="text-xs font-bold uppercase text-[#10002b]">Pending</p>
              <p className="text-xl font-extrabold text-amber-700 mt-1">
                {paymentTotals.pendingCount}
              </p>
            </div>
            <div className={`${cardClass} p-4`} style={{ backgroundColor: 'var(--sa-surface)' }}>
              <p className="text-xs font-bold uppercase text-[#10002b]">Failed</p>
              <p className="text-xl font-extrabold text-red-700 mt-1">
                {paymentTotals.failedCount}
              </p>
            </div>
          </div>

          <div className={tableWrapperClass} style={{ backgroundColor: 'var(--sa-surface)' }}>
            <table className="sa-table w-full text-left text-xs min-w-[1100px]">
              <thead>
                <tr>
                  <th className={thClass}>Reference</th>
                  <th className={thClass}>Student</th>
                  <th className={thClass}>Adm No.</th>
                  <th className={thClass}>Class</th>
                  <th className={thClass}>Term</th>
                  <th className={thClass}>Method</th>
                  <th className={thClass}>Phone</th>
                  <th className={thClass}>Paid By</th>
                  <th className={thClass}>Amount</th>
                  <th className={thClass}>Status</th>
                  <th className={thClass}>Date</th>
                  <th className={thClass}>Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#c77dff]/40">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan="12" className="p-6 text-center text-[#10002b]/70 bg-white">
                      No fee payments found.
                    </td>
                  </tr>
                ) : (
                  paymentPager.pageItems.map((p) => (
                    <tr key={p.id} className="bg-white hover:bg-[#c77dff]/10 transition-colors">
                      <td className="p-4 font-mono font-bold text-[#10002b] whitespace-nowrap">
                        {p.reference_code}
                      </td>
                      <td className="p-4 font-bold text-[#10002b]">{p.student_name}</td>
                      <td className="p-4 font-mono text-[#10002b]">{p.admission_number}</td>
                      <td className="p-4 text-[#10002b] whitespace-nowrap">
                        {p.classroom_name || '-'}
                      </td>
                      <td className="p-4 text-[#10002b] whitespace-nowrap">{p.term}</td>
                      <td className="p-4 text-[#10002b]">{p.method_display || p.method}</td>
                      <td className="p-4 font-mono text-[#10002b]">{p.payer_phone || '-'}</td>
                      <td className="p-4 text-[#10002b]">{p.parent_name || '-'}</td>
                      <td className="p-4 font-bold text-[#5a189a] whitespace-nowrap">
                        KES {formatKes(p.amount)}
                      </td>
                      <td className="p-4">
                        <StatusBadge status={p.status} label={p.status_display} />
                      </td>
                      <td className="p-4 font-mono text-[#10002b]/80 whitespace-nowrap">
                        {p.paid_at ? new Date(p.paid_at).toLocaleString() : '-'}
                      </td>
                      <td className="p-4">
                        {p.status === 'COMPLETED' ? (
                          <button
                            type="button"
                            onClick={() => handlePrintReceipt(p)}
                            className={editBtnClass}
                          >
                            Receipt
                          </button>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination pager={paymentPager} />
          <p className="text-[11px] text-[#10002b]/60 sm:hidden">
            Swipe the table sideways to see all columns.
          </p>
        </div>
      )}

      {/* ---------------- FEE STRUCTURES ---------------- */}
      {view === 'structures' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#10002b]/70 max-w-xl">
              A fee structure is the price list for one class and term. After creating it, press
              <strong> Generate accounts</strong> to bill every student in that class.
            </p>
            <button type="button" onClick={() => openStructureModal(null)} className={addBtnClass}>
              Add Fee Structure
            </button>
          </div>

          <div className={tableWrapperClass} style={{ backgroundColor: 'var(--sa-surface)' }}>
            <table className="sa-table w-full text-left text-xs min-w-[1000px]">
              <thead>
                <tr>
                  <th className={thClass}>Class</th>
                  <th className={thClass}>Term</th>
                  <th className={thClass}>Tuition</th>
                  <th className={thClass}>Activity</th>
                  <th className={thClass}>Lunch</th>
                  <th className={thClass}>Transport</th>
                  <th className={thClass}>Total</th>
                  <th className={thClass}>Due Date</th>
                  <th className={thClass}>Billed</th>
                  <th className={`${thClass} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#c77dff]/40">
                {structures.length === 0 ? (
                  <tr>
                    <td colSpan="10" className="p-6 text-center text-[#10002b]/70 bg-white">
                      No fee structures yet. Click &ldquo;Add Fee Structure&rdquo; to start.
                    </td>
                  </tr>
                ) : (
                  structurePager.pageItems.map((s) => (
                    <tr key={s.id} className="bg-white hover:bg-[#c77dff]/10 transition-colors">
                      <td className="p-4 font-bold text-[#10002b] whitespace-nowrap">
                        {s.classroom_name}
                      </td>
                      <td className="p-4 text-[#10002b] whitespace-nowrap">{s.term}</td>
                      <td className="p-4 font-mono text-[#10002b]">{formatKes(s.tuition_fee)}</td>
                      <td className="p-4 font-mono text-[#10002b]">{formatKes(s.activity_fee)}</td>
                      <td className="p-4 font-mono text-[#10002b]">{formatKes(s.lunch_fee)}</td>
                      <td className="p-4 font-mono text-[#10002b]">{formatKes(s.transport_fee)}</td>
                      <td className="p-4 font-mono font-bold text-[#5a189a]">
                        {formatKes(s.total_billed)}
                      </td>
                      <td className="p-4 font-mono text-[#10002b]/80 whitespace-nowrap">
                        {s.due_date || '-'}
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            s.accounts_count < s.students_in_class
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {s.accounts_count} / {s.students_in_class}
                        </span>{' '}
                        <span className="text-[#10002b]/60">students</span>
                      </td>
                      <td className="p-4 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => handleGenerate(s)}
                          className={payBtnClass}
                        >
                          {busyId === s.id ? 'Working...' : 'Generate accounts'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openStructureModal(s)}
                          className={editBtnClass}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => handleDeleteStructure(s)}
                          className={deleteBtnClass}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination pager={structurePager} />
        </div>
      )}

      {/* ---------------- STUDENT ACCOUNTS ---------------- */}
      {view === 'accounts' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={accSearch}
                onChange={(e) => setAccSearch(e.target.value)}
                placeholder="Search name or admission no."
                aria-label="Search accounts"
                className={`${inputClass} w-56`}
              />
              <select
                value={accTerm}
                onChange={(e) => setAccTerm(e.target.value)}
                aria-label="Filter by term"
                className={filterClass}
              >
                <option value="">All Terms</option>
                {termOptions.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={accClass}
                onChange={(e) => setAccClass(e.target.value)}
                aria-label="Filter by class"
                className={filterClass}
              >
                <option value="">All Classes</option>
                {classrooms.map((c) => (
                  <option key={c.id} value={c.name || c.class_name}>
                    {c.name || c.class_name}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-xs font-bold text-[#10002b] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyOwing}
                  onChange={(e) => setOnlyOwing(e.target.checked)}
                  className="w-4 h-4 accent-[#10002b]"
                />
                Only students who owe
              </label>
              <button type="button" onClick={downloadAccountsCsv} className={editBtnClass}>
                Download CSV
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setAddAccForm({ student: '', fee_structure: '' });
                setAddAccModal(true);
              }}
              className={addBtnClass}
            >
              Add Single Account
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={`${cardClass} p-4`} style={{ backgroundColor: 'var(--sa-surface)' }}>
              <p className="text-xs font-bold uppercase text-[#10002b]">Total Billed</p>
              <p className="text-xl font-extrabold text-[#10002b] mt-1">
                KES {formatKes(accountTotals.payable)}
              </p>
            </div>
            <div className={`${cardClass} p-4`} style={{ backgroundColor: 'var(--sa-surface)' }}>
              <p className="text-xs font-bold uppercase text-[#10002b]">Total Paid</p>
              <p className="text-xl font-extrabold text-emerald-700 mt-1">
                KES {formatKes(accountTotals.paid)}
              </p>
            </div>
            <div className={`${cardClass} p-4`} style={{ backgroundColor: 'var(--sa-surface)' }}>
              <p className="text-xs font-bold uppercase text-[#10002b]">Outstanding</p>
              <p className="text-xl font-extrabold text-red-700 mt-1">
                KES {formatKes(accountTotals.balance)}
              </p>
            </div>
          </div>

          <div className={tableWrapperClass} style={{ backgroundColor: 'var(--sa-surface)' }}>
            <table className="sa-table w-full text-left text-xs min-w-[1000px]">
              <thead>
                <tr>
                  <th className={thClass}>Adm No.</th>
                  <th className={thClass}>Student</th>
                  <th className={thClass}>Class</th>
                  <th className={thClass}>Term</th>
                  <th className={thClass}>Payable</th>
                  <th className={thClass}>Paid</th>
                  <th className={thClass}>Balance</th>
                  <th className={thClass}>Due Date</th>
                  <th className={`${thClass} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#c77dff]/40">
                {filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="p-6 text-center text-[#10002b]/70 bg-white">
                      No student accounts found. Create a fee structure, then press &ldquo;Generate
                      accounts&rdquo;.
                    </td>
                  </tr>
                ) : (
                  accountPager.pageItems.map((a) => {
                    const owing = Number(a.balance) > 0;
                    return (
                      <tr key={a.id} className="bg-white hover:bg-[#c77dff]/10 transition-colors">
                        <td className="p-4 font-mono font-bold text-[#10002b] whitespace-nowrap">
                          {a.admission_number}
                        </td>
                        <td className="p-4 font-bold text-[#10002b]">{a.student_name}</td>
                        <td className="p-4 text-[#10002b] whitespace-nowrap">
                          {a.classroom_name || '-'}
                        </td>
                        <td className="p-4 text-[#10002b] whitespace-nowrap">{a.term}</td>
                        <td className="p-4 font-mono text-[#10002b]">
                          {formatKes(a.total_payable)}
                        </td>
                        <td className="p-4 font-mono text-emerald-700">
                          {formatKes(a.total_paid)}
                        </td>
                        <td
                          className={`p-4 font-mono font-bold ${
                            owing ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {formatKes(a.balance)}
                        </td>
                        <td className="p-4 font-mono text-[#10002b]/80 whitespace-nowrap">
                          {a.due_date || '-'}
                        </td>
                        <td className="p-4 text-right whitespace-nowrap space-x-2">
                          {owing && (
                            <button
                              type="button"
                              onClick={() => openPayModal(a)}
                              className={payBtnClass}
                            >
                              Record payment
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openAdjust(a)}
                            className={editBtnClass}
                          >
                            Arrears / Bursary
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAccount(a)}
                            className={deleteBtnClass}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <Pagination pager={accountPager} />
          <p className="text-[11px] text-[#10002b]/60 sm:hidden">
            Swipe the table sideways to see all columns.
          </p>
        </div>
      )}

      {/* ---------------- COLLECTION SUMMARY ---------------- */}
      {view === 'summary' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#10002b]/70 max-w-xl">
              Expected vs collected for every class and term. Use &ldquo;View defaulters&rdquo; to
              see who still owes.
            </p>
            <select
              value={sumTerm}
              onChange={(e) => setSumTerm(e.target.value)}
              aria-label="Filter summary by term"
              className={filterClass}
            >
              <option value="">All Terms</option>
              {termOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className={`${cardClass} p-4`} style={{ backgroundColor: 'var(--sa-surface)' }}>
              <p className="text-xs font-bold uppercase text-[#10002b]">Expected</p>
              <p className="text-xl font-extrabold text-[#10002b] mt-1">
                KES {formatKes(summaryTotals.expected)}
              </p>
            </div>
            <div className={`${cardClass} p-4`} style={{ backgroundColor: 'var(--sa-surface)' }}>
              <p className="text-xs font-bold uppercase text-[#10002b]">Collected</p>
              <p className="text-xl font-extrabold text-emerald-700 mt-1">
                KES {formatKes(summaryTotals.collected)}
              </p>
            </div>
            <div className={`${cardClass} p-4`} style={{ backgroundColor: 'var(--sa-surface)' }}>
              <p className="text-xs font-bold uppercase text-[#10002b]">Outstanding</p>
              <p className="text-xl font-extrabold text-red-700 mt-1">
                KES {formatKes(summaryTotals.outstanding)}
              </p>
            </div>
            <div className={`${cardClass} p-4`} style={{ backgroundColor: 'var(--sa-surface)' }}>
              <p className="text-xs font-bold uppercase text-[#10002b]">Collection rate</p>
              <p className="text-xl font-extrabold text-[#5a189a] mt-1">
                {rateOf(summaryTotals.collected, summaryTotals.expected)}%
              </p>
              <p className="text-[11px] text-[#10002b]/60 mt-0.5">
                {summaryTotals.defaulters} of {summaryTotals.students} students owe
              </p>
            </div>
          </div>

          <div className={tableWrapperClass} style={{ backgroundColor: 'var(--sa-surface)' }}>
            <table className="sa-table w-full text-left text-xs min-w-[900px]">
              <thead>
                <tr>
                  <th className={thClass}>Term</th>
                  <th className={thClass}>Class</th>
                  <th className={thClass}>Students</th>
                  <th className={thClass}>Expected</th>
                  <th className={thClass}>Collected</th>
                  <th className={thClass}>Outstanding</th>
                  <th className={thClass}>Rate</th>
                  <th className={thClass}>Owing</th>
                  <th className={`${thClass} text-right`}>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#c77dff]/40">
                {summaryRows.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="p-6 text-center text-[#10002b]/70 bg-white">
                      Nothing to summarise yet. Generate student accounts first.
                    </td>
                  </tr>
                ) : (
                  summaryRows.map((r) => {
                    const rate = rateOf(r.collected, r.expected);
                    return (
                      <tr
                        key={`${r.term}-${r.classroom}`}
                        className="bg-white hover:bg-[#c77dff]/10 transition-colors"
                      >
                        <td className="p-4 text-[#10002b] whitespace-nowrap">{r.term}</td>
                        <td className="p-4 font-bold text-[#10002b] whitespace-nowrap">
                          {r.classroom}
                        </td>
                        <td className="p-4 text-[#10002b]">{r.students}</td>
                        <td className="p-4 font-mono text-[#10002b]">{formatKes(r.expected)}</td>
                        <td className="p-4 font-mono text-emerald-700">{formatKes(r.collected)}</td>
                        <td className="p-4 font-mono font-bold text-red-700">
                          {formatKes(r.outstanding)}
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2 min-w-[110px]">
                            <div className="flex-1 h-2 rounded-full bg-gray-200 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500"
                                style={{ width: `${rate}%` }}
                              />
                            </div>
                            <span className="font-bold text-[#10002b]">{rate}%</span>
                          </div>
                        </td>
                        <td className="p-4 font-bold text-[#10002b]">{r.defaulters}</td>
                        <td className="p-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={r.defaulters === 0}
                            onClick={() => {
                              setAccTerm(r.term);
                              setAccClass(r.classroom === 'Unassigned' ? '' : r.classroom);
                              setAccSearch('');
                              setOnlyOwing(true);
                              setView('accounts');
                            }}
                            className={editBtnClass}
                          >
                            View defaulters
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ---------------- RECORD PAYMENT MODAL ---------------- */}
      {payModal && (
        <Modal title="Record a Payment" onClose={() => setPayModal(false)}>
          <form onSubmit={handlePaySubmit} className="space-y-3.5">
            {formError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-bold rounded-xl break-words">
                {formError}
              </div>
            )}

            <div>
              <label className={labelClass}>Find student</label>
              <input
                type="text"
                value={accountSearch}
                onChange={(e) => setAccountSearch(e.target.value)}
                placeholder="Type name or admission number"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Student account (still owing)</label>
              <select
                value={payForm.fee_account}
                onChange={(e) => handlePayAccountChange(e.target.value)}
                className={inputClass}
                required
              >
                <option value="">Select account...</option>
                {accountOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.admission_number} — {a.student_name} — {a.term} (Bal KES{' '}
                    {formatKes(a.balance)})
                  </option>
                ))}
              </select>
              {selectedPayAccount && (
                <p className="text-[11px] text-[#10002b]/70 mt-1">
                  Outstanding balance:{' '}
                  <strong>KES {formatKes(selectedPayAccount.balance)}</strong>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Method</label>
                <select
                  value={payForm.method}
                  onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
                  className={inputClass}
                >
                  <option value="CASH">Cash / Cheque</option>
                  <option value="BANK">Bank Transfer / Slip</option>
                  <option value="MPESA">M-Pesa (manual)</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Amount (KES)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                  className={inputClass}
                  required
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Receipt / slip / M-Pesa code (optional)</label>
              <input
                type="text"
                value={payForm.reference_code}
                onChange={(e) => setPayForm({ ...payForm, reference_code: e.target.value })}
                placeholder="e.g. SJK82910PL — leave blank to auto-generate"
                className={`${inputClass} font-mono`}
              />
            </div>

            <div>
              <label className={labelClass}>Payer phone (optional)</label>
              <input
                type="tel"
                value={payForm.payer_phone}
                onChange={(e) => setPayForm({ ...payForm, payer_phone: e.target.value })}
                placeholder="e.g. 0712345678"
                className={inputClass}
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayModal(false)}
                className="px-4 py-2.5 text-xs font-bold rounded-xl bg-gray-200 text-gray-700 hover:bg-gray-300 cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" disabled={saving} className={addBtnClass}>
                {saving ? 'Saving...' : 'Record Payment'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------------- FEE STRUCTURE MODAL ---------------- */}
      {structModal && (
        <Modal
          title={editingStructureId ? 'Edit Fee Structure' : 'Add Fee Structure'}
          onClose={() => setStructModal(false)}
        >
          <form onSubmit={handleStructureSubmit} className="space-y-3.5">
            {formError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-bold rounded-xl break-words">
                {formError}
              </div>
            )}

            <div>
              <label className={labelClass}>Class</label>
              <select
                value={structForm.classroom}
                onChange={(e) => setStructForm({ ...structForm, classroom: e.target.value })}
                className={inputClass}
                required
              >
                <option value="">Select class...</option>
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name || c.class_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Term</label>
              <input
                type="text"
                value={structForm.term}
                onChange={(e) => setStructForm({ ...structForm, term: e.target.value })}
                placeholder="e.g. Term 1 2026"
                className={inputClass}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                ['tuition_fee', 'Tuition fee', true],
                ['activity_fee', 'Activity fee', false],
                ['lunch_fee', 'Lunch program', false],
                ['transport_fee', 'Transport', false],
              ].map(([key, label, required]) => (
                <div key={key}>
                  <label className={labelClass}>{label} (KES)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={structForm[key]}
                    onChange={(e) => setStructForm({ ...structForm, [key]: e.target.value })}
                    className={inputClass}
                    required={required}
                  />
                </div>
              ))}
            </div>

            <div>
              <label className={labelClass}>Payment due date (optional)</label>
              <input
                type="date"
                value={structForm.due_date}
                onChange={(e) => setStructForm({ ...structForm, due_date: e.target.value })}
                className={inputClass}
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStructModal(false)}
                className="px-4 py-2.5 text-xs font-bold rounded-xl bg-gray-200 text-gray-700 hover:bg-gray-300 cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" disabled={saving} className={addBtnClass}>
                {saving ? 'Saving...' : editingStructureId ? 'Save Changes' : 'Create Structure'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------------- ADD SINGLE ACCOUNT MODAL ---------------- */}
      {addAccModal && (
        <Modal title="Add Student Fee Account" onClose={() => setAddAccModal(false)}>
          <form onSubmit={handleAddAccount} className="space-y-3.5">
            {formError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-bold rounded-xl break-words">
                {formError}
              </div>
            )}

            <div>
              <label className={labelClass}>Student</label>
              <select
                value={addAccForm.student}
                onChange={(e) =>
                  setAddAccForm({ student: e.target.value, fee_structure: '' })
                }
                className={inputClass}
                required
              >
                <option value="">Select student...</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.admission_number} — {studentName(s)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Fee structure</label>
              <select
                value={addAccForm.fee_structure}
                onChange={(e) => setAddAccForm({ ...addAccForm, fee_structure: e.target.value })}
                className={inputClass}
                required
              >
                <option value="">Select fee structure...</option>
                {structureChoices.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.classroom_name} — {st.term} (KES {formatKes(st.total_billed)})
                  </option>
                ))}
              </select>
              {addAccForm.student && structureChoices.length === 0 && (
                <p className="text-[11px] text-amber-700 mt-1">
                  No fee structure exists for this student&apos;s class yet. Create one first.
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddAccModal(false)}
                className="px-4 py-2.5 text-xs font-bold rounded-xl bg-gray-200 text-gray-700 hover:bg-gray-300 cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" disabled={saving} className={addBtnClass}>
                {saving ? 'Saving...' : 'Create Account'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------------- ARREARS / BURSARY MODAL ---------------- */}
      {adjustAccount && (
        <Modal
          title={`Adjust: ${adjustAccount.student_name}`}
          onClose={() => setAdjustAccount(null)}
        >
          <form onSubmit={handleAdjustSubmit} className="space-y-3.5">
            <p className="text-[11px] text-[#10002b]/70">
              {adjustAccount.term} · Payable today:{' '}
              <strong>KES {formatKes(adjustAccount.total_payable)}</strong>
            </p>

            {formError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-bold rounded-xl break-words">
                {formError}
              </div>
            )}

            <div>
              <label className={labelClass}>Arrears carried forward (KES)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={adjustForm.arrears_carried_forward}
                onChange={(e) =>
                  setAdjustForm({ ...adjustForm, arrears_carried_forward: e.target.value })
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Bursary / discount (KES)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={adjustForm.discount_or_bursary}
                onChange={(e) =>
                  setAdjustForm({ ...adjustForm, discount_or_bursary: e.target.value })
                }
                className={inputClass}
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustAccount(null)}
                className="px-4 py-2.5 text-xs font-bold rounded-xl bg-gray-200 text-gray-700 hover:bg-gray-300 cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" disabled={saving} className={addBtnClass}>
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}