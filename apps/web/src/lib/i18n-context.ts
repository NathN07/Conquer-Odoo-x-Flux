import { createContext, useContext } from 'react';
import type { LanguageCode } from '@dharti/shared';

export const DICTIONARY = {
  en: {
    brandName: 'Dharti Agri Rentals',
    brandTagline: '40 Villages · Indore Basin',
    navDashboard: 'Owner Dashboard',
    navManagerHome: 'Manager Home',
    navInbox: 'Request Inbox',
    navScheduler: 'Scheduler & Queue',
    navJobCard: 'Operator Job Card',
    navBilling: 'Bills & Dues',
    navFarmers: 'Farmers',
    navTools: 'Small Tools Desk',
    navMaintenance: 'Fleet & Maintenance',
    navWhatsApp: 'WhatsApp Log',
    navStaff: 'Staff',
    navSettings: 'Rates & Settings',
    whatsappSimulate: 'WhatsApp: Demo Mode',
    noGstNotice: 'Farm Hire · No GST',
    signInTitle: 'Staff Sign In',
    signInProductLine: 'Every call, machine, job card, and rupee in one place.',
    signInSubtitle: 'Staff & owner sign in here. Farmers log in with OTP in the mobile app (WhatsApp is in simulate mode).',
    emailLabel: 'Work Email',
    passwordLabel: 'Password',
    signInButton: 'Sign In',
    signOutButton: 'Sign Out',
    loadingText: 'Loading farm operations...',
    emptyText: 'No records found yet.',
    errorText: 'Could not load records.',
    darkMode: 'Dark',
    lightMode: 'Light',
    // Dashboard
    dashTitle: 'Owner Dashboard',
    dashSubtitle: 'Today’s earnings, pending dues, idle machines, and running costs at a glance.',
    dashCopySummary: 'Share Summary',
    dashExportCsv: 'Download CSV',
    dashCopied: 'Summary copied — ready to paste in WhatsApp.',
    kpiBilled: 'Total Billed',
    kpiBilledSub: 'No GST on farm hire',
    kpiCollected: 'Money Received',
    kpiCollectedSub: 'Cash, UPI & Mandi',
    kpiDues: 'Pending Dues',
    kpiDuesSub: 'Across villages',
    kpiQueue: 'Open Requests',
    kpiQueueSub: 'scheduled · reviews',
    serviceAlertTitle: 'Machines Due for Service',
    chartMachineTitle: 'Earnings vs Diesel & Repair Cost (₹)',
    chartVillageTitle: 'Pending Dues by Village (₹)',
    whoOwesTitle: 'Who Owes Us',
    whoOwesEmpty: 'All farmer bills are settled.',
    idleMachinesTitle: 'Idle Machines Available Now',
    idleMachinesEmpty: 'All tractors and harvesters are currently busy.',
    setupPendingTitle: 'Connect Your Account',
    setupPendingBody: 'Add your project URL and key in apps/web/.env.local to load live farm data.',
    rateCardTitle: 'Standard Rental Rates (No GST)',
  },
  hi: {
    brandName: 'धरती कृषि रेंटल्स',
    brandTagline: '40 गाँव · इंदौर क्षेत्र',
    navDashboard: 'मालिक डैशबोर्ड',
    navManagerHome: 'प्रबंधक होम',
    navInbox: 'बुकिंग इनबॉक्स',
    navScheduler: 'शेड्यूल और कतार',
    navJobCard: 'ऑपरेटर जॉब कार्ड',
    navBilling: 'बिल और बकाया',
    navFarmers: 'किसान',
    navTools: 'छोटे औजार',
    navMaintenance: 'मशीन और मरम्मत',
    navWhatsApp: 'व्हाट्सएप संदेश',
    navStaff: 'स्टाफ',
    navSettings: 'रेट और सेटिंग्स',
    whatsappSimulate: 'व्हाट्सएप: डेमो मोड',
    noGstNotice: 'कृषि किराया · बिना जीएसटी',
    signInTitle: 'स्टाफ लॉगिन',
    signInProductLine: 'हर कॉल, मशीन, जॉब कार्ड और हिसाब — एक ही जगह।',
    signInSubtitle: 'स्टाफ और मालिक यहाँ साइन इन करें। किसान मोबाइल ऐप में OTP से लॉग इन करते हैं (WhatsApp सिमुलेट मोड में है)।',
    emailLabel: 'ईमेल',
    passwordLabel: 'पासवर्ड',
    signInButton: 'अंदर जाएं',
    signOutButton: 'लॉगआउट',
    loadingText: 'जानकारी लोड हो रही है...',
    emptyText: 'अभी कोई जानकारी नहीं है।',
    errorText: 'जानकारी लोड नहीं हो पाई।',
    darkMode: 'डार्क',
    lightMode: 'लाइट',
    // Dashboard
    dashTitle: 'मालिक डैशबोर्ड',
    dashSubtitle: 'कुल कमाई, बाकी पैसे, खाली मशीनें और डीजल खर्च — सब एक नज़र में।',
    dashCopySummary: 'हिसाब शेयर करें',
    dashExportCsv: 'CSV डाउनलोड',
    dashCopied: 'हिसाब कॉपी हो गया — व्हाट्सएप पर भेजने के लिए तैयार।',
    kpiBilled: 'कुल बिल बने',
    kpiBilledSub: 'कृषि कार्य पर कोई जीएसटी नहीं',
    kpiCollected: 'मिला पैसा',
    kpiCollectedSub: 'नकद, UPI और मंडी',
    kpiDues: 'बाकी पैसे',
    kpiDuesSub: 'गाँवों में बकाया',
    kpiQueue: 'नए अनुरोध',
    kpiQueueSub: 'तय बुकिंग · जांच बाकी',
    serviceAlertTitle: 'इन मशीनों की सर्विस बाकी है',
    chartMachineTitle: 'मशीन के हिसाब से कमाई बनाम डीजल व मरम्मत (₹)',
    chartVillageTitle: 'गाँव के हिसाब से बकाया (₹)',
    whoOwesTitle: 'किस पर कितना बकाया है',
    whoOwesEmpty: 'सभी किसानों का हिसाब चुकता है।',
    idleMachinesTitle: 'अभी खाली खड़ी मशीनें',
    idleMachinesEmpty: 'अभी सभी ट्रैक्टर और हार्वेस्टर काम पर हैं।',
    setupPendingTitle: 'प्रोजेक्ट जोड़ें',
    setupPendingBody: 'लाइव डेटा देखने के लिए apps/web/.env.local में प्रोजेक्ट की जानकारी जोड़ें।',
    rateCardTitle: 'किराए के तय रेट (बिना जीएसटी)',
  },
} as const;

export type TranslationKey = keyof (typeof DICTIONARY)['en'];

export interface I18nContextValue {
  lang: LanguageCode;
  setLang: (lang: LanguageCode) => void;
  t: (key: TranslationKey) => string;
}

export const I18nContext = createContext<I18nContextValue | null>(null);

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
