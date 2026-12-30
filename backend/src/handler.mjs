import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { sendDailyDigest } from "./digest.mjs";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const s3 = new S3Client({});

const TABLE = process.env.TABLE_NAME;
const BUCKET = process.env.CONSENT_BUCKET;
const DEMO_PIN = process.env.DEMO_PIN || "2026";

const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,x-clinic-pin",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS"
};

const json = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });
const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

const SEED_META = {
  clinicName: "Shree Care Clinic (Demo)",
  doctorName: "Dr. A. Deshmukh",
  qualification: "BAMS / BHMS / OPD Demo",
  regNo: "MCIM-DEMO-2026",
  upiId: "yourclinic@okicici",
  bannerActive: false,
  bannerText: "Evening OPD delayed by 30 mins today — starts at 6:30 PM."
};

const SEED_RATES = [
  { id: "01", category: "OPD", en: "General Consultation", mr: "सामान्य तपासणी", hi: "सामान्य परामर्श", price: 300 },
  { id: "02", category: "OPD", en: "Follow-up Visit (Within 7 Days)", mr: "फेरतपासणी (७ दिवसांत)", hi: "पुनः परामर्श (7 दिनों में)", price: 150 },
  { id: "03", category: "Care", en: "Medicine Pack (3 Days)", mr: "औषध पॅक (३ दिवस)", hi: "दवा पैक (3 दिन)", price: 200 },
  { id: "04", category: "Proc", en: "Wound Dressing", mr: "जखम ड्रेसिंग", hi: "घाव ड्रेसिंग", price: 250 },
  { id: "05", category: "Proc", en: "ECG / BP & Sugar Check", mr: "ईसीजी / बीपी व शुगर तपासणी", hi: "ईसीजी / बीपी व शुगर जांच", price: 400 },
  { id: "06", category: "Proc", en: "Nebulisation Session", mr: "नेब्युलायझेशन सत्र", hi: "नेब्युलाइजेशन सत्र", price: 150 },
  { id: "07", category: "Dental", en: "Scaling & Polishing", mr: "दात स्वच्छता व पॉलिशिंग", hi: "दांत सफाई व पॉलिशिंग", price: 1200 }
];

const checkPin = (event) => (event.headers?.["x-clinic-pin"] || "") === DEMO_PIN;
const parseBody = (event) => {
  try { return JSON.parse(event.body || "{}"); } catch { return {}; }
};

