import { useEffect, useState } from "react";
import { DOSE_SLOTS, MEAL_LABELS, addDaysIST, downloadRxIcs, todayIST } from "../utils/ics";

const FAV_KEY = "clinic_rx_favs_v1";
const DEFAULT_FAVS = [
  "Paracetamol 500mg (Demo)",
  "ORS Hydration Pack (Demo)",
  "Warm Salt Gargle (Demo)",
  "Kadha / Herbal Tonic (Demo)",
  "Vitamin C 500mg (Demo)",
  "Topical Balm / Oil (Demo)"
];

const loadFavs = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(FAV_KEY) || "null");
    return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_FAVS;
  } catch {
    return DEFAULT_FAVS;
  }
};

export default function RxPad({ clinicMeta, patientName, phone, lang, isPrintActive, onPrintRx, onStatus }) {
  const [favorites, setFavorites] = useState(loadFavs);
  const [newFav, setNewFav] = useState("");
  const [rxItems, setRxItems] = useState([]);
  const [followUpDays, setFollowUpDays] = useState(5);
  const [advice, setAdvice] = useState("Drink warm water and rest well.");

  useEffect(() => {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
    } catch {
      // ignore storage quota / privacy mode errors
    }
  }, [favorites]);

  const addMedicine = (rawName) => {
    const name = rawName.trim();
    if (!name) return;
    setRxItems((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        morning: true,
        afternoon: false,
        night: true,
        meal: "after",
        days: 3
      }
    ]);
  };

  const addCustomFavorite = () => {
    const clean = newFav.trim();
    if (!clean) return;
    if (!favorites.includes(clean)) setFavorites((prev) => [...prev, clean]);
    addMedicine(clean);
    setNewFav("");
  };

  const updateItem = (id, patch) => {
    setRxItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeItem = (id) => {
    setRxItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDownloadIcs = () => {
    if (rxItems.length === 0 && Number(followUpDays) <= 0) {
      onStatus("Add at least one medicine or follow-up day first.");
      return;
    }
    downloadRxIcs({
      clinicName: clinicMeta.clinicName,
      doctorName: clinicMeta.doctorName,
      rxItems,
      followUpDays,
      advice
    });
    onStatus("Downloaded .ics reminder file — tap it on a phone to add alerts.");
  };

  const handleShareFollowUp = () => {
    const fDate = Number(followUpDays) > 0 ? addDaysIST(todayIST(), followUpDays) : null;
    const rawDigits = String(phone || "").replace(/\D/g, "");
    const target = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
    const lines = [
      clinicMeta.clinicName,
      fDate ? `Next follow-up date: ${fDate}` : "Thank you for visiting today.",
      `Clinic timings & live token: ${window.location.origin}/?view=patient`
    ];
    window.open(`https://wa.me/${target}?text=${encodeURIComponent(lines.join("\n"))}`, "_blank");
  };

  const today = todayIST();
  const followUpDate = Number(followUpDays) > 0 ? addDaysIST(today, followUpDays) : null;

  return (
    <div className={`card ${isPrintActive ? "" : "no-print"}`}>
      <div className="no-print">
        <h3 style={{ marginTop: 0 }}>Icon Prescription Pad + Free Calendar Reminder</h3>
        <div style={{ fontSize: 12, color: "#4e6b64", marginBottom: 8 }}>
          Demo presets only — customize with the doctor’s own go-to items.
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          {favorites.map((fav) => (
            <button key={fav} className="btn btn-outline" onClick={() => addMedicine(fav)}>
              + {fav}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <input
            style={{ marginBottom: 0 }}
            placeholder="Add custom medicine/item to quick list"
            value={newFav}
            onChange={(e) => setNewFav(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addCustomFavorite()}
          />
          <button className="btn btn-primary" style={{ whiteSpace: "nowrap" }} onClick={addCustomFavorite}>
            Add
          </button>
        </div>

        {rxItems.map((item) => (
          <div key={item.id} className="rx-row">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <strong>{item.name}</strong>
              <button className="btn btn-danger" style={{ padding: "4px 10px" }} onClick={() => removeItem(item.id)}>
                ×
              </button>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              {DOSE_SLOTS.map((slot) => (
                <button
                  key={slot.key}
                  className={`slot-btn ${item[slot.key] ? "active" : ""}`}
                  onClick={() => updateItem(item.id, { [slot.key]: !item[slot.key] })}
                >
                  {slot.icon} {slot[lang]}
                </button>
              ))}
              <select
                className="rx-select"
                value={item.meal}
                onChange={(e) => updateItem(item.id, { meal: e.target.value })}
              >
                <option value="after">{MEAL_LABELS.after[lang]}</option>
                <option value="before">{MEAL_LABELS.before[lang]}</option>
                <option value="sos">{MEAL_LABELS.sos[lang]}</option>
              </select>
              <input
                type="number"
                min="1"
                max="90"
                className="rx-days"
                value={item.days}
                onChange={(e) => updateItem(item.id, { days: Number(e.target.value) })}
              />
              <span style={{ fontSize: 12, color: "#4e6b64" }}>days</span>
            </div>
          </div>
        ))}

        <div className="grid-2" style={{ marginTop: 10 }}>
          <div>
            <label style={{ fontSize: 12, color: "#4e6b64" }}>Follow-up after (days, 0 = none)</label>
            <input
              type="number"
              min="0"
              max="180"
              value={followUpDays}
              onChange={(e) => setFollowUpDays(Number(e.target.value))}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, color: "#4e6b64" }}>Short advice</label>
            <input value={advice} onChange={(e) => setAdvice(e.target.value)} placeholder="Rest, warm fluids..." />
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
          <button className="btn btn-primary" onClick={handleDownloadIcs}>
            Download .ics Reminder
          </button>
          <button className="btn btn-outline" onClick={onPrintRx}>
            Print Rx Slip
          </button>
          <button className="btn btn-outline" onClick={handleShareFollowUp}>
            Share Follow-up (wa.me)
          </button>
          {rxItems.length > 0 && (
            <button className="btn btn-danger" onClick={() => setRxItems([])}>
              Clear Rx
            </button>
          )}
        </div>
      </div>

      {/* PRINTABLE TRILINGUAL SLIP PREVIEW */}
      <div className="rx-slip">
        <div className="topbar" style={{ borderBottom: "2px solid #0f6e5c", paddingBottom: 8, marginBottom: 10 }}>
          <div>
            <strong style={{ fontSize: 18, color: "#0f6e5c" }}>{clinicMeta.clinicName}</strong>
            <div style={{ fontSize: 12 }}>
              {clinicMeta.doctorName} • {clinicMeta.qualification} • Reg: {clinicMeta.regNo}
            </div>
          </div>
          <div style={{ fontSize: 12, textAlign: "right" }}>
            <div><strong>Date:</strong> {today}</div>
            <div><strong>Patient:</strong> {patientName || "Walk-in"}</div>
          </div>
        </div>

        {rxItems.length === 0 ? (
          <div style={{ fontSize: 13, color: "#6a807a", padding: "12px 0" }}>
            Tap quick-pick items above to preview the patient-friendly icon slip.
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Schedule</th>
                <th>When (MR / HI / EN)</th>
                <th>Days</th>
              </tr>
            </thead>
            <tbody>
              {rxItems.map((item) => {
                const meal = MEAL_LABELS[item.meal] || MEAL_LABELS.after;
                return (
                  <tr key={item.id}>
                    <td><strong>{item.name}</strong></td>
                    <td>
                      {item.meal === "sos"
                        ? "SOS"
                        : DOSE_SLOTS.map((s) => (
                            <span key={s.key} style={{ marginRight: 6, opacity: item[s.key] ? 1 : 0.2 }}>
                              {s.icon}
                            </span>
                          ))}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {meal.mr} / {meal.hi} / {meal.en}
                    </td>
                    <td>{item.days}d</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginTop: 12, fontSize: 13 }}>
          <div>
            {advice && <div><strong>Advice:</strong> {advice}</div>}
            {followUpDate && <div><strong>Next Visit:</strong> {followUpDate}</div>}
          </div>
          <div style={{ textAlign: "right", minWidth: 140, paddingTop: 14, borderTop: "1px solid #9bb3ac", fontSize: 11 }}>
            Doctor Signature & Stamp
          </div>
        </div>
        <div style={{ fontSize: 10, color: "#6a807a", marginTop: 8 }}>
          Demo slip template — confirm dosage & clinical suitability before handing to patients.
        </div>
      </div>
    </div>
  );
}
