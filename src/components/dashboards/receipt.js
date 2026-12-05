// Printable fee receipt. Opens a clean page and the browser's print dialog,
// where the user can print or choose "Save as PDF". No library needed.

const SCHOOL_NAME = 'SmartAcademic';

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const kes = (v) =>
  `KES ${Number(v || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/**
 * receipt = {
 *   reference, amount, method, paidAt, phone,
 *   studentName, admissionNumber, className, term,
 *   balance (number|string|null), paidBy
 * }
 */
export function printReceipt(receipt) {
  const win = window.open('', '_blank', 'width=760,height=920');
  if (!win) {
    window.alert('Please allow pop-ups for this site to print the receipt.');
    return;
  }

  const paidAt = receipt.paidAt ? new Date(receipt.paidAt).toLocaleString() : '-';
  const hasBalance = receipt.balance !== null && receipt.balance !== undefined && receipt.balance !== '';
  const balanceNum = Number(receipt.balance);
  const balanceLine = !hasBalance
    ? ''
    : balanceNum <= 0
    ? '<div class="row"><span>Balance after payment</span><strong class="ok">Fully paid</strong></div>'
    : `<div class="row"><span>Balance after payment</span><strong>${esc(kes(balanceNum))}</strong></div>`;

  const rows = [
    ['Student', receipt.studentName],
    ['Admission No.', receipt.admissionNumber],
    ['Class', receipt.className || '-'],
    ['Term', receipt.term],
    ['Payment method', receipt.method],
    ['Phone', receipt.phone || '-'],
    ['Paid by', receipt.paidBy || '-'],
    ['Date', paidAt],
  ]
    .map(([label, value]) => `<div class="row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`)
    .join('');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Receipt ${esc(receipt.reference)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #10002b; margin: 0; padding: 32px; }
  .receipt { max-width: 640px; margin: 0 auto; border: 2px solid #10002b; border-radius: 14px; padding: 28px; }
  .head { text-align: center; border-bottom: 2px dashed #c77dff; padding-bottom: 16px; margin-bottom: 18px; }
  .school { font-size: 26px; font-weight: 800; letter-spacing: .5px; }
  .title { font-size: 12px; font-weight: 700; letter-spacing: 3px; text-transform: uppercase; color: #5a189a; margin-top: 4px; }
  .ref { font-family: "Courier New", monospace; font-size: 14px; margin-top: 10px; }
  .amount { text-align: center; margin: 18px 0; padding: 14px; background: #faf5ff; border-radius: 10px; }
  .amount small { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; color: #5a189a; }
  .amount strong { font-size: 30px; }
  .row { display: flex; justify-content: space-between; gap: 16px; padding: 8px 0; border-bottom: 1px solid #eee; font-size: 14px; }
  .row span { color: #555; }
  .ok { color: #047857; }
  .foot { text-align: center; margin-top: 22px; font-size: 12px; color: #666; }
  .stamp { display: inline-block; margin-top: 10px; padding: 4px 14px; border: 2px solid #047857; color: #047857; border-radius: 6px; font-weight: 800; letter-spacing: 3px; transform: rotate(-4deg); }
  @media print { body { padding: 0; } .receipt { border-radius: 0; } }
</style>
</head>
<body>
  <div class="receipt">
    <div class="head">
      <div class="school">${esc(SCHOOL_NAME)}</div>
      <div class="title">Fee Payment Receipt</div>
      <div class="ref">Receipt No: ${esc(receipt.reference)}</div>
    </div>
    <div class="amount"><small>Amount received</small><strong>${esc(kes(receipt.amount))}</strong></div>
    ${rows}
    ${balanceLine}
    <div class="foot">
      <div class="stamp">PAID</div>
      <p>This is a computer-generated receipt and is valid without a signature.</p>
    </div>
  </div>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}