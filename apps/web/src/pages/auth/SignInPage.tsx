import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import {
  ArrowDown,
  CalendarCheck2,
  CheckCircle2,
  CloudRain,
  IndianRupee,
  Languages,
  Moon,
  PhoneCall,
  ShieldCheck,
  Sprout,
  Sun,
  Tractor,
  Wheat,
  Wrench,
} from 'lucide-react';
import { Button, GlassCard, Input } from '../../components/ui/primitives';
import { useAuth } from '../../lib/auth-context';
import { useI18n } from '../../lib/i18n-context';
import { supabase } from '../../lib/supabase';
import { useTheme } from '../../lib/theme-context';

export function SignInPage() {
  const { signInWithPassword } = useAuth();
  const { lang, setLang, t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cardMode, setCardMode] = useState<'signin' | 'register' | 'farmer'>('signin');

  // Staff registration state
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState<'manager' | 'operator' | 'mechanic'>('operator');

  // Farmer PIN state
  const [farmerPhone, setFarmerPhone] = useState('');
  const [farmerPin, setFarmerPin] = useState('');
  const [farmerPinConfirm, setFarmerPinConfirm] = useState('');
  const [farmerAuthMode, setFarmerAuthMode] = useState<'login' | 'register'>('login');
  const [farmerFullName, setFarmerFullName] = useState('');
  const [farmerVillageId, setFarmerVillageId] = useState('');
  const [villages, setVillages] = useState<Array<{ id: string; name_en: string; name_hi: string }>>([]);
  const [farmerAuthed, setFarmerAuthed] = useState(false);
  const [farmerService, setFarmerService] = useState('tractor_rotavator');
  const [farmerCrop, setFarmerCrop] = useState('Soybean');
  const [farmerAcres, setFarmerAcres] = useState('2.5');
  const [farmerDate, setFarmerDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [farmerSlots, setFarmerSlots] = useState<Array<{ label: string; available: boolean }>>([]);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [farmerRequests, setFarmerRequests] = useState<Array<{ id: string; service_type: string; status: string; preferred_date: string }>>([]);

  useEffect(() => {
    if (!supabase) return;
    void supabase
      .from('villages')
      .select('id, name_en, name_hi')
      .order('name_en')
      .then(({ data }) => {
        if (Array.isArray(data)) {
          setVillages(data as Array<{ id: string; name_en: string; name_hi: string }>);
        }
      });
  }, []);

  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroY = useTransform(scrollYProgress, [0, 1], [0, 48]);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.85], [1, 0.35]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    const res = await signInWithPassword(email.trim(), password);
    if (res.error) setError(res.error);
    setSubmitting(false);
  };

  const handleStaffRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    const { data, error: signUpErr } = await supabase.auth.signUp({
      email: regEmail.trim(),
      password: regPassword,
    });
    if (signUpErr) {
      setError(signUpErr.message);
      setSubmitting(false);
      return;
    }
    if (data.session) {
      const { error: rpcErr } = await supabase.rpc('request_staff_access', {
        p_full_name: regName.trim(),
        p_phone: regPhone.trim(),
        p_email: regEmail.trim(),
        p_requested_role: regRole,
      });
      if (rpcErr) {
        setError(rpcErr.message);
      } else {
        setNotice(
          lang === 'hi'
            ? 'अनुरोध भेजा गया। मालिक की स्वीकृति के बाद ही डेटा दिखेगा।'
            : 'Access requested. Your account is pending owner approval.',
        );
      }
    } else {
      setNotice(
        lang === 'hi'
          ? 'खाता बन गया। ईमेल सत्यापित करके साइन इन करें।'
          : 'Account created. Verify your email, then sign in.',
      );
    }
    setSubmitting(false);
  };

  const handleFarmerPinLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setSubmitting(true);
    setError(null);
    const cleanPhone = farmerPhone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone) || !/^\d{6}$/.test(farmerPin)) {
      setError('Enter a valid 10-digit mobile number and 6-digit PIN.');
      setSubmitting(false);
      return;
    }
    const { error: loginErr } = await supabase.auth.signInWithPassword({
      email: `farmer_${cleanPhone}@farmer.dharti.internal`,
      password: farmerPin,
    });
    if (loginErr) {
      setError('Wrong mobile number or PIN.');
    } else {
      setFarmerAuthed(true);
    }
    setSubmitting(false);
  };

  const handleFarmerPinRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setSubmitting(true);
    setError(null);
    if (farmerPin !== farmerPinConfirm) {
      setError('PINs do not match.');
      setSubmitting(false);
      return;
    }
    const { data, error: fnErr } = await supabase.functions.invoke('farmer-auth', {
      body: {
        action: 'register',
        phone: farmerPhone,
        pin: farmerPin,
        full_name: farmerFullName,
        village_id: farmerVillageId,
      },
    });
    if (fnErr || data?.error) {
      setError(data?.error ?? fnErr?.message ?? 'Registration failed.');
    } else {
      setNotice('Account created! Signing you in...');
      await supabase.auth.signInWithPassword({
        email: data.email,
        password: farmerPin,
      });
      setFarmerAuthed(true);
    }
    setSubmitting(false);
  };

  const handleFarmerBook = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || !farmerAuthed) return;
    setSubmitting(true);
    setError(null);
    const { data: userData } = await supabase.auth.getUser();
    const { data: farmerRow } = await supabase
      .from('farmers')
      .select('id, village_id')
      .eq('user_id', userData.user?.id ?? '')
      .maybeSingle();
    if (!farmerRow) {
      setError('Farmer profile not found.');
      setSubmitting(false);
      return;
    }
    const { error: bookErr } = await supabase.from('booking_requests').insert({
      farmer_id: farmerRow.id,
      village_id: farmerRow.village_id,
      service_type: farmerService,
      crop: farmerCrop.trim(),
      requested_date: farmerDate,
      preferred_time_slot: selectedSlot || null,
      source: 'farmer_app',
      status: 'new',
    });
    if (bookErr) {
      setError(bookErr.message);
    } else {
      setNotice(lang === 'hi' ? 'बुकिंग अनुरोध भेजा गया।' : 'Booking request submitted to staff inbox.');
      const { data: reqs } = await supabase
        .from('booking_requests')
        .select('id, service_type, status, requested_date')
        .eq('farmer_id', farmerRow.id)
        .order('created_at', { ascending: false });
      if (Array.isArray(reqs)) {
        setFarmerRequests(
          reqs.map((r) => ({
            id: r.id,
            service_type: r.service_type,
            status: r.status,
            preferred_date: r.requested_date ?? '',
          })),
        );
      }
    }
    setSubmitting(false);
  };

  const scenes = [
    {
      month: lang === 'hi' ? 'जून · मानसून से पहले' : 'June · Calls before the monsoon',
      icon: PhoneCall,
      title: lang === 'hi' ? 'कोई भी कॉल या वॉइस नोट न छूटे' : 'Every call, missed call & voice note captured',
      desc:
        lang === 'hi'
          ? 'किसान का खेत एक बार एकड़ में सेव होता है — दोबारा बीघा पूछने की ज़रूरत नहीं। बुकिंग की पुष्टि हिंदी संदेश लॉग (सिमुलेट मोड) में दर्ज होती है।'
          : 'Fields are saved once in acres so returning farmers never repeat themselves. Confirmations are logged in simple Hindi (WhatsApp simulate mode).',
    },
    {
      month: lang === 'hi' ? 'जुलाई · 100 मिमी बारिश के बाद' : 'July · After the 100 mm rain',
      icon: CloudRain,
      title: lang === 'hi' ? 'निष्पक्ष कतार और डबल बुकिंग लॉक' : 'Fair queue & zero double-booking',
      desc:
        lang === 'hi'
          ? '20 बुकिंग और 8 ट्रैक्टर — पहले आओ, फसल की ज़रूरत और गाँव के बीच की दूरी के साथ। बारिश में एक क्लिक में रीशेड्यूल।'
          : '20 bookings chasing 8 tractors? Serve by request time and crop urgency with travel buffers and one-click rain reschedule.',
    },
    {
      month: lang === 'hi' ? 'जुलाई · काली मिट्टी में फंसा ट्रैक्टर' : 'July · Stuck in the black soil',
      icon: Tractor,
      title: lang === 'hi' ? 'खेत से सीधा मोबाइल जॉब कार्ड' : 'Field-ready operator job cards',
      desc:
        lang === 'hi'
          ? 'ऑपरेटर फोन पर घंटे, एकड़, डीजल, खेत की फोटो और किसान के हस्ताक्षर दर्ज करता है — बिल पर कोई बहस नहीं।'
          : 'Operators log start/end hour meter, acres, diesel, finished field photo, and farmer signature on-site.',
    },
    {
      month: lang === 'hi' ? 'अगस्त · सफेद मक्खी का प्रकोप' : 'August · Whitefly in August',
      icon: ShieldCheck,
      title: lang === 'hi' ? 'छोटे औज़ार और जमा हिसाब' : 'Small Tools Desk & deposit tracking',
      desc:
        lang === 'hi'
          ? 'किसके पास कौन सा स्प्रेयर या पंप है, कितने दिन देर हुई और टूट-फूट कटौती — सब साफ और पारदर्शी।'
          : 'Track who has which sprayer or pump, separate late-day fees, deduct damage from the deposit, and refund cleanly.',
    },
    {
      month: lang === 'hi' ? 'मार्च · गेहूँ की कटाई' : 'March · The wheat harvest',
      icon: Wrench,
      title: lang === 'hi' ? 'इंजन घंटे से सर्विस और रीपर फॉलो-अप' : 'Engine-hour alerts & straw reaper follow-up',
      desc:
        lang === 'hi'
          ? 'ब्रेकडाउन की सूचना तुरंत मैकेनिक और इंतज़ार कर रहे किसानों को। हर कटाई के बाद पराली प्रबंधन के लिए रीपर बुकिंग।'
          : 'Service alerts by engine hours, instant mechanic dispatch on breakdowns, and automatic straw reaper follow-ups.',
    },
    {
      month: lang === 'hi' ? 'अप्रैल · मंडी के बाद हिसाब' : 'April · After the wheat is sold',
      icon: IndianRupee,
      title: lang === 'hi' ? 'किस मशीन ने कमाया, किस पर बकाया है' : 'Owner clarity: earnings, dues & EMIs',
      desc:
        lang === 'hi'
          ? 'बिना GST का पक्का बिल, नकद/UPI/मंडी बकाया, ऑपरेटर वेतन और 40% सब्सिडी ट्रैकिंग — सब एक डैशबोर्ड में।'
          : 'Non-GST itemised bills, village-wise dues, machine-wise profit vs diesel/repair, operator pay, and 40% subsidy tracking.',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-glass)] backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#1B4D3E] text-white shadow-sm">
              <Sprout className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-extrabold tracking-tight">{t('brandName')}</span>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">{t('brandTagline')}</p>
            </div>
          </div>

          <nav className="hidden items-center gap-6 text-xs font-semibold text-[var(--text-muted)] md:flex">
            <a href="#year-story" className="hover:text-[var(--text-primary)] transition-colors">
              {lang === 'hi' ? 'धरती का एक साल' : 'A Year at Dharti'}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>
              <Languages className="h-4 w-4" />
              {lang === 'en' ? 'हिंदी' : 'English'}
            </Button>
            <Button variant="secondary" size="sm" onClick={toggleTheme}>
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              {theme === 'light' ? t('darkMode') : t('lightMode')}
            </Button>
          </div>
        </div>
      </header>

      {/* Hero + Sign-In with Scroll Parallax */}
      <section
        ref={heroRef}
        className="mx-auto grid w-full max-w-6xl items-center gap-8 px-4 pb-12 pt-8 sm:px-6 lg:grid-cols-[1.18fr_0.82fr] lg:gap-12 lg:pt-12"
      >
        <motion.div
          style={{ y: heroY, opacity: heroOpacity }}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="space-y-6"
        >
          <div className="inline-flex items-center gap-2 rounded-full bg-[#1B4D3E]/10 px-3.5 py-1.5 text-xs font-bold text-[#1B4D3E] dark:bg-[#2F6B4F]/30 dark:text-[#A9DEC4]">
            <Wheat className="h-4 w-4" />
            {lang === 'hi'
              ? 'इंदौर क्षेत्र · 40 गाँव · 1,200+ छोटे किसान'
              : 'Indore Basin · 40 Villages · 1,200+ Small Farmers'}
          </div>

          <h1 className="text-3xl font-black leading-[1.08] tracking-tight sm:text-5xl">
            {lang === 'hi'
              ? 'पहली कॉल से कटाई के बाद आखिरी भुगतान तक — सब एक जगह।'
              : 'From the first call to the last payment after harvest.'}
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-[var(--text-muted)]">
            {t('signInProductLine')}
          </p>

          <div className="flex flex-wrap gap-2.5 text-xs font-bold">
            {[
              lang === 'hi' ? '8 ट्रैक्टर · 5 सीड ड्रिल' : '8 Tractors · 5 Seed Drills',
              lang === 'hi' ? '2 हार्वेस्टर · 2 स्ट्रॉ रीपर' : '2 Harvesters · 2 Straw Reapers',
              lang === 'hi' ? '10 ऑपरेटर · 0% GST' : '10 Operators · 0% GST',
            ].map((pill) => (
              <span
                key={pill}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-glass)] px-3.5 py-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#1B4D3E] dark:text-[#4BB08E]" />
                {pill}
              </span>
            ))}
          </div>

          <div className="pt-1">
            <a
              href="#year-story"
              className="inline-flex items-center gap-2 text-xs font-bold text-[#1B4D3E] dark:text-[#A9DEC4] hover:underline"
            >
              {lang === 'hi' ? 'देखें यह सिस्टम कैसे काम करता है' : 'See how Dharti solves every season'}
              <ArrowDown className="h-3.5 w-3.5" />
            </a>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.08 }}
        >
          <GlassCard className="w-full space-y-5 p-7 shadow-2xl border-2 border-[#1B4D3E]/15 dark:border-[#4BB08E]/20">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight">{t('signInButton')}</h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">{t('signInSubtitle')}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1B4D3E]/10 text-[#1B4D3E] dark:bg-[#2F6B4F]/30 dark:text-[#A9DEC4]">
                <CalendarCheck2 className="h-5 w-5" />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-xl bg-black/5 dark:bg-white/5 p-1">
              {(
                [
                  ['signin', lang === 'hi' ? 'स्टाफ साइन इन' : 'Staff Sign In'],
                  ['register', lang === 'hi' ? 'नया स्टाफ' : 'Request Access'],
                  ['farmer', lang === 'hi' ? 'किसान पिन' : 'Farmer PIN'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setCardMode(mode);
                    setError(null);
                    setNotice(null);
                  }}
                  className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    cardMode === mode
                      ? 'bg-[#1B4D3E] text-white shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {error ? (
              <div className="rounded-xl border border-red-400 bg-red-50 dark:bg-red-950/60 p-3 text-sm text-red-800 dark:text-red-200">
                {error}
              </div>
            ) : null}

            {notice ? (
              <div className="rounded-xl border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 p-3 text-sm text-emerald-900 dark:text-emerald-100">
                {notice}
              </div>
            ) : null}

            {cardMode === 'signin' ? (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('emailLabel')}</label>
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@dharti-demo.com"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('passwordLabel')}</label>
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                  {submitting ? '...' : t('signInButton')}
                </Button>
              </form>
            ) : null}

            {cardMode === 'register' ? (
              <form onSubmit={(e) => void handleStaffRegister(e)} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Full Name</label>
                  <Input required value={regName} onChange={(e) => setRegName(e.target.value)} placeholder="Ramesh Verma" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Phone</label>
                    <Input required value={regPhone} onChange={(e) => setRegPhone(e.target.value)} placeholder="9826100001" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Requested Role</label>
                    <select
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value as 'manager' | 'operator' | 'mechanic')}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] px-3 py-2 text-sm"
                    >
                      <option value="operator">operator</option>
                      <option value="manager">manager</option>
                      <option value="mechanic">mechanic</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('emailLabel')}</label>
                  <Input type="email" required value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="ramesh@dharti.in" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('passwordLabel')}</label>
                  <Input type="password" required minLength={6} value={regPassword} onChange={(e) => setRegPassword(e.target.value)} placeholder="••••••••" />
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                  {submitting ? '...' : lang === 'hi' ? 'पहुँच का अनुरोध करें' : 'Request Access'}
                </Button>
              </form>
            ) : null}

            {cardMode === 'farmer' && !farmerAuthed ? (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => { setFarmerAuthMode('login'); setError(null); }}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-bold border ${farmerAuthMode === 'login' ? 'bg-[#1B4D3E] text-white border-[#1B4D3E]' : 'border-[var(--border-subtle)]'}`}
                  >
                    {lang === 'hi' ? 'लॉगिन (PIN)' : 'Login with PIN'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setFarmerAuthMode('register'); setError(null); }}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-bold border ${farmerAuthMode === 'register' ? 'bg-[#1B4D3E] text-white border-[#1B4D3E]' : 'border-[var(--border-subtle)]'}`}
                  >
                    {lang === 'hi' ? 'नया किसान पंजीकरण' : 'New Farmer Register'}
                  </button>
                </div>

                {farmerAuthMode === 'login' ? (
                  <form onSubmit={(e) => void handleFarmerPinLogin(e)} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {lang === 'hi' ? 'मोबाइल नंबर (10 अंक)' : '10-digit Mobile Number'}
                      </label>
                      <Input required value={farmerPhone} onChange={(e) => setFarmerPhone(e.target.value)} placeholder="9826111001" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {lang === 'hi' ? '6-अंकों का पिन' : '6-digit PIN'}
                      </label>
                      <Input type="password" inputMode="numeric" maxLength={6} required value={farmerPin} onChange={(e) => setFarmerPin(e.target.value)} placeholder="••••••" />
                    </div>
                    <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                      {submitting ? '...' : lang === 'hi' ? 'किसान लॉगिन' : 'Farmer Sign In'}
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={(e) => void handleFarmerPinRegister(e)} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">{lang === 'hi' ? 'पूरा नाम' : 'Full Name'}</label>
                      <Input required value={farmerFullName} onChange={(e) => setFarmerFullName(e.target.value)} placeholder="Ramesh Patidar" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">{lang === 'hi' ? 'गाँव चुनें' : 'Select Village'}</label>
                      <select
                        required
                        value={farmerVillageId}
                        onChange={(e) => setFarmerVillageId(e.target.value)}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] px-3 py-2 text-sm"
                      >
                        <option value="">{lang === 'hi' ? '-- गाँव चुनें --' : '-- Select Village --'}</option>
                        {villages.map((v) => (
                          <option key={v.id} value={v.id}>
                            {lang === 'hi' ? v.name_hi : v.name_en}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">{lang === 'hi' ? 'मोबाइल नंबर (10 अंक)' : '10-digit Mobile Number'}</label>
                      <Input required value={farmerPhone} onChange={(e) => setFarmerPhone(e.target.value)} placeholder="9826199999" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-semibold mb-1">{lang === 'hi' ? '6-अंकों का पिन' : '6-digit PIN'}</label>
                        <Input type="password" inputMode="numeric" maxLength={6} required value={farmerPin} onChange={(e) => setFarmerPin(e.target.value)} placeholder="••••••" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">{lang === 'hi' ? 'पिन दोबारा डालें' : 'Confirm PIN'}</label>
                        <Input type="password" inputMode="numeric" maxLength={6} required value={farmerPinConfirm} onChange={(e) => setFarmerPinConfirm(e.target.value)} placeholder="••••••" />
                      </div>
                    </div>
                    <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                      {submitting ? '...' : lang === 'hi' ? 'खाता बनाएं' : 'Create Farmer Account'}
                    </Button>
                  </form>
                )}
              </div>
            ) : null}

            {cardMode === 'farmer' && farmerAuthed ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{farmerFullName || farmerPhone}</span>
                  <button
                    type="button"
                    className="text-red-600 hover:underline"
                    onClick={() => {
                      void supabase?.auth.signOut();
                      setFarmerAuthed(false);
                    }}
                  >
                    Logout
                  </button>
                </div>
                <form onSubmit={(e) => void handleFarmerBook(e)} className="space-y-2.5">
                  <select
                    value={farmerService}
                    onChange={(e) => setFarmerService(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-solid)] px-3 py-2 text-xs font-semibold"
                  >
                    <option value="tractor_rotavator">Tractor + Rotavator</option>
                    <option value="seed_drill">Seed Drill</option>
                    <option value="combine_harvester">Combine Harvester</option>
                    <option value="straw_reaper">Straw Reaper</option>
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <Input value={farmerCrop} onChange={(e) => setFarmerCrop(e.target.value)} placeholder="Crop" />
                    <Input type="number" step="0.1" value={farmerAcres} onChange={(e) => setFarmerAcres(e.target.value)} placeholder="Acres" />
                  </div>
                  <Input type="date" value={farmerDate} onChange={(e) => setFarmerDate(e.target.value)} />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    onClick={async () => {
                      if (!supabase) return;
                      const { data } = await supabase.rpc('get_service_slot_availability', {
                        p_service_type: farmerService,
                        p_date: farmerDate,
                      });
                      if (Array.isArray(data)) {
                        setFarmerSlots(data as Array<{ label: string; available: boolean }>);
                      }
                    }}
                  >
                    {lang === 'hi' ? 'उपलब्ध स्लॉट देखें' : 'Check Available Slots'}
                  </Button>
                  {farmerSlots.length > 0 ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      {farmerSlots.map((s) => (
                        <button
                          key={s.label}
                          type="button"
                          disabled={!s.available}
                          onClick={() => setSelectedSlot(s.label)}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-bold border ${
                            !s.available
                              ? 'opacity-40 cursor-not-allowed border-red-300 text-red-700'
                              : selectedSlot === s.label
                                ? 'bg-[#1B4D3E] text-white border-[#1B4D3E]'
                                : 'border-emerald-400 text-emerald-800 dark:text-emerald-200'
                          }`}
                        >
                          {s.label} · {s.available ? 'Free' : 'Busy'}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {lang === 'hi'
                      ? 'यह केवल बुकिंग अनुरोध है — प्रबंधक की स्वीकृति के बाद ही पक्का होगा।'
                      : 'Request only — awaiting manager approval (not a confirmed booking yet).'}
                  </p>
                  <Button type="submit" size="sm" className="w-full" disabled={submitting}>
                    {lang === 'hi' ? 'बुकिंग अनुरोध भेजें' : 'Submit Booking Request'}
                  </Button>
                </form>

                <div className="space-y-1.5 max-h-36 overflow-y-auto border-t border-[var(--border-subtle)] pt-2">
                  <div className="text-xs font-bold">{lang === 'hi' ? 'मेरे अनुरोध' : 'My Requests'}</div>
                  {farmerRequests.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">No requests yet.</p>
                  ) : (
                    farmerRequests.map((r) => (
                      <div key={r.id} className="flex items-center justify-between text-xs rounded-lg bg-black/5 dark:bg-white/5 px-2.5 py-1.5">
                        <span>{r.service_type} · {r.preferred_date}</span>
                        <span className="font-bold uppercase">{r.status}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </GlassCard>
        </motion.div>
      </section>

      {/* A Year at Dharti — 6 Scenes with Scroll Reveal */}
      <section id="year-story" className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45 }}
          className="mb-6"
        >
          <h2 className="text-2xl font-extrabold tracking-tight">
            {lang === 'hi' ? 'धरती एग्री रेंटल्स में एक साल' : 'A Year at Dharti Agri Rentals'}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {lang === 'hi'
              ? 'जून की पहली कॉल से अप्रैल में गेहूँ बिकने तक — हर असली समस्या का समाधान।'
              : 'Built around the 6 real operational scenes from June sowing to April harvest.'}
          </p>
        </motion.div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {scenes.map((scene, idx) => (
            <motion.div
              key={scene.title}
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: idx * 0.06 }}
              whileHover={{ y: -4 }}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-5 backdrop-blur-md flex flex-col gap-3 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#1B4D3E]/10 px-3 py-1 text-[11px] font-bold text-[#1B4D3E] dark:bg-[#2F6B4F]/30 dark:text-[#A9DEC4]">
                  {scene.month}
                </span>
                <scene.icon className="h-4 w-4 text-[var(--text-muted)]" />
              </div>
              <h3 className="text-base font-bold leading-snug">{scene.title}</h3>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">{scene.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <footer className="mt-auto border-t border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-muted)]">
        Dharti Agri Rentals · 40 Villages · Indore Basin · Built for Farmers, Operators, Mechanics & Owners
      </footer>
    </div>
  );
}
