import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const translations = {
  'Loading Painter Record...': ['Painter Record लोड हो रहा है...', 'Loading Painter Record...'],
  'Server se connection nahi ho paaya. Refresh karke try karein.': [
    'सर्वर से कनेक्शन नहीं हो पाया। रिफ्रेश करके फिर कोशिश करें।',
    'Could not connect to the server. Refresh and try again.',
  ],
  'Server se connection nahi ho paaya. Dobara try karein.': [
    'सर्वर से कनेक्शन नहीं हो पाया। फिर कोशिश करें।',
    'Could not connect to the server. Please try again.',
  ],
  'Login nahi ho paaya.': ['लॉगिन नहीं हो पाया।', 'Login failed.'],
  'Logout nahi ho paaya. Dobara try karein.': [
    'लॉगआउट नहीं हो पाया। फिर कोशिश करें।',
    'Logout failed. Please try again.',
  ],
  'Admin login': ['एडमिन लॉगिन', 'Admin login'],
  Username: ['यूज़रनेम', 'Username'],
  Password: ['पासवर्ड', 'Password'],
  'Is phone par login yaad rakho (Logout tak)': [
    'इस फ़ोन पर लॉगिन याद रखें (लॉगआउट तक)',
    'Keep me logged in on this phone (until logout)',
  ],
  'Password store nahi hota; app khulte hi auto-login hoga.': [
    'पासवर्ड सेव नहीं होता; ऐप खुलते ही ऑटो-लॉगिन होगा।',
    'Your password is not stored; the app will log in automatically when opened.',
  ],
  Login: ['लॉगिन', 'Login'],
  Dashboard: ['डैशबोर्ड', 'Dashboard'],
  'Daily Attendance': ['दैनिक हाज़िरी', 'Daily Attendance'],
  'Workers List': ['मज़दूरों की सूची', 'Workers List'],
  'Thekedar Register': ['ठेकेदार रजिस्टर', 'Contractor Register'],
  'Switch to Day Mode': ['दिन मोड चालू करें', 'Switch to Day Mode'],
  'Switch to Night Mode': ['रात मोड चालू करें', 'Switch to Night Mode'],
  Notifications: ['सूचनाएँ', 'Notifications'],
  'Activity Notifications': ['गतिविधि सूचनाएँ', 'Activity Notifications'],
  'Clear all': ['सभी हटाएँ', 'Clear all'],
  'Close notifications': ['सूचनाएँ बंद करें', 'Close notifications'],
  Close: ['बंद करें', 'Close'],
  'No new notifications': ['कोई नई सूचना नहीं', 'No new notifications'],
  Logout: ['लॉगआउट', 'Logout'],
  'Workers ki haazri aur salary deductions': [
    'मज़दूरों की हाज़िरी और वेतन कटौती',
    'Worker attendance and salary deductions',
  ],
  'Total Workers': ['कुल मज़दूर', 'Total Workers'],
  'Today Present': ['आज उपस्थित', 'Present Today'],
  'Mark Today Attendance': ['आज की हाज़िरी लगाएँ', 'Mark Today’s Attendance'],
  'Kaun aaya, kaun chutti par hai': [
    'कौन आया, कौन छुट्टी पर है',
    'See who is present and who is absent',
  ],
  'Salary Deduction': ['वेतन कटौती', 'Salary Deduction'],
  'Worker chunein aur salary se deduction karein': [
    'मज़दूर चुनें और वेतन से कटौती दर्ज करें',
    'Select a worker and record a salary deduction',
  ],
  Payment: ['भुगतान', 'Payment'],
  'Worker ko diye gaye paison ka record': [
    'मज़दूर को दिए गए पैसों का रिकॉर्ड',
    'Record of payments made to workers',
  ],
  'Sabhi workers aur unki monthly details': [
    'सभी मज़दूर और उनका मासिक विवरण',
    'All workers and their monthly details',
  ],
  'Mark All Present': ['सभी को उपस्थित करें', 'Mark All Present'],
  Present: ['उपस्थित', 'Present'],
  Half: ['आधा दिन', 'Half Day'],
  Chutti: ['छुट्टी', 'Absent'],
  Clear: ['हटाएँ', 'Clear'],
  'Clear attendance': ['हाज़िरी हटाएँ', 'Clear attendance'],
  'Manage Workers': ['मज़दूरों का प्रबंधन', 'Manage Workers'],
  Done: ['हो गया', 'Done'],
  Edit: ['बदलें', 'Edit'],
  'Add New Worker': ['नया मज़दूर जोड़ें', 'Add New Worker'],
  'No phone': ['फ़ोन नंबर नहीं', 'No phone'],
  Rate: ['दैनिक मज़दूरी', 'Rate'],
  day: ['दिन', 'day'],
  Days: ['दिन', 'Days'],
  Remove: ['हटाएँ', 'Remove'],
  'Monthly Attendance Register': ['मासिक हाज़िरी रजिस्टर', 'Monthly Attendance Register'],
  'P = Present (1)': ['P = उपस्थित (1 दिन)', 'P = Present (1 day)'],
  'H = Half Day (0.5)': ['H = आधा दिन (0.5)', 'H = Half Day (0.5)'],
  'A = Chutti (0)': ['A = छुट्टी (0)', 'A = Absent (0)'],
  Worker: ['मज़दूर', 'Worker'],
  Total: ['कुल', 'Total'],
  'Edit Worker': ['मज़दूर का विवरण बदलें', 'Edit Worker'],
  'Add Worker': ['मज़दूर जोड़ें', 'Add Worker'],
  'Worker Name *': ['मज़दूर का नाम *', 'Worker Name *'],
  Phone: ['फ़ोन नंबर', 'Phone'],
  'Daily Rate (₹) *': ['दैनिक मज़दूरी (₹) *', 'Daily Rate (₹) *'],
  'Work Type': ['काम का प्रकार', 'Work Type'],
  'Wall Painter, Putty, Primer': [
    'दीवार पेंटर, पुट्टी, प्राइमर',
    'Wall Painter, Putty, Primer',
  ],
  'e.g., Ramesh Kumar': ['जैसे, रमेश कुमार', 'e.g., Ramesh Kumar'],
  Cancel: ['रद्द करें', 'Cancel'],
  'Save Worker': ['मज़दूर सेव करें', 'Save Worker'],
  'Kya aap is worker ko remove karna chahte hain?': [
    'क्या आप इस मज़दूर को हटाना चाहते हैं?',
    'Are you sure you want to remove this worker?',
  ],
  'Worker update ho gaya!': ['मज़दूर का विवरण अपडेट हो गया!', 'Worker updated!'],
  'Naya worker add ho gaya!': ['नया मज़दूर जोड़ दिया गया!', 'New worker added!'],
  'Worker remove ho gaya': ['मज़दूर हटा दिया गया', 'Worker removed'],
  'Sabhi workers Present mark ho gaye!': [
    'सभी मज़दूर उपस्थित दर्ज हो गए!',
    'All workers marked present!',
  ],
  'Painter Record': ['Painter Record', 'Painter Record'],
  'Workers ki attendance, salary deductions aur payments ka hisaab ek jagah.': [
    'मज़दूरों की हाज़िरी, वेतन कटौती और भुगतान का हिसाब एक जगह।',
    'Track worker attendance, salary deductions, and payments in one place.',
  ],
  'Loading worker attendance...': ['मज़दूर की हाज़िरी लोड हो रही है...', 'Loading worker attendance...'],
  'Total Attendance': ['कुल हाज़िरी', 'Total Attendance'],
  'Attendance Summary': ['हाज़िरी का सारांश', 'Attendance Summary'],
  'Attendance Type': ['हाज़िरी का प्रकार', 'Attendance Type'],
  'Total Full Day Present': ['कुल पूरे दिन उपस्थित', 'Total Full Days Present'],
  'Total Half Day': ['कुल आधे दिन', 'Total Half Days'],
  'Total Absent (Chutti)': ['कुल अनुपस्थित (छुट्टी)', 'Total Absent (Leave)'],
  'Present (Full Day)': ['उपस्थित (पूरा दिन)', 'Present (Full Day)'],
  'Half Day (Aadhi Chutti)': ['आधा दिन', 'Half Day'],
  'Absent (Chutti)': ['अनुपस्थित (छुट्टी)', 'Absent (Leave)'],
  'Worker-wise deduction records': ['मज़दूर के अनुसार कटौती का रिकॉर्ड', 'Worker-wise deduction records'],
  'Add Deduction': ['कटौती जोड़ें', 'Add Deduction'],
  'Pehle Workers List mein worker add karein.': [
    'पहले मज़दूरों की सूची में मज़दूर जोड़ें।',
    'Add a worker to the list first.',
  ],
  'Deduction Amount (₹)': ['कटौती की राशि (₹)', 'Deduction Amount (₹)'],
  Date: ['तारीख', 'Date'],
  'Reason / Note (optional)': ['कारण / टिप्पणी (वैकल्पिक)', 'Reason / Note (optional)'],
  'Reason for deduction': ['कटौती का कारण', 'Reason for deduction'],
  'Save Deduction': ['कटौती सेव करें', 'Save Deduction'],
  'Saving...': ['सेव हो रहा है...', 'Saving...'],
  'Deduction History': ['कटौती का इतिहास', 'Deduction History'],
  Reason: ['कारण', 'Reason'],
  Action: ['कार्रवाई', 'Action'],
  'Loading deductions...': ['कटौती लोड हो रही है...', 'Loading deductions...'],
  'Abhi koi deduction record nahi hai.': ['अभी कटौती का कोई रिकॉर्ड नहीं है।', 'No deduction records yet.'],
  'Data load nahi hua. Page refresh karke try karein.': [
    'डेटा लोड नहीं हुआ। पेज रिफ्रेश करके फिर कोशिश करें।',
    'Could not load data. Refresh the page and try again.',
  ],
  'Deduction save nahi hui.': ['कटौती सेव नहीं हुई।', 'Could not save deduction.'],
  'Deduction save ho gayi.': ['कटौती सेव हो गई।', 'Deduction saved.'],
  'Deduction delete nahi hui.': ['कटौती हटाई नहीं गई।', 'Could not delete deduction.'],
  'Deduction delete ho gayi.': ['कटौती हटा दी गई।', 'Deduction deleted.'],
  'Deduction delete nahi hui. Dobara try karein.': [
    'कटौती हटाई नहीं गई। फिर कोशिश करें।',
    'Could not delete deduction. Please try again.',
  ],
  'Delete deduction': ['कटौती हटाएँ', 'Delete deduction'],
  'Record Payment': ['भुगतान दर्ज करें', 'Record Payment'],
  'Worker ko diye gaye paison ka record': ['मज़दूर को दिए गए पैसों का रिकॉर्ड', 'Record of payments made to workers'],
  'Pehle salary calculate karein.': ['पहले वेतन की गणना करें।', 'Calculate the salary first.'],
  'Attendance aur deductions load hone ka wait karein.': [
    'हाज़िरी और कटौती लोड होने तक प्रतीक्षा करें।',
    'Wait for attendance and deductions to load.',
  ],
  'Present days 0.5 ke step mein aur rate/deduction poore rupees mein bharein.': [
    'उपस्थित दिन 0.5 के चरण में और मज़दूरी/कटौती पूरी रुपये में भरें।',
    'Enter present days in 0.5 increments and rate/deduction as whole rupees.',
  ],
  'Payment save nahi hua.': ['भुगतान सेव नहीं हुआ।', 'Could not save payment.'],
  'Payment save ho gaya.': ['भुगतान सेव हो गया।', 'Payment saved.'],
  'Payment delete nahi hua.': ['भुगतान रिकॉर्ड हटाया नहीं गया।', 'Could not delete payment.'],
  'Payment delete ho gaya.': ['भुगतान रिकॉर्ड हटा दिया गया।', 'Payment deleted.'],
  'Payment History': ['भुगतान का इतिहास', 'Payment History'],
  'Payment Date / Salary Period': ['भुगतान तारीख / वेतन अवधि', 'Payment Date / Salary Period'],
  Amount: ['राशि', 'Amount'],
  'Loading payments...': ['भुगतान लोड हो रहा है...', 'Loading payments...'],
  'Abhi koi payment record nahi hai.': ['अभी भुगतान का कोई रिकॉर्ड नहीं है।', 'No payment records yet.'],
  'Salary Calculator': ['वेतन कैलकुलेटर', 'Salary Calculator'],
  Apply: ['लागू करें', 'Apply'],
  'Total Present Days': ['कुल उपस्थित दिन', 'Total Present Days'],
  'Per Day Rate': ['प्रति दिन मज़दूरी', 'Per Day Rate'],
  Deduction: ['कटौती', 'Deduction'],
  Calculate: ['गणना करें', 'Calculate'],
  'Total Salary': ['कुल वेतन', 'Total Salary'],
  'Save Payment': ['भुगतान सेव करें', 'Save Payment'],
  'Delete payment': ['भुगतान हटाएँ', 'Delete payment'],
  Today: ['आज', 'Today'],
  'Back to dashboard': ['डैशबोर्ड पर वापस जाएँ', 'Back to dashboard'],
  'Daily Rate': ['दैनिक मज़दूरी', 'Daily Rate'],
  'Total Days': ['कुल दिन', 'Total Days'],
  'Start Date': ['शुरुआत की तारीख', 'Start Date'],
  'End Date': ['अंतिम तारीख', 'End Date'],
  'Loading...': ['लोड हो रहा है...', 'Loading...'],
  'Attendance ya deduction load nahi hui.': [
    'हाज़िरी या कटौती लोड नहीं हुई।',
    'Could not load attendance or deductions.',
  ],
  'Attendance ya deduction load nahi hui. Dobara try karein.': [
    'हाज़िरी या कटौती लोड नहीं हुई। फिर कोशिश करें।',
    'Could not load attendance or deductions. Please try again.',
  ],
  'Payment save nahi hua. Dobara try karein.': [
    'भुगतान सेव नहीं हुआ। फिर कोशिश करें।',
    'Could not save payment. Please try again.',
  ],
  'Payment delete nahi hua. Dobara try karein.': [
    'भुगतान रिकॉर्ड हटाया नहीं गया। फिर कोशिश करें।',
    'Could not delete payment. Please try again.',
  ],
  'Salary deduction save ho gayi.': ['वेतन कटौती सेव हो गई।', 'Salary deduction saved.'],
  'Deduction save nahi hui. Dobara try karein.': [
    'कटौती सेव नहीं हुई। फिर कोशिश करें।',
    'Could not save deduction. Please try again.',
  ],
  'Select worker for payment history': [
    'भुगतान इतिहास के लिए मज़दूर चुनें',
    'Select worker for payment history',
  ],
  'Select worker for deduction history': [
    'कटौती इतिहास के लिए मज़दूर चुनें',
    'Select worker for deduction history',
  ],
  'Wall Painter': ['दीवार पेंटर', 'Wall Painter'],
  'Putty & Primer': ['पुट्टी और प्राइमर', 'Putty & Primer'],
  'Helper / Primer': ['सहायक / प्राइमर', 'Helper / Primer'],
  'Texture & Design': ['टेक्सचर और डिज़ाइन', 'Texture & Design'],
  'Exterior Painter': ['बाहरी पेंटिंग', 'Exterior Painter'],
  'Interior Painter': ['अंदरूनी पेंटिंग', 'Interior Painter'],
  'Painter Record ready hai!': ['Painter Record तैयार है!', 'Painter Record is ready!'],
  'Just now': ['अभी', 'Just now'],
  'Attendance save nahi hui.': ['हाज़िरी सेव नहीं हुई।', 'Could not save attendance.'],
  'Attendance clear nahi hui.': ['हाज़िरी नहीं हटाई गई।', 'Could not clear attendance.'],
  'Mark all fail hua.': ['सभी को उपस्थित दर्ज नहीं कर पाए।', 'Could not mark all present.'],
  Vijaye: ['विजय', 'Vijaye'],
  Vijay: ['विजय', 'Vijay'],
  Mohit: ['मोहित', 'Mohit'],
  Surjeet: ['सुरजीत', 'Surjeet'],
  Arjun: ['अर्जुन', 'Arjun'],
  'Pandit ji': ['पंडित जी', 'Pandit ji'],
  Rahul: ['राहुल', 'Rahul'],
  Mahesh: ['महेश', 'Mahesh'],
  Ramesh: ['रमेश', 'Ramesh'],
  'Ramesh Kumar': ['रमेश कुमार', 'Ramesh Kumar'],
  Suresh: ['सुरेश', 'Suresh'],
  Vikash: ['विकास', 'Vikash'],
  Vikas: ['विकास', 'Vikas'],
  Pankaj: ['पंकज', 'Pankaj'],
  Amit: ['अमित', 'Amit'],
  Sumit: ['सुमित', 'Sumit'],
  Deepak: ['दीपक', 'Deepak'],
  Raju: ['राजू', 'Raju'],
  Sonu: ['सोनू', 'Sonu'],
  Manoj: ['मनोज', 'Manoj'],
  Anil: ['अनिल', 'Anil'],
  Ajay: ['अजय', 'Ajay'],
  Sanjay: ['संजय', 'Sanjay'],
  Rajesh: ['राजेश', 'Rajesh'],
  Dinesh: ['दिनेश', 'Dinesh'],
  Mukesh: ['मुकेश', 'Mukesh'],
  Jitendra: ['जितेंद्र', 'Jitendra'],
  Jitender: ['जितेंद्र', 'Jitender'],
  Pradeep: ['प्रदीप', 'Pradeep'],
  Santosh: ['संतोष', 'Santosh'],
  Ravi: ['रवि', 'Ravi'],
  Prakash: ['प्रकाश', 'Prakash'],
  Ashok: ['अशोक', 'Ashok'],
  'Suresh Yadav': ['सुरेश यादव', 'Suresh Yadav'],
  'Mahesh Verma': ['महेश वर्मा', 'Mahesh Verma'],
  'Rajesh Singh': ['राजेश सिंह', 'Rajesh Singh'],
  'Dinesh Sharma': ['दिनेश शर्मा', 'Dinesh Sharma'],
  'Mukesh Patel': ['मुकेश पटेल', 'Mukesh Patel'],
  'Vikash Gupta': ['विकास गुप्ता', 'Vikash Gupta'],
  'Anil Chauhan': ['अनिल चौहान', 'Anil Chauhan'],
  'Pappu Mistri': ['पप्पू मिस्त्री', 'Pappu Mistri'],
  'Sanjay Das': ['संजय दास', 'Sanjay Das'],
};

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    try {
      return localStorage.getItem('painter-record-language-choice') === 'en' ? 'en' : 'hi';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('painter-record-language-choice', language);
    } catch {
      // Language remains usable for this session if storage is unavailable.
    }
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t: (text) => translations[text]?.[language === 'hi' ? 0 : 1] ?? text,
    }),
    [language]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within LanguageProvider.');
  return context;
}
