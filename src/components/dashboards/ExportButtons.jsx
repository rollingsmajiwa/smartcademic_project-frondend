import React, { useState } from "react";

const buttonStyle = {
  padding: "8px 13px",
  borderRadius: 9,
  border: "1px solid #cbd5e1",
  background: "#f8fafc",
  color: "#1e1b4b",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
};

/**
 * base:   URL of the item, e.g. ".../tools/records-of-work"
 * params: values sent as the query string
 */
export default function ExportButtons({ base, params = {}, name, showPrint = true }) {
  const [busy, setBusy] = useState(false);

  async function run(print) {
    // The tab must be opened during the click, or the browser blocks it
    const tab = print ? window.open("", "_blank") : null;
    if (print && !tab) {
      alert("Allow pop-ups to print.");
      return;
    }
    setBusy(true);
    try {
      const query = new URLSearchParams(
        Object.entries(params).filter(([, v]) => v !== "" && v != null)
      );
      const token =
        localStorage.getItem("access_token") || localStorage.getItem("access") || "";
      const res = await fetch(`${base}/export-pdf/?${query}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const url = URL.createObjectURL(await res.blob());
      if (print) {
        tab.location.href = url; // print from the PDF viewer (Ctrl+P)
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = `${name}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      if (tab) tab.close();
      alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" style={buttonStyle} disabled={busy} onClick={() => run(false)}>
        {busy ? "Working..." : "Export PDF"}
      </button>
      {showPrint && (
        <button type="button" style={buttonStyle} disabled={busy} onClick={() => run(true)}>
          Print
        </button>
      )}
    </>
  );
}
