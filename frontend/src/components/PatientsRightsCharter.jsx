const HEADINGS = {
  en: "Charter of Patients' Rights",
  mr: "रुग्ण हक्क सनद",
  hi: "रोगी अधिकार चार्टर"
};

const RIGHTS = [
  {
    en: "Right to view standard rates, doctor qualifications, and clinic registration details before treatment.",
    mr: "उपचारापूर्वी सामान्य दरपत्रक, डॉक्टरांची पात्रता व नोंदणी तपशील पाहण्याचा हक्क.",
    hi: "उपचार से पहले सामान्य दर सूची, डॉक्टर की योग्यता और पंजीकरण विवरण देखने का अधिकार।"
  },
  {
    en: "Right to receive an itemised bill for every payment, with a breakdown on request.",
    mr: "प्रत्येक पेमेंटसाठी तपशीलवार (आयटमाइज्ड) बिल मिळण्याचा हक्क.",
    hi: "प्रत्येक भुगतान के लिए विस्तृत (आइटमाइज्ड) बिल प्राप्त करने का अधिकार।"
  },
  {
    en: "Right to a written estimate and consent before additional non-emergency procedures.",
    mr: "तातडीची नसलेली अतिरिक्त प्रक्रिया करण्यापूर्वी लेखी अंदाज व संमतीचा हक्क.",
    hi: "गैर-आपातकालीन अतिरिक्त प्रक्रिया से पहले लिखित अनुमान और सहमति का अधिकार।"
  },
  {
    en: "Right to clear explanations of treatment options, expected risks, and alternatives.",
    mr: "उपचार पर्याय, संभाव्य धोके व पर्यायी उपायांची स्पष्ट माहिती मिळण्याचा हक्क.",
    hi: "उपचार विकल्पों, संभावित जोखिमों और अन्य विकल्पों की स्पष्ट जानकारी का अधिकार।"
  },
  {
    en: "Right to privacy during examination and confidential handling of medical records.",
    mr: "तपासणीदरम्यान गोपनीयता आणि वैद्यकीय नोंदींच्या सुरक्षिततेचा हक्क.",
    hi: "जांच के दौरान निजता और चिकित्सा रिकॉर्ड की गोपनीयता का अधिकार।"
  },
  {
    en: "Right to respectful treatment without discrimination.",
    mr: "कोणत्याही भेदभावाशिवाय सन्मानपूर्वक उपचार मिळण्याचा हक्क.",
    hi: "बिना किसी भेदभाव के सम्मानजनक उपचार का अधिकार।"
  },
  {
    en: "Right to copies of prescriptions, investigation reports, and visit summaries.",
    mr: "प्रिस्क्रिप्शन, तपासणी अहवाल व भेटीच्या सारांशाची प्रत मिळण्याचा हक्क.",
    hi: "प्रिस्क्रिप्शन, जांच रिपोर्ट और विज़िट सारांश की प्रति पाने का अधिकार।"
  },
  {
    en: "Right to immediate stabilizing care in emergencies and clear grievance contact info.",
    mr: "आणीबाणीत तात्काळ प्राथमिक उपचार आणि तक्रार निवारण माहितीचा हक्क.",
    hi: "आपात स्थिति में तत्काल प्राथमिक उपचार और शिकायत निवारण जानकारी का अधिकार।"
  }
];

export default function PatientsRightsCharter({ clinicMeta, lang, isPrintActive }) {
  return (
    <div className={`card print-charter ${isPrintActive ? "" : "no-print"}`}>
      <div className="topbar" style={{ borderBottom: "2px solid #0f6e5c", paddingBottom: 8, marginBottom: 10 }}>
        <div>
          <h3 style={{ margin: 0, color: "#0f6e5c" }}>{HEADINGS[lang] || HEADINGS.en}</h3>
          <div style={{ fontSize: 12, color: "#4e6b64" }}>
            {clinicMeta.clinicName} • {clinicMeta.doctorName} ({clinicMeta.regNo})
          </div>
        </div>
        <div style={{ fontSize: 11, color: "#4e6b64" }}>MR / HI / EN</div>
      </div>

      <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.55 }}>
        {RIGHTS.map((item, idx) => (
          <li key={idx} style={{ marginBottom: 8 }}>
            <div><strong>{item[lang] || item.en}</strong></div>
            {lang !== "en" && (
              <div style={{ fontSize: 12, color: "#4e6b64" }}>{item.en}</div>
            )}
          </li>
        ))}
      </ol>

      <div style={{ fontSize: 11, color: "#6a807a", marginTop: 10 }}>
        Draft summary for prototype display — replace with the exact text notified in the Maharashtra Official Gazette once published.
      </div>
    </div>
  );
}
