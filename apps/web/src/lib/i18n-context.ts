import { createContext, useContext } from 'react';
import type { LanguageCode } from '@dharti/shared';

export const DICTIONARY = {
  en: {
    brandName: 'Dharti Agri Rentals',
    brandTagline: '40 Villages · Indore Basin',
    navDashboard: 'Owner Dashboard',
    navInbox: 'Request Inbox',
    navScheduler: 'Scheduler & Queue',
    navJobCard: 'Operator Job Card',
    navBilling: 'Bills & Dues',
    navTools: 'Small Tools Desk',
    navMaintenance: 'Fleet & Maintenance',
    navWhatsApp: 'WhatsApp Log',
    navSettings: 'Owner Settings',
    demoDataBadge: 'Demo Fleet & Villages Seeded',
    supabaseMissingTitle: 'Supabase Project Connection Pending',
    supabaseMissingBody:
      'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in apps/web/.env.local once your new Supabase project is linked.',
    whatsappSimulate: 'WhatsApp: SIMULATE',
    noGstNotice: 'Agri Machinery Hire · 0% GST',
    signInTitle: 'Staff Sign In',
    signInSubtitle: 'Farmers never log in — they receive Hindi WhatsApp updates & OTPs.',
    emailLabel: 'Work Email',
    passwordLabel: 'Password',
    signInButton: 'Sign In',
    signOutButton: 'Sign Out',
    loadingText: 'Loading farm operations...',
    emptyText: 'No records found yet.',
    errorText: 'Could not load records.',
    darkMode: 'Dark',
    lightMode: 'Light',
    phase1Title: 'Phase 1 Foundation Ready',
    phase1Subtitle:
      'Database migrations, server-side overlap exclusion constraints, integer-paise billing, RLS policies, and the Dharti design system are active.',
  },
  hi: {
    brandName: 'धरती कृषि रेंटल्स',
    brandTagline: '40 गाँव · इंदौर क्षेत्र',
    navDashboard: 'मालिक डैशबोर्ड',
    navInbox: 'बुकिंग इनबॉक्स',
    navScheduler: 'शेड्यूलर व कतार',
    navJobCard: 'ऑपरेटर जॉब कार्ड',
    navBilling: 'बिल व बकाया',
    navTools: 'छोटे औजार डेस्क',
    navMaintenance: 'मशीन व मरम्मत',
    navWhatsApp: 'व्हाट्सएप लॉग',
    navSettings: 'रेट व सेटिंग्स',
    demoDataBadge: 'डेमो फ्लीट व गाँव लोड',
    supabaseMissingTitle: 'सुपाबेस प्रोजेक्ट लिंक बाकी है',
    supabaseMissingBody:
      'नया सुपाबेस प्रोजेक्ट लिंक करने के बाद apps/web/.env.local में VITE_SUPABASE_URL और VITE_SUPABASE_ANON_KEY जोड़ें।',
    whatsappSimulate: 'व्हाट्सएप: सिमुलेट मोड',
    noGstNotice: 'कृषि यंत्र किराया · 0% जीएसटी',
    signInTitle: 'स्टाफ लॉगिन',
    signInSubtitle: 'किसानों को लॉगिन की जरूरत नहीं — उन्हें हिंदी में व्हाट्सएप संदेश व OTP मिलते हैं।',
    emailLabel: 'ईमेल',
    passwordLabel: 'पासवर्ड',
    signInButton: 'लॉगिन करें',
    signOutButton: 'लॉगआउट',
    loadingText: 'डेटा लोड हो रहा है...',
    emptyText: 'अभी कोई रिकॉर्ड उपलब्ध नहीं है।',
    errorText: 'डेटा लोड करने में समस्या आई।',
    darkMode: 'डार्क',
    lightMode: 'लाइट',
    phase1Title: 'चरण 1 आधार तैयार',
    phase1Subtitle:
      'डेटाबेस स्कीमा, डबल-बुकिंग रोकथाम, पैसे आधारित बिलिंग, RLS सुरक्षा और धरती डिज़ाइन सिस्टम सक्रिय हैं।',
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
