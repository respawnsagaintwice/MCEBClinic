import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { api } from "./api";
import RxPad from "./components/RxPad";
import RateEditor from "./components/RateEditor";
import BillsList from "./components/BillsList";
import PatientsRightsCharter from "./components/PatientsRightsCharter";

const LANGS = [
  { key: "en", label: "English" },
  { key: "mr", label: "मराठी" },
  { key: "hi", label: "हिंदी" }
];

export default function App() {
  const isPatientParam = new URLSearchParams(window.location.search).get("view") === "patient";
  const [mode, setMode] = useState(isPatientParam ? "patient" : "desk");
  const [pin, setPin] = useState("2026");
  const [lang, setLang] = useState("mr");
  const [state, setState] = useState(null);
  const [status, setStatus] = useState("Loading clinic data...");
  const [bannerDraft, setBannerDraft] = useState("");
  const [patientName, setPatientName] = useState("");
  const [phone, setPhone] = useState("");
  const [cart, setCart] = useState([]);
  const [upiQr, setUpiQr] = useState("");
  const [patientQr, setPatientQr] = useState("");
  const [consentKey, setConsentKey] = useState("");
  const [hasSig, setHasSig] = useState(false);
  const [printTarget, setPrintTarget] = useState("rates");
  const triggerPrint = (target) => {
    setPrintTarget(target);
    setTimeout(() => window.print(), 60);
  };

  const canvasRef = useRef(null);
  const drawingRef = useRef(false);

  const refresh = async () => {
    try {
      const data = await api.getState();
      setState(data);
      setBannerDraft((prev) => prev || data.meta.bannerText || "");
      setStatus("");
    } catch (e) {
      setStatus(`API error: ${e.message}`);
    }
  };

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const url = `${window.location.origin}/?view=patient`;
    QRCode.toDataURL(url, { width: 240, margin: 1 }).then(setPatientQr).catch(() => {});
  }, []);

  const total = cart.reduce((s, r) => s + r.price * r.qty, 0);

  useEffect(() => {
    if (!state || total <= 0) { setUpiQr(""); return; }
    const uri = `upi://pay?pa=${encodeURIComponent(state.meta.upiId)}&pn=${encodeURIComponent(state.meta.clinicName)}&am=${total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(patientName || "Clinic Bill")}`;
    QRCode.toDataURL(uri, { width: 240, margin: 1 }).then(setUpiQr).catch(() => {});
  }, [total, state, patientName]);

  const addItem = (rate) => {
    setCart((prev) => {
      const found = prev.find((i) => i.id === rate.id);
      if (found) return prev.map((i) => (i.id === rate.id ? { ...i, qty: i.qty + 1 } : i));
      return [...prev, { id: rate.id, en: rate.en, price: rate.price, qty: 1 }];
    });
  };

  const getPt = (e) => {
    const c = canvasRef.current;
    const rect = c.getBoundingClientRect();
    const src = e.touches ? e.touches[0] : e;
    return {
      x: (src.clientX - rect.left) * (c.width / rect.width),
      y: (src.clientY - rect.top) * (c.height / rect.height)
    };
  };

  const startDraw = (e) => {
    drawingRef.current = true;
    const ctx = canvasRef.current.getContext("2d");
    const pt = getPt(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const draw = (e) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#0f3d34";
    const pt = getPt(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    setHasSig(true);
  };

  const endDraw = () => { drawingRef.current = false; };
  const clearSig = () => {
    const c = canvasRef.current;
    c.getContext("2d").clearRect(0, 0, c.width, c.height);
    setHasSig(false);
    setConsentKey("");
  };

  // Standard PDF Helvetica renders ASCII reliably; multilingual display stays in HTML/print view.
  const uploadConsentPdf = async () => {
    if (!hasSig) { setStatus("Ask patient to sign on the pad first."); return; }
    try {
      setStatus("Uploading signed consent PDF to S3 (ap-south-1)...");
      const doc = await PDFDocument.create();
      const page = doc.addPage([420, 320]);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      page.drawText(state.meta.clinicName, { x: 24, y: 284, size: 15, font, color: rgb(0.06, 0.43, 0.36) });
      page.drawText(`Patient: ${patientName || "Walk-in Patient"}`, { x: 24, y: 256, size: 11, font });
      page.drawText(`Estimate Amount: INR ${total.toFixed(2)}`, { x: 24, y: 238, size: 11, font });
      page.drawText(`Date (IST): ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`, { x: 24, y: 220, size: 10, font });
      page.drawText("Patient acknowledges written estimate & treatment consent.", { x: 24, y: 196, size: 9, font });
      const sigPng = await doc.embedPng(canvasRef.current.toDataURL("image/png"));
      page.drawImage(sigPng, { x: 24, y: 80, width: 220, height: 90 });
      page.drawText("Patient Signature", { x: 24, y: 66, size: 9, font });
      const bytes = await doc.save();

      const { uploadUrl, fileKey } = await api.getUploadUrl(pin);
      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/pdf" },
        body: new Blob([bytes], { type: "application/pdf" })
      });
      if (!putRes.ok) throw new Error("S3 upload failed");
      setConsentKey(fileKey);
      setStatus("Consent proof saved privately in S3!");
    } catch (e) {
      setStatus(e.message);
    }
  };

  const saveBill = async (payMode) => {
    if (cart.length === 0) return;
    try {
      const { bill } = await api.createBill(pin, {
        patientName, phone, items: cart, mode: payMode, consentKey: consentKey || null
      });
      setStatus(`Saved ${bill.billId} (${payMode}) — INR ${bill.total}`);
      setCart([]);
      setConsentKey("");
      if (canvasRef.current) clearSig();
      await refresh();
    } catch (e) {
      setStatus(e.message);
    }
  };

  const shareWhatsApp = () => {
    const rawDigits = phone.replace(/\D/g, "");
    const target = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
    const msg = `${state.meta.clinicName}\nLive token & fee list: ${window.location.origin}/?view=patient\nEstimate total: Rs.${total || 0}\nThank you for visiting!`;
    window.open(`https://wa.me/${target}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  if (!state) return <div className="shell"><div className="card">{status}</div></div>;
  const waiting = Math.max(0, state.token.issuedToken - state.token.currentToken);
  const estWait = waiting * state.token.avgMins;

  return (
    <div className="shell">
      <div className="card topbar no-print">
        <div>
          <strong>{state.meta.clinicName}</strong>
          <div style={{ fontSize: 12, color: "#4e6b64" }}>
            {state.meta.doctorName} • {state.meta.regNo}
          </div>
        </div>
        <div className="tabs" style={{ display: "flex", gap: 6 }}>
          <button className={mode === "patient" ? "btn btn-primary" : "btn btn-outline"} onClick={() => setMode("patient")}>
            Patient QR View
          </button>
          <button className={mode === "desk" ? "btn btn-primary" : "btn btn-outline"} onClick={() => setMode("desk")}>
            Reception Desk
          </button>
        </div>
      </div>

      {status && <div className="card no-print" style={{ background: "#eef7f5", fontSize: 13 }}>{status}</div>}

      {state.meta.bannerActive && (
        <div className="banner">Clinic Update: {state.meta.bannerText}</div>
      )}

      {/* LIVE OPD TOKEN BOARD */}
      <div className="card no-print">
        <div className="grid-2" style={{ alignItems: "center" }}>
          <div>
            <div style={{ fontSize: 12, textTransform: "uppercase", color: "#4e6b64" }}>Now Serving Token</div>
            <div className="token-num">#{state.token.currentToken}</div>
            <div style={{ fontSize: 14, marginTop: 6 }}>
              Issued: <strong>#{state.token.issuedToken}</strong> • Waiting: <strong>{waiting}</strong> • Est. wait: <strong>~{estWait} min</strong>
            </div>
          </div>
          {mode === "desk" ? (
            <div style={{ display: "grid", gap: 8 }}>
              <button className="btn btn-primary btn-big" onClick={() => api.nextToken(pin).then(refresh).catch((e) => setStatus(e.message))}>
                +1 Next Serving
              </button>
              <button className="btn btn-outline" onClick={() => api.issueToken(pin).then(refresh).catch((e) => setStatus(e.message))}>
                +1 Issue Walk-in Token
              </button>
              <button className="btn btn-danger" onClick={() => api.resetToken(pin).then(refresh).catch((e) => setStatus(e.message))}>
                Reset Today
              </button>
            </div>
          ) : (
            patientQr && (
              <div style={{ textAlign: "center" }}>
                <img src={patientQr} alt="Waiting Room QR" className="qr-img" style={{ width: 125, height: 125 }} />
                <div style={{ fontSize: 11, color: "#4e6b64" }}>Scan on phone for live turn</div>
              </div>
            )
          )}
        </div>
      </div>

      {/* RECEPTIONIST TOOLS */}
      {mode === "desk" && (
        <>
          <div className="card no-print">
            <h3 style={{ marginTop: 0 }}>Desk PIN & 1-Tap Leave / Timing Banner</h3>
            <div className="grid-2">
              <input value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN (default 2026)" />
              <input value={bannerDraft} onChange={(e) => setBannerDraft(e.target.value)} placeholder="Banner message" />
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                className={state.meta.bannerActive ? "btn btn-danger" : "btn btn-primary"}
                onClick={() => api.saveBanner(pin, !state.meta.bannerActive, bannerDraft).then(refresh).catch((e) => setStatus(e.message))}
              >
                {state.meta.bannerActive ? "Turn OFF Banner" : "Publish Leave/Delay Banner"}
              </button>
            </div>
          </div>

          <div className="card no-print">
            <h3 style={{ marginTop: 0 }}>Itemised Bill + Exact-Amount UPI QR</h3>
            <div className="grid-2">
              <input placeholder="Patient Name" value={patientName} onChange={(e) => setPatientName(e.target.value)} />
              <input placeholder="Patient WhatsApp (10 digits)" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
              {state.rates.map((r) => (
                <button key={r.id} className="btn btn-outline" onClick={() => addItem(r)}>
                  + {r.en} (₹{r.price})
                </button>
              ))}
            </div>
            {cart.length > 0 && (
              <div className="grid-2" style={{ alignItems: "center" }}>
                <div>
                  <table>
                    <tbody>
                      {cart.map((c) => (
                        <tr key={c.id}><td>{c.en} × {c.qty}</td><td>₹{c.price * c.qty}</td></tr>
                      ))}
                      <tr><td><strong>Total</strong></td><td><strong>₹{total}</strong></td></tr>
                    </tbody>
                  </table>
                  <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                    <button className="btn btn-primary" onClick={() => saveBill("UPI")}>Save Paid (UPI)</button>
                    <button className="btn btn-outline" onClick={() => saveBill("CASH")}>Save Paid (Cash)</button>
                    <button className="btn btn-outline" onClick={shareWhatsApp}>Share wa.me</button>
                    <button className="btn btn-danger" onClick={() => setCart([])}>Clear</button>
                  </div>
                </div>
                {upiQr && (
                  <div style={{ textAlign: "center" }}>
                    <img src={upiQr} alt="Exact UPI QR" className="qr-img" />
                    <div style={{ fontSize: 12 }}>Scan to pay exact <strong>₹{total}</strong></div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="card no-print">
            <h3 style={{ marginTop: 0 }}>Finger-Signed Consent Pad (Private S3 PDF)</h3>
            <canvas
              ref={canvasRef}
              width={360}
              height={140}
              className="sig-pad"
              onMouseDown={startDraw} onMouseMove={draw} onMouseUp={endDraw} onMouseLeave={endDraw}
              onTouchStart={startDraw} onTouchMove={draw} onTouchEnd={endDraw}
            />
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <button className="btn btn-primary" onClick={uploadConsentPdf}>Save Signed PDF to S3</button>
              <button className="btn btn-outline" onClick={clearSig}>Clear Signature</button>
              {consentKey && (
                <button
                  className="btn btn-outline"
                  onClick={() => api.getViewUrl(pin, consentKey).then((d) => window.open(d.viewUrl, "_blank"))}
                >
                  Open Proof PDF
                </button>
              )}
            </div>
          </div>

          <RxPad
            clinicMeta={state.meta}
            patientName={patientName}
            phone={phone}
            lang={lang}
            isPrintActive={printTarget === "rx"}
            onPrintRx={() => triggerPrint("rx")}
            onStatus={setStatus}
          />

          <div className="card no-print">
            <h3 style={{ marginTop: 0 }}>Today’s End-of-Day Tally ({state.today})</h3>
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 16 }}>
              <span>Bills: <strong>{state.tally.count}</strong></span>
              <span>Cash: <strong>₹{state.tally.cash}</strong></span>
              <span>UPI: <strong>₹{state.tally.upi}</strong></span>
              <span>Total: <strong>₹{state.tally.total}</strong></span>
            </div>
            <button
              className="btn btn-outline"
              style={{ marginTop: 10 }}
              onClick={() =>
                api
                  .sendDigest(pin)
                  .then((d) => setStatus(`Digest emailed! Total: ₹${d.digest.total} (${d.digest.billsCount} bills)`))
                  .catch((e) => setStatus(e.message))
              }
            >
              Email 9 PM Digest Now (Test)
            </button>
          </div>

          <BillsList pin={pin} bills={state.billsToday} onStatus={setStatus} />
          <RateEditor pin={pin} rates={state.rates} onSaved={refresh} onStatus={setStatus} />
        </>
      )}

      {/* TRILINGUAL RATE BOARD + PRINTABLE POSTER */}
      <div className={`card ${printTarget !== "rates" ? "no-print" : ""}`}>
        <div className="topbar">
          <div>
            <h3 style={{ margin: 0 }}>Standard Rate Card (Marathi / Hindi / English)</h3>
            <div style={{ fontSize: 12, color: "#4e6b64" }}>Draft preview layout — final state format pending Gazette rules</div>
          </div>
          <div className="no-print" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {LANGS.map((l) => (
              <button key={l.key} className={lang === l.key ? "btn btn-primary" : "btn btn-outline"} onClick={() => setLang(l.key)}>
                {l.label}
              </button>
            ))}
            <button className="btn btn-outline" onClick={() => triggerPrint("rates")}>Print Poster</button>
          </div>
        </div>
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr><th>Code</th><th>Service ({lang.toUpperCase()})</th><th>All 3 Languages</th><th>Fee (₹)</th></tr>
          </thead>
          <tbody>
            {state.rates.map((r) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td><strong>{r[lang]}</strong></td>
                <td style={{ fontSize: 12, color: "#4e6b64" }}>{r.mr} / {r.hi} / {r.en}</td>
                <td><strong>₹{r.price}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <PatientsRightsCharter
        clinicMeta={state.meta}
        lang={lang}
        isPrintActive={printTarget === "rates"}
      />
    </div>
  );
}