export const handler = async (event) => {
  const method = event.requestContext?.http?.method || "GET";
  const path = (event.rawPath || "/").replace(/\/+$/, "") || "/";
  const qs = event.queryStringParameters || {};
  const body = parseBody(event);
  const clinicId = (qs.clinicId || body.clinicId || "demo").replace(/[^a-zA-Z0-9_-]/g, "");
  const pk = `CLINIC#${clinicId}`;
  const today = todayIST();

  if (method === "OPTIONS") return { statusCode: 204, headers, body: "" };

  try {
    if (method === "GET" && path === "/state") {
      const res = await ddb.send(new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "pk = :pk",
        ExpressionAttributeValues: { ":pk": pk }
      }));

      let items = res.Items || [];
      let meta = items.find((i) => i.sk === "META");
      let rates = items.filter((i) => i.sk.startsWith("RATE#")).sort((a, b) => a.id.localeCompare(b.id));

      if (!meta || rates.length === 0) {
        const metaItem = { pk, sk: "META", ...SEED_META, updatedAt: new Date().toISOString() };
        const rateItems = SEED_RATES.map((r) => ({ pk, sk: `RATE#${r.id}`, ...r }));
        await Promise.all([
          ddb.send(new PutCommand({ TableName: TABLE, Item: metaItem })),
          ...rateItems.map((r) => ddb.send(new PutCommand({ TableName: TABLE, Item: r })))
        ]);
        meta = metaItem;
        rates = rateItems;
      }

      const tokenItem = items.find((i) => i.sk === `TOKEN#${today}`) || { currentToken: 0, issuedToken: 0, avgMins: 6 };
      const billsToday = items
        .filter((i) => i.sk.startsWith(`BILL#${today}#`))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const tally = billsToday.reduce(
        (acc, b) => {
          acc.count += 1;
          acc.total += Number(b.total || 0);
          if (b.mode === "UPI") acc.upi += Number(b.total || 0);
          else acc.cash += Number(b.total || 0);
          return acc;
        },
        { cash: 0, upi: 0, total: 0, count: 0 }
      );

      return json(200, {
        today,
        meta,
        rates,
        token: {
          currentToken: tokenItem.currentToken || 0,
          issuedToken: tokenItem.issuedToken || 0,
          avgMins: tokenItem.avgMins || 6
        },
        billsToday: billsToday.slice(0, 20),
        tally
      });
    }

    if (!checkPin(event)) return json(401, { error: "Invalid receptionist PIN" });

    if (method === "POST" && (path === "/token/next" || path === "/token/issue")) {
      const field = path === "/token/next" ? "currentToken" : "issuedToken";
      const res = await ddb.send(new UpdateCommand({
        TableName: TABLE,
        Key: { pk, sk: `TOKEN#${today}` },
        UpdateExpression: `ADD ${field} :one SET avgMins = if_not_exists(avgMins, :avg)`,
        ExpressionAttributeValues: { ":one": 1, ":avg": 6 },
        ReturnValues: "ALL_NEW"
      }));
      return json(200, { token: res.Attributes });
    }

    if (method === "POST" && path === "/token/reset") {
      const fresh = { pk, sk: `TOKEN#${today}`, currentToken: 0, issuedToken: 0, avgMins: 6 };
      await ddb.send(new PutCommand({ TableName: TABLE, Item: fresh }));
      return json(200, { token: fresh });
    }

    if (method === "PATCH" && path === "/banner") {
      const res = await ddb.send(new UpdateCommand({
        TableName: TABLE,
        Key: { pk, sk: "META" },
        UpdateExpression: "SET bannerActive = :active, bannerText = :text, updatedAt = :u",
        ExpressionAttributeValues: {
          ":active": Boolean(body.bannerActive),
          ":text": String(body.bannerText || "").slice(0, 180),
          ":u": new Date().toISOString()
        },
        ReturnValues: "ALL_NEW"
      }));
      return json(200, { meta: res.Attributes });
    }

    if (method === "POST" && path === "/rates") {
      const id = String(body.id || Date.now().toString(36)).slice(0, 16);
      const item = {
        pk,
        sk: `RATE#${id}`,
        id,
        category: String(body.category || "OPD").slice(0, 20),
        en: String(body.en || "").slice(0, 80),
        mr: String(body.mr || "").slice(0, 80),
        hi: String(body.hi || "").slice(0, 80),
        price: Math.max(0, Number(body.price || 0))
      };
      await ddb.send(new PutCommand({ TableName: TABLE, Item: item }));
      return json(200, { rate: item });
    }

    if (method === "POST" && path === "/bills") {
      const lineItems = Array.isArray(body.items) ? body.items : [];
      if (lineItems.length === 0) return json(400, { error: "Bill needs at least one item" });
      const total = lineItems.reduce((sum, i) => sum + Number(i.price || 0) * Number(i.qty || 1), 0);
      const createdAt = new Date().toISOString();
      const billId = `INV-${today.replaceAll("-", "")}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const item = {
        pk,
        sk: `BILL#${today}#${createdAt}#${billId}`,
        billId,
        patientName: String(body.patientName || "Walk-in Patient").slice(0, 60),
        phone: String(body.phone || "").replace(/\D/g, "").slice(0, 12),
        items: lineItems,
        total,
        mode: body.mode === "UPI" ? "UPI" : "CASH",
        consentKey: body.consentKey || null,
        createdAt
      };
      await ddb.send(new PutCommand({ TableName: TABLE, Item: item }));
      return json(201, { bill: item });
    }

    if (method === "POST" && path === "/consent/upload-url") {
      const fileKey = `consents/${clinicId}/${today}/${Date.now()}.pdf`;
      const cmd = new PutObjectCommand({
        Bucket: BUCKET,
        Key: fileKey,
        ContentType: "application/pdf"
      });
      const uploadUrl = await getSignedUrl(s3, cmd, { expiresIn: 300 });
      return json(200, { uploadUrl, fileKey });
    }

    if (method === "POST" && path === "/consent/view-url") {
      const fileKey = String(body.fileKey || "");
      if (!fileKey.startsWith(`consents/${clinicId}/`)) {
        return json(400, { error: "Invalid file key" });
      }
      const viewUrl = await getSignedUrl(s3, new GetObjectCommand({ Bucket: BUCKET, Key: fileKey }), { expiresIn: 900 });
      return json(200, { viewUrl });
    }

    if (method === "POST" && path === "/digest/send") {
      const result = await sendDailyDigest(clinicId);
      if (!result.sent) return json(400, { error: result.reason });
      return json(200, { digest: result });
    }

    return json(404, { error: "Route not found", method, path });
  } catch (err) {
    console.error(err);
    return json(500, { error: "Server error", detail: err.message });
  }
};
