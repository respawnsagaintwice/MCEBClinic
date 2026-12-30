import { useState } from "react";
import { api } from "../api";

const EMPTY_FORM = { id: "", category: "OPD", en: "", mr: "", hi: "", price: "" };

const getNextCode = (rates) => {
  const nums = (rates || [])
    .map((r) => parseInt(r.id, 10))
    .filter((n) => Number.isFinite(n));
  const max = nums.length ? Math.max(...nums) : 0;
  return String(max + 1).padStart(2, "0");
};

export default function RateEditor({ pin, rates, onSaved, onStatus }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const isEditing = Boolean(form.id);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const startEdit = (rate) => {
    setForm({
      id: rate.id,
      category: rate.category || "OPD",
      en: rate.en || "",
      mr: rate.mr || "",
      hi: rate.hi || "",
      price: String(rate.price ?? "")
    });
    onStatus(`Editing service #${rate.id} — update fields and click Save Rate.`);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const en = form.en.trim();
    const price = Number(form.price);
    if (!en || form.price === "" || Number.isNaN(price) || price < 0) {
      onStatus("Enter an English service name and a valid fee (0 or higher).");
      return;
    }

    setSaving(true);
    try {
      const code = form.id || getNextCode(rates);
      await api.upsertRate(pin, {
        id: code,
        category: form.category.trim() || "OPD",
        en,
        mr: form.mr.trim() || en,
        hi: form.hi.trim() || en,
        price
      });
      setForm(EMPTY_FORM);
      await onSaved();
      onStatus(`${isEditing ? "Updated" : "Added"} rate #${code} (${en}) — ₹${price}`);
    } catch (err) {
      onStatus(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card no-print">
      <div className="topbar" style={{ marginBottom: 8 }}>
        <div>
          <h3 style={{ margin: 0 }}>
            {isEditing ? `Edit Rate #${form.id}` : "Add / Edit Trilingual Rates"}
          </h3>
          <div style={{ fontSize: 12, color: "#4e6b64" }}>
            Updates both the Reception billing buttons and the live Patient QR board.
          </div>
        </div>
        {isEditing && (
          <button className="btn btn-outline" type="button" onClick={() => setForm(EMPTY_FORM)}>
            Cancel Edit
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit}>
        <div className="grid-2">
          <div>
            <label className="field-label">English Service Name *</label>
            <input
              placeholder="e.g., Panchakarma Consultation"
              value={form.en}
              onChange={(e) => setField("en", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Fee in ₹ *</label>
            <input
              type="number"
              min="0"
              step="1"
              placeholder="e.g., 500"
              value={form.price}
              onChange={(e) => setField("price", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Marathi (मराठी)</label>
            <input
              placeholder="e.g., पंचकर्म सल्लामसलत"
              value={form.mr}
              onChange={(e) => setField("mr", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Hindi (हिंदी)</label>
            <input
              placeholder="e.g., पंचकर्म परामर्श"
              value={form.hi}
              onChange={(e) => setField("hi", e.target.value)}
            />
          </div>
        </div>

        <div className="topbar" style={{ marginTop: 4 }}>
          <select
            className="rx-select"
            value={form.category}
            onChange={(e) => setField("category", e.target.value)}
          >
            <option value="OPD">Category: OPD</option>
            <option value="Care">Category: Care / Meds</option>
            <option value="Proc">Category: Procedure</option>
            <option value="Dental">Category: Dental</option>
            <option value="Lab">Category: Lab Test</option>
          </select>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? "Saving..." : isEditing ? "Update Rate" : "Save New Rate"}
          </button>
        </div>
      </form>

      <div style={{ marginTop: 12, overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Service</th>
              <th>Fee</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rates.map((r) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>
                  <strong>{r.en}</strong>
                  <div style={{ fontSize: 11, color: "#4e6b64" }}>
                    {r.mr} / {r.hi}
                  </div>
                </td>
                <td>₹{r.price}</td>
                <td style={{ textAlign: "right" }}>
                  <button
                    className="btn btn-outline"
                    type="button"
                    style={{ padding: "5px 10px", fontSize: 12 }}
                    onClick={() => startEdit(r)}
                  >
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
