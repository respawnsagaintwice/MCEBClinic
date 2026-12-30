import { sendDailyDigest } from "./digest.mjs";

export const handler = async () => {
  const clinicId = process.env.DEFAULT_CLINIC_ID || "demo";
  const result = await sendDailyDigest(clinicId);
  console.log("9 PM digest result:", JSON.stringify(result));
  return result;
};
