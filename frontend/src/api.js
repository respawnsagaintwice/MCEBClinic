const BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

async function req(path, { method = "GET", body, pin } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(pin ? { "x-clinic-pin": pin } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  getState: () => req("/state?clinicId=demo"),
  nextToken: (pin) => req("/token/next", { method: "POST", pin, body: { clinicId: "demo" } }),
  issueToken: (pin) => req("/token/issue", { method: "POST", pin, body: { clinicId: "demo" } }),
  resetToken: (pin) => req("/token/reset", { method: "POST", pin, body: { clinicId: "demo" } }),
  saveBanner: (pin, bannerActive, bannerText) =>
    req("/banner", { method: "PATCH", pin, body: { clinicId: "demo", bannerActive, bannerText } }),
  createBill: (pin, payload) =>
    req("/bills", { method: "POST", pin, body: { clinicId: "demo", ...payload } }),
  getUploadUrl: (pin) =>
    req("/consent/upload-url", { method: "POST", pin, body: { clinicId: "demo" } }),
  getViewUrl: (pin, fileKey) =>
    req("/consent/view-url", { method: "POST", pin, body: { clinicId: "demo", fileKey } }),
  sendDigest: (pin) =>
    req("/digest/send", { method: "POST", pin, body: { clinicId: "demo" } }),
  upsertRate: (pin, payload) =>
    req("/rates", { method: "POST", pin, body: { clinicId: "demo", ...payload } })
};
