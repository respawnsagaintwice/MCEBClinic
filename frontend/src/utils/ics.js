export const DOSE_SLOTS = [
  { key: "morning", time: "09:00", icon: "☀️", en: "Morning", mr: "सकाळी", hi: "सुबह" },
  { key: "afternoon", time: "14:00", icon: "🌤️", en: "Afternoon", mr: "दुपारी", hi: "दोपहर" },
  { key: "night", time: "21:00", icon: "🌙", en: "Night", mr: "रात्री", hi: "रात" }
];

export const MEAL_LABELS = {
  after: { en: "After food", mr: "जेवणानंतर", hi: "खाने के बाद" },
  before: { en: "Before food", mr: "जेवणापूर्वी", hi: "खाने से पहले" },
  sos: { en: "As needed", mr: "आवश्यकतेनुसार", hi: "ज़रूरत पड़ने पर" }
};

export const todayIST = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

export const addDaysIST = (baseDateStr, days) => {
  const base = new Date(`${baseDateStr}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + Number(days || 0));
  return base.toISOString().slice(0, 10);
};

const toUtcStamp = (dateObj) =>
  dateObj.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

const istDate = (dateStr, hhmm) => new Date(`${dateStr}T${hhmm}:00+05:30`);

const esc = (str) =>
  String(str || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");

export function downloadRxIcs({
  clinicName,
  doctorName,
  rxItems,
  followUpDays,
  advice
}) {
  const nowStamp = toUtcStamp(new Date());
  const startDate = todayIST();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Clinic Ready MH//Rx Reminder//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH"
  ];

  const pushEvent = ({ uid, start, end, summary, description, rrule, alarmTrigger }) => {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${uid}@clinicreadymh.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${toUtcStamp(start)}`);
    lines.push(`DTEND:${toUtcStamp(end)}`);
    if (rrule) lines.push(`RRULE:${rrule}`);
    lines.push(`SUMMARY:${esc(summary)}`);
    lines.push(`DESCRIPTION:${esc(description)}`);
    lines.push("BEGIN:VALARM");
    lines.push(`TRIGGER:${alarmTrigger}`);
    lines.push("ACTION:DISPLAY");
    lines.push(`DESCRIPTION:${esc(summary)}`);
    lines.push("END:VALARM");
    lines.push("END:VEVENT");
  };

  rxItems.forEach((item, idx) => {
    if (item.meal === "sos") return;
    const days = Math.max(1, Math.min(90, Number(item.days) || 1));
    const mealText = MEAL_LABELS[item.meal] || MEAL_LABELS.after;
    DOSE_SLOTS.forEach((slot) => {
      if (!item[slot.key]) return;
      const start = istDate(startDate, slot.time);
      const end = new Date(start.getTime() + 15 * 60 * 1000);
      pushEvent({
        uid: `med-${Date.now()}-${idx}-${slot.key}`,
        start,
        end,
        summary: `${slot.icon} ${item.name} (${mealText.en})`,
        description: `${clinicName} (${doctorName})\n${slot.mr} / ${slot.hi} / ${slot.en}\n${mealText.mr} | ${mealText.hi} | ${mealText.en}${advice ? `\nAdvice: ${advice}` : ""}`,
        rrule: `FREQ=DAILY;COUNT=${days}`,
        alarmTrigger: "PT0M"
      });
    });
  });

  const fDays = Number(followUpDays || 0);
  if (fDays > 0) {
    const fDate = addDaysIST(startDate, fDays);
    const start = istDate(fDate, "10:00");
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    pushEvent({
      uid: `followup-${Date.now()}`,
      start,
      end,
      summary: `Clinic Follow-up: ${clinicName}`,
      description: `Scheduled follow-up visit with ${doctorName}.${advice ? `\nNote: ${advice}` : ""}`,
      alarmTrigger: "-P1D"
    });
  }

  lines.push("END:VCALENDAR");

  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `clinic-reminder-${startDate}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
