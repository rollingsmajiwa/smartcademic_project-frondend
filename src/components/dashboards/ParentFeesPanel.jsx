import { useEffect, useMemo, useRef, useState } from "react";
import { fetchParentPaymentStatus, payParentFee } from "./parentPortal";
import { printReceipt } from "./receipt";
import Pagination, { usePagination } from "./Pagination";

const POLL_EVERY_MS = 4000;
const POLL_GIVE_UP_MS = 120000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function formatKes(value) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return "0.00";
  return num.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// Round up to the next whole shilling: STK push does not accept cents.
const wholeShillings = (balance) => {
  const bal = Number(balance ?? 0);
  return bal > 0 ? String(Math.ceil(bal)) : "";
};

export default function FeesPanel({
  token,
  child,
  parentProfile,
  feesData,
  controlClass,
  onPaymentInitiated, // refreshes the fee data in the parent component
}) {
  // Memoized so effects only run when the data actually changes.
  const accounts = useMemo(() => feesData?.fee_accounts || [], [feesData]);
  const accountsKey = accounts.map((a) => `${a.id}:${a.balance}`).join("|");

  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [phone, setPhone] = useState(parentProfile?.phone_number || "");
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [payMessage, setPayMessage] = useState("");
  const [payError, setPayError] = useState("");
  const [tracking, setTracking] = useState(null); // { id, state, message, reference }

  const sendingRef = useRef(false); // blocks double-clicks
  const amountTouchedRef = useRef(false); // do not overwrite what the parent typed
  const pollSessionRef = useRef({ cancelled: false });

  // Stop polling when the panel is closed.
  useEffect(
    () => () => {
      pollSessionRef.current.cancelled = true;
    },
    []
  );

  useEffect(() => {
    if (parentProfile?.phone_number && !phone) {
      setPhone(parentProfile.phone_number);
    }
  }, [parentProfile?.phone_number, phone]);

  // Keep the selected account valid. Only the data (not every refresh) can change the amount,
  // and never after the parent has typed their own amount.
  useEffect(() => {
    if (!accounts.length) {
      setSelectedAccountId("");
      setAmount("");
      return;
    }
    const current =
      accounts.find((a) => String(a.id) === String(selectedAccountId)) || accounts[0];
    setSelectedAccountId(String(current.id));
    if (!amountTouchedRef.current) {
      setAmount(wholeShillings(current.balance));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountsKey]);

  const activeAccount =
    accounts.find((a) => String(a.id) === String(selectedAccountId)) ||
    accounts[0] ||
    null;

  const payments = useMemo(
    () => activeAccount?.payments || [],
    [activeAccount]
  );
  const pager = usePagination(payments, 5);

  function handleAccountChange(e) {
    const id = e.target.value;
    setSelectedAccountId(id);
    const acc = accounts.find((a) => String(a.id) === String(id));
    amountTouchedRef.current = false;
    setAmount(wholeShillings(acc?.balance));
    pager.setPage(1);
  }

  async function trackPayment(paymentId) {
    pollSessionRef.current.cancelled = true; // stop any earlier tracking
    const session = { cancelled: false };
    pollSessionRef.current = session;

    setTracking({
      id: paymentId,
      state: "waiting",
      message: "Check your phone and enter your M-Pesa PIN. Waiting for confirmation...",
    });

    const startedAt = Date.now();
    while (!session.cancelled && Date.now() - startedAt < POLL_GIVE_UP_MS) {
      await sleep(POLL_EVERY_MS);
      if (session.cancelled) return;
      try {
        const status = await fetchParentPaymentStatus(token, paymentId);
        if (status.status === "COMPLETED") {
          setTracking({
            id: paymentId,
            state: "completed",
            message: `Payment received. Receipt: ${status.reference_code}`,
          });
          amountTouchedRef.current = false;
          if (typeof onPaymentInitiated === "function") await onPaymentInitiated();
          return;
        }
        if (status.status === "FAILED") {
          setTracking({
            id: paymentId,
            state: "failed",
            message: status.reason || status.message || "The payment was not completed.",
          });
          if (typeof onPaymentInitiated === "function") await onPaymentInitiated();
          return;
        }
      } catch {
        // Network blip: keep trying until the time limit.
      }
    }
    if (!session.cancelled) {
      setTracking({
        id: paymentId,
        state: "timeout",
        message:
          "We have not received a confirmation yet. Check Payment History below, or try again.",
      });
    }
  }

  async function handlePaySubmit(e) {
    e.preventDefault();
    if (!child || !activeAccount || sendingRef.current) return;
    sendingRef.current = true;

    setSubmitting(true);
    setPayMessage("");
    setPayError("");
    setTracking(null);

    try {
      const res = await payParentFee(token, {
        child_id: child.id,
        fee_account_id: activeAccount.id,
        amount,
        phone_number: phone.trim(),
      });
      setPayMessage(
        res.message ||
          "M-Pesa prompt sent. Complete payment on your phone to update balance."
      );
      if (typeof onPaymentInitiated === "function") {
        await onPaymentInitiated();
      }
      if (res.payment?.id) {
        trackPayment(res.payment.id);
      }
    } catch (err) {
      setPayError(err.message || "Unable to initiate M-Pesa payment.");
    } finally {
      sendingRef.current = false;
      setSubmitting(false);
    }
  }

  // ---- Payment history actions ----
  async function checkStatus(pmt) {
    try {
      const status = await fetchParentPaymentStatus(token, pmt.id);
      setPayError("");
      setPayMessage(status.reason ? `${status.message} ${status.reason}` : status.message);
      if (typeof onPaymentInitiated === "function") await onPaymentInitiated();
    } catch (err) {
      setPayError(err.message || "Could not check the payment status.");
    }
  }

  function retryPayment(pmt) {
    const owing = Number(activeAccount?.balance ?? 0);
    const wanted = Math.min(Number(pmt.amount), Math.ceil(owing));
    amountTouchedRef.current = true;
    setAmount(wanted > 0 ? String(wanted) : "");
    if (pmt.payer_phone) setPhone(pmt.payer_phone);
    setTracking(null);
    setPayError("");
    setPayMessage("Amount restored. Press Send M-Pesa Prompt to try again.");
    document.getElementById("mpesa-amount")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function receiptFor(pmt) {
    printReceipt({
      reference: pmt.reference_code,
      amount: pmt.amount,
      method: pmt.method_display || pmt.method,
      paidAt: pmt.paid_at,
      phone: pmt.payer_phone,
      studentName: child?.full_name,
      admissionNumber: child?.admission_number,
      className: activeAccount?.classroom_name || child?.classroom_name,
      term: activeAccount?.term,
      balance: activeAccount?.balance,
      paidBy: parentProfile?.full_name,
    });
  }

  if (!feesData || accounts.length === 0 || !activeAccount) {
    return (
      <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff] text-sm font-medium text-[#10002b]/75">
        No fee account or fee structure is assigned for{" "}
        <strong>{child?.full_name || "this student"}</strong> yet.
      </div>
    );
  }

  const summary = feesData.summary || {
    total_payable: activeAccount.total_payable,
    total_paid: activeAccount.total_paid,
    total_balance: activeAccount.balance,
  };
  const balanceNum = Number(activeAccount.balance ?? 0);
  const summaryBalance = Number(summary.total_balance ?? 0);
  const fullyPaid = balanceNum <= 0;

  const trackingStyle =
    tracking?.state === "completed"
      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
      : tracking?.state === "failed"
      ? "border-red-300 bg-red-50 text-red-700"
      : tracking?.state === "timeout"
      ? "border-amber-300 bg-amber-50 text-amber-800"
      : "border-[#c77dff]/60 bg-white text-[#10002b]";

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff]">
          <p className="text-xs font-bold uppercase text-[#5a189a]">Total Payable</p>
          <p className="text-xl font-bold text-[#10002b] mt-1">
            KES {formatKes(summary.total_payable)}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff]">
          <p className="text-xs font-bold uppercase text-[#5a189a]">Total Paid</p>
          <p className="text-xl font-bold text-emerald-700 mt-1">
            KES {formatKes(summary.total_paid)}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff]">
          <p className="text-xs font-bold uppercase text-[#5a189a]">
            {summaryBalance < 0 ? "Credit (Overpaid)" : "Outstanding Balance"}
          </p>
          <p
            className={`text-xl font-bold mt-1 ${
              summaryBalance > 0 ? "text-red-700" : "text-emerald-700"
            }`}
          >
            KES {formatKes(Math.abs(summaryBalance))}
          </p>
        </div>
      </div>

      {/* Fee Breakdown + M-Pesa Payment Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-4 rounded-xl border border-[#c77dff]/60 bg-white space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#10002b]">
              Fee Breakdown ({activeAccount.term} ·{" "}
              {activeAccount.classroom_name || child?.classroom_name || "Class"})
            </h2>
            {accounts.length > 1 && (
              <select
                value={selectedAccountId}
                onChange={handleAccountChange}
                aria-label="Select fee term account"
                className={controlClass}
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.term} (Bal: KES {formatKes(acc.balance)})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#c77dff]/40">
            <table className="w-full text-left text-sm text-[#10002b]">
              <tbody>
                <tr className="border-b border-[#c77dff]/20">
                  <td className="p-2.5">Tuition Fee</td>
                  <td className="p-2.5 text-right font-medium">
                    KES {formatKes(activeAccount.tuition_fee)}
                  </td>
                </tr>
                <tr className="border-b border-[#c77dff]/20">
                  <td className="p-2.5">Activity Fee</td>
                  <td className="p-2.5 text-right font-medium">
                    KES {formatKes(activeAccount.activity_fee)}
                  </td>
                </tr>
                <tr className="border-b border-[#c77dff]/20">
                  <td className="p-2.5">Lunch Program</td>
                  <td className="p-2.5 text-right font-medium">
                    KES {formatKes(activeAccount.lunch_fee)}
                  </td>
                </tr>
                <tr className="border-b border-[#c77dff]/20">
                  <td className="p-2.5">Transport</td>
                  <td className="p-2.5 text-right font-medium">
                    KES {formatKes(activeAccount.transport_fee)}
                  </td>
                </tr>
                {Number(activeAccount.arrears_carried_forward) > 0 && (
                  <tr className="border-b border-[#c77dff]/20">
                    <td className="p-2.5">Arrears Carried Forward</td>
                    <td className="p-2.5 text-right font-semibold text-red-700">
                      KES {formatKes(activeAccount.arrears_carried_forward)}
                    </td>
                  </tr>
                )}
                {Number(activeAccount.discount_or_bursary) > 0 && (
                  <tr className="border-b border-[#c77dff]/20">
                    <td className="p-2.5">Bursary / Discount</td>
                    <td className="p-2.5 text-right font-semibold text-emerald-700">
                      - KES {formatKes(activeAccount.discount_or_bursary)}
                    </td>
                  </tr>
                )}
                <tr className="bg-[#faf5ff] font-bold">
                  <td className="p-2.5">Term Total Payable</td>
                  <td className="p-2.5 text-right text-[#5a189a]">
                    KES {formatKes(activeAccount.total_payable)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {activeAccount.due_date && (
            <p className="text-xs font-medium text-[#10002b]/75">
              Payment Due Date: <strong>{activeAccount.due_date}</strong>
            </p>
          )}
        </div>

        <div className="lg:col-span-5 p-4 rounded-xl border border-[#c77dff]/60 bg-[#faf5ff] space-y-3">
          <h2 className="text-sm font-bold text-[#10002b]">Pay via M-Pesa (STK Push)</h2>
          <p className="text-xs text-[#10002b]/80">
            Account Reference:{" "}
            <strong className="text-[#5a189a]">{child?.admission_number}</strong> · Term
            Balance:{" "}
            <strong className={balanceNum > 0 ? "text-red-700" : "text-emerald-700"}>
              {balanceNum < 0
                ? `Credit KES ${formatKes(Math.abs(balanceNum))}`
                : `KES ${formatKes(balanceNum)}`}
            </strong>
          </p>

          {fullyPaid ? (
            <p className="text-xs font-semibold text-emerald-700">
              This term is fully paid. Thank you!
            </p>
          ) : (
            <form onSubmit={handlePaySubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="mpesa-phone"
                  className="block text-xs font-bold text-[#10002b] mb-1"
                >
                  M-Pesa Phone Number
                </label>
                <input
                  id="mpesa-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 0712345678 or 254712345678"
                  className={`${controlClass} w-full`}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="mpesa-amount"
                  className="block text-xs font-bold text-[#10002b] mb-1"
                >
                  Amount (KES)
                </label>
                <input
                  id="mpesa-amount"
                  type="number"
                  min="1"
                  step="1"
                  value={amount}
                  onChange={(e) => {
                    amountTouchedRef.current = true;
                    setAmount(e.target.value);
                  }}
                  placeholder="e.g. 5000"
                  className={`${controlClass} w-full`}
                  required
                />
              </div>

              {payError && (
                <p className="text-xs font-semibold text-red-700">{payError}</p>
              )}
              {payMessage && !payError && (
                <p className="text-xs font-semibold text-emerald-700">{payMessage}</p>
              )}

              {tracking && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold ${trackingStyle}`}
                  role="status"
                >
                  {tracking.state === "waiting" && (
                    <span className="inline-block mr-2 animate-pulse">●</span>
                  )}
                  {tracking.message}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || tracking?.state === "waiting"}
                className="w-full px-4 py-2 rounded-xl bg-[#7b2cbf] text-white text-xs font-bold hover:bg-[#5a189a] disabled:opacity-60 cursor-pointer"
              >
                {submitting
                  ? "Sending Prompt..."
                  : tracking?.state === "waiting"
                  ? "Waiting for your PIN..."
                  : "Send M-Pesa Prompt"}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Payment History Table */}
      <section className="p-4 rounded-xl border border-[#c77dff]/60 bg-white space-y-3">
        <h2 className="text-sm font-bold text-[#10002b]">
          Payment History ({activeAccount.term})
        </h2>

        {!payments.length ? (
          <p className="text-xs font-medium text-[#10002b]/75">
            No payments recorded for this fee account yet.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-[#c77dff]/40">
              <table className="w-full text-left text-sm text-[#10002b]">
                <thead className="bg-[#faf5ff] border-b border-[#c77dff]/60 text-xs font-bold text-[#10002b]">
                  <tr>
                    <th className="p-3">Reference</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Phone</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.pageItems.map((pmt) => (
                    <tr
                      key={pmt.id}
                      className="border-b border-[#c77dff]/20 last:border-b-0 hover:bg-[#faf5ff]/60"
                    >
                      <td className="p-3 font-mono text-xs font-semibold">
                        {pmt.reference_code}
                      </td>
                      <td className="p-3">{pmt.method_display || pmt.method}</td>
                      <td className="p-3">{pmt.payer_phone || "-"}</td>
                      <td className="p-3 font-bold text-[#5a189a]">
                        KES {formatKes(pmt.amount)}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            pmt.status === "COMPLETED"
                              ? "bg-emerald-100 text-emerald-800"
                              : pmt.status === "PENDING"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {pmt.status_display || pmt.status}
                        </span>
                      </td>
                      <td className="p-3 text-xs">
                        {pmt.paid_at ? new Date(pmt.paid_at).toLocaleString() : "-"}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {pmt.status === "COMPLETED" && (
                          <button
                            type="button"
                            onClick={() => receiptFor(pmt)}
                            className="px-2.5 py-1 rounded-lg bg-[#7b2cbf] text-white text-xs font-bold hover:bg-[#5a189a] cursor-pointer"
                          >
                            Receipt
                          </button>
                        )}
                        {pmt.status === "PENDING" && (
                          <button
                            type="button"
                            onClick={() => checkStatus(pmt)}
                            className="px-2.5 py-1 rounded-lg border border-[#c77dff] bg-[#faf5ff] text-[#5a189a] text-xs font-bold hover:bg-[#f3e8ff] cursor-pointer"
                          >
                            Check status
                          </button>
                        )}
                        {pmt.status === "FAILED" && !fullyPaid && (
                          <button
                            type="button"
                            onClick={() => retryPayment(pmt)}
                            className="px-2.5 py-1 rounded-lg border border-red-300 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100 cursor-pointer"
                          >
                            Retry
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination pager={pager} unit="Payments" />
          </div>
        )}
      </section>
    </div>
  );
}