import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const ses = new SESv2Client({});

const TABLE = process.env.TABLE_NAME;
const FROM_EMAIL = (process.env.DIGEST_FROM_EMAIL || "").trim();
const TO_EMAIL = (process.env.DIGEST_TO_EMAIL || "").trim();

const todayIST = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

const escapeHtml = (str) =>
  String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const formatINR = (num) =>
  `₹${Number(num || 0).toLocaleString("en-IN")}`;

export async function sendDailyDigest(clinicId = "demo") {
  if (!FROM_EMAIL || !TO_EMAIL) {
    return {
      sent: false,
      reason: "DIGEST_FROM_EMAIL and DIGEST_TO_EMAIL are not configured in SAM parameters."
    };
  }

  const cleanId = String(clinicId).replace(/[^a-zA-Z0-9_-]/g, "") || "demo";
  const pk = `CLINIC#${cleanId}`;
  const today = todayIST();

  const [metaRes, tokenRes, billsRes] = await Promise.all([
    ddb.send(new GetCommand({ TableName: TABLE, Key: { pk, sk: "META" } })),
    ddb.send(new GetCommand({ TableName: TABLE, Key: { pk, sk: `TOKEN#${today}` } })),
    ddb.send(new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
      ExpressionAttributeValues: { ":pk": pk, ":prefix": `BILL#${today}#` }
    }))
  ]);

  const meta = metaRes.Item || { clinicName: "Clinic Ready MH (Demo)", doctorName: "Doctor" };
  const token = tokenRes.Item || { currentToken: 0, issuedToken: 0 };
  const bills = billsRes.Items || [];

  let cash = 0;
  let upi = 0;
  let consents = 0;
  const serviceCounts = new Map();

  for (const bill of bills) {
    const amt = Number(bill.total || 0);
    if (bill.mode === "UPI") upi += amt;
    else cash += amt;
    if (bill.consentKey) consents += 1;

    for (const item of bill.items || []) {
      const label = String(item.en || "Service");
      serviceCounts.set(label, (serviceCounts.get(label) || 0) + Number(item.qty || 1));
    }
  }

  const total = cash + upi;
  const topServices = [...serviceCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const subject = `${meta.clinicName} — Daily Summary (${today}) • ${formatINR(total)}`;

  const topLinesText = topServices.length
    ? topServices.map(([name, qty], i) => `  ${i + 1}. ${name} (${qty})`).join("\n")
    : "  No services billed today.";

  const textBody = [
    `${meta.clinicName} — 9:00 PM Daily Summary (${today})`,
    `Hello ${meta.doctorName},`,
    "",
    `Tokens Served: ${token.currentToken || 0} (Issued: ${token.issuedToken || 0})`,
    `Bills Generated: ${bills.length}`,
    `Cash Collected: ${formatINR(cash)}`,
    `UPI Collected: ${formatINR(upi)}`,
    `Total Revenue: ${formatINR(total)}`,
    `Signed Consent PDFs Saved: ${consents}`,
    "",
    "Top Services:",
    topLinesText,
    "",
    "Privacy note: No patient names, phone numbers, or diagnoses are included in email digests."
  ].join("\n");

  const topLinesHtml = topServices.length
    ? topServices
        .map(([name, qty]) => `<li>${escapeHtml(name)} — <strong>${qty}</strong></li>`)
        .join("")
    : "<li>No services billed today.</li>";

  const htmlBody = `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#132a24;border:1px solid #d9e4e0;border-radius:12px;padding:18px;">
      <h2 style="margin:0 0 4px;color:#0f6e5c;">${escapeHtml(meta.clinicName)}</h2>
      <p style="margin:0 0 14px;font-size:13px;color:#4e6b64;">Daily Summary • ${escapeHtml(today)} (IST)</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:14px;">
        <tr><td style="padding:6px 0;border-bottom:1px solid #e7eeeb;">Tokens Served / Issued</td><td style="text-align:right;border-bottom:1px solid #e7eeeb;"><strong>${token.currentToken || 0} / ${token.issuedToken || 0}</strong></td></tr>
        <tr><td style="padding:6px 0;border-bottom:1px solid #e7eeeb;">Bills Generated</td><td style="text-align:right;border-bottom:1px solid #e7eeeb;"><strong>${bills.length}</strong></td></tr>
        <tr><td style="padding:6px 0;border-bottom:1px solid #e7eeeb;">Cash Collected</td><td style="text-align:right;border-bottom:1px solid #e7eeeb;"><strong>${formatINR(cash)}</strong></td></tr>
        <tr><td style="padding:6px 0;border-bottom:1px solid #e7eeeb;">UPI Collected</td><td style="text-align:right;border-bottom:1px solid #e7eeeb;"><strong>${formatINR(upi)}</strong></td></tr>
        <tr><td style="padding:8px 0;font-size:15px;"><strong>Total Revenue</strong></td><td style="text-align:right;font-size:15px;color:#0f6e5c;"><strong>${formatINR(total)}</strong></td></tr>
        <tr><td style="padding:6px 0;border-top:1px solid #e7eeeb;">Signed Consents Stored</td><td style="text-align:right;border-top:1px solid #e7eeeb;"><strong>${consents}</strong></td></tr>
      </table>
      <div style="font-size:14px;margin-bottom:10px;">
        <strong>Top Services Today</strong>
        <ul style="margin:6px 0 0;padding-left:18px;">${topLinesHtml}</ul>
      </div>
      <p style="margin:12px 0 0;font-size:11px;color:#6a807a;">
        Privacy-first summary: no patient names, phone numbers, or diagnoses are sent via email.
      </p>
    </div>
  `;

  const res = await ses.send(new SendEmailCommand({
    FromEmailAddress: FROM_EMAIL,
    Destination: { ToAddresses: [TO_EMAIL] },
    Content: {
      Simple: {
        Subject: { Data: subject, Charset: "UTF-8" },
        Body: {
          Text: { Data: textBody, Charset: "UTF-8" },
          Html: { Data: htmlBody, Charset: "UTF-8" }
        }
      }
    }
  }));

  return {
    sent: true,
    today,
    billsCount: bills.length,
    total,
    messageId: res.MessageId
  };
}
