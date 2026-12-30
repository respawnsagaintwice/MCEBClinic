import { api } from "../api";

const formatTimeIST = (iso) => {
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return "";
  }
};

const maskPhone = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= 4 ? `••••${digits.slice(-4)}` : "—";
};

export default function BillsList({ pin, bills, onStatus }) {
  const openProof = (fileKey) => {
    api
      .getViewUrl(pin, fileKey)
      .then((d) => window.open(d.viewUrl, "_blank"))
      .catch((e) => onStatus(e.message));
  };

  return (
    <div className="card no-print">
      <h3 style={{ marginTop: 0 }}>Recent Bills Today (Last 20)</h3>
      {!bills || bills.length === 0 ? (
        <div style={{ fontSize: 13, color: "#6a807a" }}>
          No bills recorded yet today. Save one above to see it appear here.
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Time / ID</th>
                <th>Patient</th>
                <th>Items</th>
                <th>Mode</th>
                <th>Amount</th>
                <th>Consent</th>
              </tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.billId}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{formatTimeIST(b.createdAt)}</div>
                    <div style={{ fontSize: 11, color: "#6a807a" }}>{b.billId}</div>
                  </td>
                  <td>
                    <div>{b.patientName || "Walk-in Patient"}</div>
                    <div style={{ fontSize: 11, color: "#6a807a" }}>{maskPhone(b.phone)}</div>
                  </td>
                  <td style={{ fontSize: 12, color: "#4e6b64" }}>
                    {(b.items || []).map((i) => `${i.en} ×${i.qty}`).join(", ")}
                  </td>
                  <td>
                    <span className={`badge ${b.mode === "UPI" ? "badge-upi" : "badge-cash"}`}>
                      {b.mode}
                    </span>
                  </td>
                  <td>
                    <strong>₹{b.total}</strong>
                  </td>
                  <td>
                    {b.consentKey ? (
                      <button
                        className="btn btn-outline"
                        style={{ padding: "4px 8px", fontSize: 12 }}
                        onClick={() => openProof(b.consentKey)}
                      >
                        Proof PDF
                      </button>
                    ) : (
                      <span style={{ fontSize: 12, color: "#6a807a" }}>—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
