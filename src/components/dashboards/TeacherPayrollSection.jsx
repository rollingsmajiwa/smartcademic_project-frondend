import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import Pagination, { usePagination } from './Pagination';

const API_ORIGIN =
  import.meta.env.VITE_API_URL || 'https://smartcademic-project.onrender.com';

const PAYMENT_METHODS = ['M-Pesa', 'Bank Transfer', 'Cash'];

const CONTROL_CLASS =
  'rounded-xl border border-[#c77dff]/60 bg-white px-3 py-2 text-xs font-medium text-[#10002b] focus:border-[#7b2cbf] focus:outline-none focus:ring-2 focus:ring-[#c77dff]/40';

const formatKes = (value) => {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '0.00';
  return num.toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const isBomTeacher = (record) => {
  if (!record) return false;
  const rawType = String(
    record.compensation_type ||
      record.teacher_type ||
      record.employment_type ||
      record.payroll_type ||
      ''
  )
    .trim()
    .toLowerCase();
  if (rawType === 'tsc' || rawType === 'government' || rawType === 'regular') {
    return false;
  }
  return true;
};

const getTeacherFullName = (teacher) => {
  if (!teacher) return 'BoM Teacher';
  const combined = [
    teacher.first_name || teacher.user?.first_name,
    teacher.surname,
    teacher.last_name || teacher.user?.last_name,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
  return combined || teacher.username || teacher.user?.username || `Teacher #${teacher.id}`;
};

const EMPTY_PAY_FORM = {
  teacherId: '',
  amount: '',
  payPeriod: new Date().toISOString().slice(0, 7),
  paymentMethod: 'M-Pesa',
  referenceCode: '',
  notes: '',
};

export default function TeacherPayrollSection({
  teachers = [],
  payments: initialPayments = [],
  token = '',
  paymentsEndpoint = `${API_ORIGIN}/api/admin/teachers/payments/`,
  payEndpointBase = `${API_ORIGIN}/api/admin/teachers/`,
  onPaymentRecorded,
}) {
  const mountedRef = useRef(true);
  const abortRef = useRef(null);
  const syncedInitialRef = useRef(false);

  const [payments, setPayments] = useState(() =>
    Array.isArray(initialPayments) ? initialPayments : []
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [payForm, setPayForm] = useState(EMPTY_PAY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, []);

  useEffect(() => {
    if (
      !syncedInitialRef.current &&
      Array.isArray(initialPayments) &&
      initialPayments.length > 0
    ) {
      syncedInitialRef.current = true;
      setPayments(initialPayments);
    }
  }, [initialPayments]);

  const safeTeachers = useMemo(
    () => (Array.isArray(teachers) ? teachers : []),
    [teachers]
  );

  const bomTeachers = useMemo(
    () => safeTeachers.filter((t) => isBomTeacher(t)),
    [safeTeachers]
  );

  const bomTeacherMap = useMemo(() => {
    const map = {};
    bomTeachers.forEach((t) => {
      if (t && t.id != null) {
        map[String(t.id)] = t;
      }
    });
    return map;
  }, [bomTeachers]);

  const loadPayments = useCallback(async () => {
    if (!token) return;

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    if (mountedRef.current) {
      setLoading(true);
      setError('');
    }

    try {
      const res = await axios.get(paymentsEndpoint, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      const list = Array.isArray(res.data)
        ? res.data
        : res.data?.payments || res.data?.results || [];
      setPayments(list);
    } catch (err) {
      if (axios.isCancel(err) || err?.name === 'CanceledError' || !mountedRef.current) {
        return;
      }
      if (err.response?.status !== 404) {
        setError(
          err.response?.data?.detail ||
            err.response?.data?.message ||
            'Could not load BoM teacher payment history.'
        );
      }
    } finally {
      if (mountedRef.current && !controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [paymentsEndpoint, token]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const bomPayments = useMemo(() => {
    const hasExplicitBomTeachers = safeTeachers.some(
      (t) => t.compensation_type || t.teacher_type || t.employment_type
    );

    const safePayments = Array.isArray(payments) ? payments : [];

    return safePayments
      .filter((p) => {
        if (!p) return false;
        const tId =
          p.teacher_id ?? (typeof p.teacher === 'object' ? p.teacher?.id : p.teacher);
        const linkedBom = tId != null ? bomTeacherMap[String(tId)] : null;
        if (!hasExplicitBomTeachers) {
          return isBomTeacher(p);
        }
        return Boolean(linkedBom) && isBomTeacher(p);
      })
      .map((p) => {
        const tId =
          p.teacher_id ?? (typeof p.teacher === 'object' ? p.teacher?.id : p.teacher);
        const linkedTeacher = tId != null ? bomTeacherMap[String(tId)] || {} : {};

        return {
          ...p,
          teacher_id: tId,
          teacher_name:
            p.teacher_name ||
            (typeof p.teacher === 'object' ? getTeacherFullName(p.teacher) : '') ||
            (linkedTeacher.id
              ? getTeacherFullName(linkedTeacher)
              : `BoM Teacher #${tId || ''}`),
          tsc_number: p.tsc_number || linkedTeacher.tsc_number || '',
        };
      });
  }, [payments, bomTeacherMap, safeTeachers]);

  const totalBomPaid = useMemo(
    () => bomPayments.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [bomPayments]
  );

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bomPayments;
    return bomPayments.filter(
      (item) =>
        String(item.teacher_name || '').toLowerCase().includes(q) ||
        String(item.tsc_number || '').toLowerCase().includes(q) ||
        String(item.reference_code || '').toLowerCase().includes(q) ||
        String(item.pay_period || '').toLowerCase().includes(q) ||
        String(item.notes || '').toLowerCase().includes(q)
    );
  }, [bomPayments, search]);

  const pager = usePagination(filteredPayments, 8);

  function openPayModal(preselectedTeacher = null) {
    const chosen = preselectedTeacher || bomTeachers[0] || null;
    setPayForm({
      teacherId: chosen ? String(chosen.id) : '',
      amount: chosen?.monthly_pay ? String(Number(chosen.monthly_pay)) : '',
      payPeriod: new Date().toISOString().slice(0, 7),
      paymentMethod: 'M-Pesa',
      referenceCode: '',
      notes: chosen ? `BoM payroll - ${getTeacherFullName(chosen)}` : '',
    });
    setFormError('');
    setModalOpen(true);
  }

  function handleTeacherSelect(nextTeacherId) {
    const found = bomTeacherMap[String(nextTeacherId)];
    setPayForm((prev) => ({
      ...prev,
      teacherId: nextTeacherId,
      amount: found?.monthly_pay ? String(Number(found.monthly_pay)) : prev.amount,
    }));
  }

  async function handleRecordPayment(e) {
    e.preventDefault();
    setFormError('');
    setNotice('');

    if (!payForm.teacherId) {
      setFormError('Select a BoM teacher before recording payment.');
      return;
    }
    if (!payForm.amount || Number(payForm.amount) <= 0) {
      setFormError('Enter a valid payment amount greater than zero.');
      return;
    }
    if (!payForm.payPeriod.trim()) {
      setFormError('Pay period is required (e.g. 2026-12).');
      return;
    }

    setSubmitting(true);
    const chosenTeacher = bomTeacherMap[String(payForm.teacherId)];
    const endpoint = `${payEndpointBase}${payForm.teacherId}/pay/`;
    const payload = {
      amount: Number(payForm.amount),
      pay_period: payForm.payPeriod.trim(),
      compensation_type: 'BoM',
      payment_method: payForm.paymentMethod,
      reference_code: payForm.referenceCode.trim(),
      notes: payForm.notes.trim(),
    };

    try {
      const res = await axios.post(endpoint, payload, {
        headers: {
          Authorization: token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json',
        },
      });
      if (!mountedRef.current) return;

      const createdRecord = res.data?.payment || {
        id: res.data?.id || Date.now(),
        teacher_id: payForm.teacherId,
        teacher_name: chosenTeacher
          ? getTeacherFullName(chosenTeacher)
          : `BoM Teacher #${payForm.teacherId}`,
        tsc_number: chosenTeacher?.tsc_number || '',
        ...payload,
        reference_code:
          res.data?.reference_code ||
          payload.reference_code ||
          `BOM-${Date.now().toString().slice(-6)}`,
      };

      setPayments((prev) => [createdRecord, ...prev]);
      setNotice(
        `Recorded KES ${formatKes(payload.amount)} for ${createdRecord.teacher_name}.`
      );
      setModalOpen(false);
      if (typeof onPaymentRecorded === 'function') {
        onPaymentRecorded(createdRecord);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setFormError(
        err.response?.data?.detail ||
          err.response?.data?.message ||
          err.response?.data?.error ||
          'Failed to record BoM teacher payment.'
      );
    } finally {
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  }

  return (
    <div className="space-y-5 text-[#10002b]">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-[#c77dff]/60 bg-[#faf5ff]">
        <div>
          <h3 className="text-base font-extrabold text-[#10002b]">BoM Teacher Payroll</h3>
          <p className="text-xs text-[#10002b]/75 mt-0.5">
            Payroll and payout history for Board of Management (BoM) teachers only.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadPayments}
            className="px-3.5 py-2 rounded-xl border border-[#c77dff]/60 bg-white text-xs font-bold text-[#5a189a] hover:bg-[#f3e8ff] cursor-pointer"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={() => openPayModal(null)}
            className="px-4 py-2 rounded-xl bg-[#10002b] text-white text-xs font-bold hover:bg-[#c77dff] hover:text-[#10002b] transition-all cursor-pointer"
          >
            + Pay BoM Teacher
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-white">
          <p className="text-[11px] font-bold uppercase text-[#5a189a]">
            BoM Teachers on Payroll
          </p>
          <p className="text-xl font-extrabold text-[#10002b] mt-1">{bomTeachers.length}</p>
        </div>

        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-white">
          <p className="text-[11px] font-bold uppercase text-emerald-800">Total BoM Paid</p>
          <p className="text-xl font-extrabold text-emerald-700 mt-1">
            KES {formatKes(totalBomPaid)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-bold text-[#5a189a]">
          Showing {filteredPayments.length} BoM payment record(s)
        </span>

        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            pager.setPage(1);
          }}
          placeholder="Search BoM teacher, period, or reference..."
          aria-label="Search BoM teacher payments"
          className={`${CONTROL_CLASS} w-full sm:w-64`}
        />
      </div>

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

      {loading ? (
        <div className="p-6 rounded-xl border border-[#c77dff]/60 bg-white text-xs font-medium text-[#10002b]/75">
          Loading BoM payment records...
        </div>
      ) : filteredPayments.length === 0 ? (
        <div className="p-6 rounded-xl border border-[#c77dff]/60 bg-white text-xs font-medium text-[#10002b]/75">
          No BoM teacher payments recorded yet.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-2xl border border-[#c77dff]/60 bg-white">
            <table className="w-full text-left text-xs min-w-[700px]">
              <thead className="bg-[#10002b] text-white uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3.5">Reference</th>
                  <th className="p-3.5">BoM Teacher</th>
                  <th className="p-3.5">Period</th>
                  <th className="p-3.5">Method</th>
                  <th className="p-3.5">Amount</th>
                  <th className="p-3.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#c77dff]/30">
                {pager.pageItems.map((row, idx) => (
                  <tr key={row.id || idx} className="hover:bg-[#faf5ff]/70">
                    <td className="p-3.5 font-mono font-bold whitespace-nowrap">
                      {row.reference_code || '-'}
                    </td>
                    <td className="p-3.5 font-bold">{row.teacher_name}</td>
                    <td className="p-3.5 font-mono whitespace-nowrap">
                      {row.pay_period || '-'}
                    </td>
                    <td className="p-3.5 whitespace-nowrap">{row.payment_method || '-'}</td>
                    <td className="p-3.5 font-extrabold text-emerald-700 whitespace-nowrap">
                      KES {formatKes(row.amount)}
                    </td>
                    <td className="p-3.5">{row.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination pager={pager} unit="Payments" />
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#10002b]/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Pay BoM teacher"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#c77dff] bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#c77dff]/30 pb-3">
              <div>
                <h4 className="text-base font-extrabold text-[#10002b]">Pay BoM Teacher</h4>
                <p className="text-[11px] text-[#10002b]/70 mt-0.5">
                  Record a Board of Management teacher payout
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-xs font-bold text-[#5a189a] hover:underline cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">BoM Teacher *</label>
                <select
                  value={payForm.teacherId}
                  onChange={(e) => handleTeacherSelect(e.target.value)}
                  className={`${CONTROL_CLASS} w-full`}
                  required
                >
                  <option value="">Select a BoM teacher...</option>
                  {bomTeachers.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {getTeacherFullName(t)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Pay Period *</label>
                  <input
                    type="text"
                    value={payForm.payPeriod}
                    onChange={(e) =>
                      setPayForm((prev) => ({ ...prev, payPeriod: e.target.value }))
                    }
                    placeholder="e.g. 2026-12"
                    className={`${CONTROL_CLASS} w-full`}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Amount (KES) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={payForm.amount}
                    onChange={(e) => setPayForm((prev) => ({ ...prev, amount: e.target.value }))}
                    placeholder="e.g. 25000"
                    className={`${CONTROL_CLASS} w-full`}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Payment Method</label>
                <select
                  value={payForm.paymentMethod}
                  onChange={(e) =>
                    setPayForm((prev) => ({ ...prev, paymentMethod: e.target.value }))
                  }
                  className={`${CONTROL_CLASS} w-full`}
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {method}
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
                  value={payForm.referenceCode}
                  onChange={(e) =>
                    setPayForm((prev) => ({ ...prev, referenceCode: e.target.value }))
                  }
                  placeholder="Auto-generated if left blank"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Notes</label>
                <input
                  type="text"
                  value={payForm.notes}
                  onChange={(e) => setPayForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="e.g. December BoM stipend"
                  className={`${CONTROL_CLASS} w-full`}
                />
              </div>

              {formError && (
                <p className="text-xs font-semibold text-red-700">{formError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff] text-xs font-bold text-[#10002b] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}