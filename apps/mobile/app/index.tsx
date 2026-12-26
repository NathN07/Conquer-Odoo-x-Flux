import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { DEFAULT_OWNER_SETTINGS, SERVICE_CATALOG, formatInrFromPaise, type ServiceType } from '@dharti/shared';
import type { Session } from '@supabase/supabase-js';
import { flushOfflineQueue } from '../src/lib/job-sync';
import {
  listOfflineJobs,
  removeOfflineJobByBooking,
  type OfflineJobPayload,
} from '../src/lib/offline-queue';
import { isMobileSupabaseConfigured, supabase } from '../src/lib/supabase';

interface AssignedBooking {
  id: string;
  service_type: ServiceType;
  scheduled_start: string;
  frozen_rate_paise: number;
  rate_unit: 'per_hour' | 'per_acre';
  status: string;
  farmers: { full_name: string; phone: string } | null;
  villages: { name_en: string; name_hi: string } | null;
  fields: { name_label: string; area_acres: number } | null;
  machines: { code: string; name: string } | null;
}

export default function OperatorHomeScreen() {
  const router = useRouter();
  const [lang, setLang] = useState<'en' | 'hi'>('hi');
  const [showStaffLogin, setShowStaffLogin] = useState(false);
  const [forceLanding, setForceLanding] = useState(false);
  const [rates, setRates] = useState({
    tractorPerHour: DEFAULT_OWNER_SETTINGS.tractorRotavatorRatePaisePerHour,
    seedDrillPerAcre: DEFAULT_OWNER_SETTINGS.seedDrillRatePaisePerAcre,
    harvesterPerAcre: DEFAULT_OWNER_SETTINGS.combineHarvesterRatePaisePerAcre,
    smallToolPerDay: DEFAULT_OWNER_SETTINGS.smallToolRatePaisePerDay,
    smallToolDeposit: DEFAULT_OWNER_SETTINGS.smallToolDepositPaise,
  });
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState('operator@dharti-demo.com');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [jobs, setJobs] = useState<AssignedBooking[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<OfflineJobPayload[]>([]);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Staff registration & role-based home state
  const [staffAuthMode, setStaffAuthMode] = useState<'signin' | 'register'>('signin');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regRole, setRegRole] = useState<'manager' | 'operator' | 'mechanic'>('operator');
  const [regNotice, setRegNotice] = useState<string | null>(null);
  const [staffProfile, setStaffProfile] = useState<{
    id: string;
    full_name: string;
    role: string;
    approval_status: string;
    is_active: boolean;
  } | null>(null);
  const [pendingStaff, setPendingStaff] = useState<Array<{ id: string; full_name: string; phone: string; requested_role: string | null }>>([]);
  const [inboxRequests, setInboxRequests] = useState<Array<{ id: string; service_type: string; status: string; preferred_date: string | null }>>([]);
  const [breakdowns, setBreakdowns] = useState<Array<{ id: string; issue_summary: string; status: string }>>([]);
  const [serviceDueMachines, setServiceDueMachines] = useState<Array<{ id: string; code: string; name: string; engine_hours: number; next_service_hours: number }>>([]);

  const refreshOfflineQueue = useCallback(() => {
    setOfflineQueue(listOfflineJobs());
  }, []);

  const fetchAssignedJobs = useCallback(async () => {
    if (!supabase) return;
    setLoadingJobs(true);
    setJobsError(null);
    const { data, error } = await supabase
      .from('bookings')
      .select(
        'id, service_type, scheduled_start, frozen_rate_paise, rate_unit, status, farmers(full_name, phone), villages(name_en, name_hi), fields(name_label, area_acres), machines!bookings_machine_id_fkey(code, name)',
      )
      .in('status', ['confirmed', 'in_progress'])
      .order('scheduled_start', { ascending: true });

    if (error) {
      setJobsError(error.message);
    } else {
      setJobs((data ?? []) as unknown as AssignedBooking[]);
    }
    setLoadingJobs(false);
    refreshOfflineQueue();
  }, [refreshOfflineQueue]);

  const loadStaffAndRoleData = useCallback(async (userId: string) => {
    if (!supabase) return;
    const { data: prof } = await supabase
      .from('staff_profiles')
      .select('id, full_name, role, approval_status, is_active')
      .eq('user_id', userId)
      .maybeSingle();

    const p = prof as typeof staffProfile;
    setStaffProfile(p);
    if (!p || p.approval_status !== 'approved' || !p.is_active) return;

    if (p.role === 'owner') {
      const { data: pend } = await supabase
        .from('staff_profiles')
        .select('id, full_name, phone, requested_role')
        .eq('approval_status', 'pending')
        .order('created_at', { ascending: false });
      setPendingStaff((pend ?? []) as typeof pendingStaff);
    } else if (p.role === 'manager' || p.role === 'staff') {
      const { data: reqs } = await supabase
        .from('booking_requests')
        .select('id, service_type, status, preferred_date')
        .eq('status', 'new')
        .order('created_at', { ascending: false })
        .limit(10);
      setInboxRequests((reqs ?? []) as typeof inboxRequests);
    } else if (p.role === 'mechanic') {
      const { data: bds } = await supabase
        .from('breakdowns')
        .select('id, issue_summary, status')
        .in('status', ['open', 'in_progress'])
        .limit(10);
      setBreakdowns((bds ?? []) as typeof breakdowns);
      const { data: mach } = await supabase
        .from('machines')
        .select('id, code, name, engine_hours, next_service_hours');
      const due = ((mach ?? []) as typeof serviceDueMachines).filter(
        (m) => Number(m.engine_hours) >= Number(m.next_service_hours),
      );
      setServiceDueMachines(due);
    }
    await fetchAssignedJobs();
  }, [fetchAssignedJobs]);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
      if (data.session?.user) void loadStaffAndRoleData(data.session.user.id);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, next) => {
      setSession(next);
      if (next?.user) void loadStaffAndRoleData(next.user.id);
      else setStaffProfile(null);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadStaffAndRoleData]);

  useFocusEffect(
    useCallback(() => {
      if (session) {
        void fetchAssignedJobs();
      } else {
        refreshOfflineQueue();
      }
    }, [session, fetchAssignedJobs, refreshOfflineQueue]),
  );

  useEffect(() => {
    if (!supabase) return;
    void supabase
      .from('owner_settings')
      .select(
        'tractor_rotavator_rate_paise_per_hour, seed_drill_rate_paise_per_acre, harvester_rate_paise_per_acre, small_tool_rate_paise_per_day, small_tool_deposit_paise',
      )
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setRates({
            tractorPerHour: data.tractor_rotavator_rate_paise_per_hour ?? DEFAULT_OWNER_SETTINGS.tractorRotavatorRatePaisePerHour,
            seedDrillPerAcre: data.seed_drill_rate_paise_per_acre ?? DEFAULT_OWNER_SETTINGS.seedDrillRatePaisePerAcre,
            harvesterPerAcre: data.harvester_rate_paise_per_acre ?? DEFAULT_OWNER_SETTINGS.combineHarvesterRatePaisePerAcre,
            smallToolPerDay: data.small_tool_rate_paise_per_day ?? DEFAULT_OWNER_SETTINGS.smallToolRatePaisePerDay,
            smallToolDeposit: data.small_tool_deposit_paise ?? DEFAULT_OWNER_SETTINGS.smallToolDepositPaise,
          });
        }
      });
  }, []);

  const handleSignIn = async () => {
    if (!supabase) return;
    setSigningIn(true);
    setAuthError(null);
    setRegNotice(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) setAuthError(error.message);
    setSigningIn(false);
  };

  const handleRequestAccess = async () => {
    if (!supabase) return;
    setSigningIn(true);
    setAuthError(null);
    setRegNotice(null);
    const { data, error: signUpErr } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    if (signUpErr) {
      setAuthError(signUpErr.message);
      setSigningIn(false);
      return;
    }
    if (data.session) {
      const { error: rpcErr } = await supabase.rpc('request_staff_access', {
        p_full_name: regName.trim(),
        p_phone: regPhone.trim(),
        p_email: email.trim(),
        p_requested_role: regRole,
      });
      if (rpcErr) setAuthError(rpcErr.message);
      else setRegNotice('Access requested. Pending owner approval.');
    } else {
      setRegNotice('Account created. Verify email, then sign in.');
    }
    setSigningIn(false);
  };

  const handleOwnerApprove = async (id: string, role: string) => {
    if (!supabase) return;
    await supabase.rpc('approve_staff_request', { p_staff_id: id, p_assigned_role: role });
    if (session?.user) await loadStaffAndRoleData(session.user.id);
  };

  const handleOwnerReject = async (id: string) => {
    if (!supabase) return;
    await supabase.rpc('reject_staff_request', { p_staff_id: id });
    if (session?.user) await loadStaffAndRoleData(session.user.id);
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setJobs([]);
  };

  const handleSyncOffline = async () => {
    const items = listOfflineJobs();
    if (items.length === 0) return;
    setSyncing(true);
    const res = await flushOfflineQueue(items);
    setSyncing(false);

    if (res.failed > 0) {
      const msg = `Synced ${res.synced}, ${res.failed} failed: ${res.errors[0] ?? 'Unknown error'}`;
      setSyncNotice(msg);
      Alert.alert('Offline Sync Error', msg);
    } else {
      setSyncNotice(`Synced ${res.synced} offline job(s) successfully.`);
    }
    await fetchAssignedJobs();
  };

  const handleClearFailedItem = (bookingId: string) => {
    removeOfflineJobByBooking(bookingId);
    refreshOfflineQueue();
  };

  if (!isMobileSupabaseConfigured) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Supabase Env Missing</Text>
        <Text style={styles.muted}>
          Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in apps/mobile/.env.local
        </Text>
      </View>
    );
  }

  if (authLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1B4D3E" />
      </View>
    );
  }

  if (!session || forceLanding) {
    const istNow = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.topRow}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#4B5563' }}>{istNow} IST</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {session ? (
              <Pressable style={styles.secondaryBtn} onPress={() => setForceLanding(false)}>
                <Text style={styles.secondaryBtnText}>{lang === 'hi' ? 'डैशबोर्ड →' : 'Dashboard →'}</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={styles.secondaryBtn}
              onPress={() => setLang((prev) => (prev === 'hi' ? 'en' : 'hi'))}
            >
              <Text style={styles.secondaryBtnText}>{lang === 'hi' ? 'English' : 'हिंदी'}</Text>
            </Pressable>
          </View>
        </View>

        {!showStaffLogin ? (
          <>
            {/* Brand Hero */}
            <View style={{ backgroundColor: '#1B4D3E', borderRadius: 24, padding: 22, gap: 10 }}>
              <Text style={{ fontSize: 28 }}>🚜🌾</Text>
              <Text style={{ fontSize: 24, fontWeight: '900', color: '#FFFFFF' }}>
                {lang === 'hi' ? 'धरती कृषि रेंटल्स' : 'Dharti Agri Rentals'}
              </Text>
              <Text style={{ fontSize: 14, color: '#D1FAE5', lineHeight: 20 }}>
                {lang === 'hi'
                  ? 'पहली कॉल से कटाई के बाद आखिरी भुगतान तक — 40 गाँवों का भरोसेमंद कृषि साथी।'
                  : 'From the first call to the last payment after harvest — serving 40 villages.'}
              </Text>
            </View>

            {/* Primary Role Buttons */}
            <View style={{ gap: 10 }}>
              <Pressable style={[styles.primaryBtn, { paddingVertical: 16 }]} onPress={() => router.push('/farmer')}>
                <Text style={[styles.primaryBtnText, { fontSize: 16 }]}>
                  {lang === 'hi' ? '🌾 मैं किसान हूँ (I am a Farmer)' : '🌾 I am a Farmer (मैं किसान हूँ)'}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.secondaryBtn, { paddingVertical: 14 }]}
                onPress={() => {
                  if (session) setForceLanding(false);
                  else setShowStaffLogin(true);
                }}
              >
                <Text style={[styles.secondaryBtnText, { fontSize: 15 }]}>
                  {session
                    ? lang === 'hi' ? 'स्टाफ होम पर जाएं →' : 'Go to Staff Home →'
                    : lang === 'hi' ? '👷 स्टाफ / ऑपरेटर लॉगिन' : '👷 Staff / Operator Login'}
                </Text>
              </Pressable>
            </View>

            {/* Service Cards (from owner_settings) */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                {lang === 'hi' ? 'सेवाएं और दरें (बिना GST)' : 'Services & Rates (No GST)'}
              </Text>
              <View style={{ gap: 8 }}>
                {[
                  { icon: '🚜', name: lang === 'hi' ? 'ट्रैक्टर + रोटावेटर' : 'Tractor + Rotavator', price: `${formatInrFromPaise(rates.tractorPerHour)} / hr` },
                  { icon: '🌱', name: lang === 'hi' ? 'सीड ड्रिल' : 'Seed Drill', price: `${formatInrFromPaise(rates.seedDrillPerAcre)} / acre` },
                  { icon: '🌾', name: lang === 'hi' ? 'कंबाइन हार्वेस्टर' : 'Combine Harvester', price: `${formatInrFromPaise(rates.harvesterPerAcre)} / acre` },
                  { icon: '🛠️', name: lang === 'hi' ? 'छोटे औज़ार (स्प्रेयर/पंप)' : 'Small Tools', price: `${formatInrFromPaise(rates.smallToolPerDay)} / day (${formatInrFromPaise(rates.smallToolDeposit)} deposit)` },
                ].map((s) => (
                  <View key={s.name} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F3FBF7', padding: 12, borderRadius: 12 }}>
                    <Text style={{ fontWeight: '700', color: '#14202a' }}>{s.icon} {s.name}</Text>
                    <Text style={{ fontWeight: '800', color: '#1B4D3E' }}>{s.price}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* 3-Step How It Works */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                {lang === 'hi' ? 'बुकिंग कैसे काम करती है (3 आसान चरण)' : 'How Booking Works (3 Simple Steps)'}
              </Text>
              {[
                lang === 'hi' ? '1. सेवा, खेत और पसंदीदा समय चुनें' : '1. Pick service, field & free time slot',
                lang === 'hi' ? '2. प्रबंधक की पुष्टि और हिंदी संदेश पाएं' : '2. Get confirmation & Hindi update',
                lang === 'hi' ? '3. खेत पर काम, फोटो और साफ बिल' : '3. On-site job card, photo & clean bill',
              ].map((step) => (
                <Text key={step} style={styles.muted}>{step}</Text>
              ))}
            </View>
          </>
        ) : (
          <View style={styles.card}>
            <Pressable onPress={() => setShowStaffLogin(false)}>
              <Text style={styles.secondaryBtnText}>← {lang === 'hi' ? 'वापस' : 'Back'}</Text>
            </Pressable>
            <Text style={styles.title}>
              {lang === 'hi' ? 'स्टाफ / ऑपरेटर लॉगिन' : 'Staff / Operator Sign In'}
            </Text>
            <Text style={styles.muted}>
              {lang === 'hi'
                ? 'अपने असाइन किए गए खेत व जॉब कार्ड देखने के लिए लॉगिन करें।'
                : 'Sign in with your operator account to view assigned field jobs.'}
            </Text>

            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <Pressable
                style={[styles.secondaryBtn, staffAuthMode === 'signin' && { backgroundColor: '#1B4D3E' }]}
                onPress={() => { setStaffAuthMode('signin'); setAuthError(null); setRegNotice(null); }}
              >
                <Text style={[styles.secondaryBtnText, staffAuthMode === 'signin' && { color: '#fff' }]}>Sign In</Text>
              </Pressable>
              <Pressable
                style={[styles.secondaryBtn, staffAuthMode === 'register' && { backgroundColor: '#1B4D3E' }]}
                onPress={() => { setStaffAuthMode('register'); setAuthError(null); setRegNotice(null); }}
              >
                <Text style={[styles.secondaryBtnText, staffAuthMode === 'register' && { color: '#fff' }]}>Request Access</Text>
              </Pressable>
            </View>

            {authError ? <Text style={styles.errorText}>{authError}</Text> : null}
            {regNotice ? <Text style={{ color: '#1B4D3E', fontWeight: '700' }}>{regNotice}</Text> : null}

            {staffAuthMode === 'register' ? (
              <>
                <Text style={styles.label}>Full Name</Text>
                <TextInput style={styles.input} value={regName} onChangeText={setRegName} placeholder="Ramesh Verma" />
                <Text style={styles.label}>Phone</Text>
                <TextInput style={styles.input} keyboardType="phone-pad" value={regPhone} onChangeText={setRegPhone} placeholder="9826100001" />
                <Text style={styles.label}>Requested Role</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(['operator', 'manager', 'mechanic'] as const).map((r) => (
                    <Pressable
                      key={r}
                      style={[styles.secondaryBtn, regRole === r && { backgroundColor: '#1B4D3E' }]}
                      onPress={() => setRegRole(r)}
                    >
                      <Text style={[styles.secondaryBtnText, regRole === r && { color: '#fff' }]}>{r}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
            />
            <Pressable
              style={styles.primaryBtn}
              onPress={() => void (staffAuthMode === 'signin' ? handleSignIn() : handleRequestAccess())}
              disabled={signingIn}
            >
              <Text style={styles.primaryBtnText}>
                {signingIn ? '...' : staffAuthMode === 'signin' ? 'Sign In' : 'Request Access'}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    );
  }

  if (session.user.app_metadata?.is_farmer) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>
          {lang === 'hi' ? 'किसान पोर्टल' : 'Farmer Portal'}
        </Text>
        <Pressable
          style={[styles.primaryBtn, { width: '100%', marginTop: 16 }]}
          onPress={() => router.replace('/farmer')}
        >
          <Text style={styles.primaryBtnText}>
            {lang === 'hi' ? 'मेरी बुकिंग खोलें →' : 'Open Farmer Self-Booking →'}
          </Text>
        </Pressable>
      </View>
    );
  }

  if (!staffProfile || staffProfile.approval_status !== 'approved' || !staffProfile.is_active) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Access Pending Approval</Text>
        <Text style={styles.muted}>
          {staffProfile?.approval_status === 'rejected'
            ? 'Your access request was rejected by the owner.'
            : 'Your staff account is pending owner approval. No data access until approved.'}
        </Text>
        <Pressable style={[styles.primaryBtn, { marginTop: 16 }]} onPress={() => void handleSignOut()}>
          <Text style={styles.primaryBtnText}>Sign Out</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={loadingJobs} onRefresh={() => void fetchAssignedJobs()} />}
    >
      <View style={styles.topRow}>
        <Pressable style={styles.secondaryBtn} onPress={() => setForceLanding(true)}>
          <Text style={styles.secondaryBtnText}>{lang === 'hi' ? 'होम' : 'Home'}</Text>
        </Pressable>
        <Pressable
          style={styles.secondaryBtn}
          onPress={() => setLang((prev) => (prev === 'hi' ? 'en' : 'hi'))}
        >
          <Text style={styles.secondaryBtnText}>{lang === 'hi' ? 'English' : 'हिंदी'}</Text>
        </Pressable>
        <Pressable style={styles.secondaryBtn} onPress={() => void handleSignOut()}>
          <Text style={styles.secondaryBtnText}>{lang === 'hi' ? 'लॉगआउट' : 'Sign Out'}</Text>
        </Pressable>
      </View>

      {staffProfile.role === 'owner' ? (
        <View style={styles.card}>
          <Text style={styles.title}>Owner Home · {staffProfile.full_name}</Text>
          <Text style={styles.muted}>
            Active Jobs: {jobs.length} · Pending Staff Approvals: {pendingStaff.length}
          </Text>
          {pendingStaff.map((p) => (
            <View key={p.id} style={{ paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e5e7eb', gap: 6 }}>
              <Text style={{ fontWeight: '700' }}>{p.full_name} ({p.phone})</Text>
              <Text style={styles.muted}>Requested: {p.requested_role ?? 'operator'}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable
                  style={[styles.primaryBtn, { flex: 1 }]}
                  onPress={() => void handleOwnerApprove(p.id, p.requested_role ?? 'operator')}
                >
                  <Text style={styles.primaryBtnText}>Approve</Text>
                </Pressable>
                <Pressable
                  style={[styles.secondaryBtn, { flex: 1 }]}
                  onPress={() => void handleOwnerReject(p.id)}
                >
                  <Text style={styles.secondaryBtnText}>Reject</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {staffProfile.role === 'manager' || staffProfile.role === 'staff' ? (
        <View style={styles.card}>
          <Text style={styles.title}>Manager Home · Inbox & Schedule</Text>
          <Text style={styles.muted}>
            New Requests: {inboxRequests.length} · Scheduled Jobs: {jobs.length}
          </Text>
          {inboxRequests.map((r) => (
            <Text key={r.id} style={styles.muted}>
              • {r.service_type} ({r.preferred_date ?? 'TBD'}) — {r.status}
            </Text>
          ))}
        </View>
      ) : null}

      {staffProfile.role === 'mechanic' ? (
        <View style={styles.card}>
          <Text style={styles.title}>Mechanic Home · Breakdowns & Service</Text>
          <Text style={styles.muted}>
            Open Breakdowns: {breakdowns.length} · Service Due Machines: {serviceDueMachines.length}
          </Text>
          {breakdowns.map((b) => (
            <Text key={b.id} style={styles.errorText}>
              • {b.issue_summary} ({b.status})
            </Text>
          ))}
          {serviceDueMachines.map((m) => (
            <Text key={m.id} style={styles.muted}>
              • {m.code} ({m.name}): {m.engine_hours} / {m.next_service_hours} hrs
            </Text>
          ))}
        </View>
      ) : null}

      {offlineQueue.length > 0 ? (
        <View style={styles.amberCard}>
          <Text style={styles.amberTitle}>
            {offlineQueue.length} Offline Job Card(s) Queued (1 per booking)
          </Text>
          <Pressable
            style={styles.amberBtn}
            onPress={() => void handleSyncOffline()}
            disabled={syncing}
          >
            <Text style={styles.primaryBtnText}>
              {syncing ? 'Syncing...' : 'Sync Offline Queue Now'}
            </Text>
          </Pressable>
          {offlineQueue.map((q) => (
            <View key={q.bookingId} style={styles.queueRow}>
              <Text style={styles.queueLabel}>
                Booking {q.bookingId.slice(0, 8)}… · {q.actualAcres} ac
              </Text>
              <Pressable onPress={() => handleClearFailedItem(q.bookingId)}>
                <Text style={styles.discardText}>Discard</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {syncNotice ? (
        <View style={styles.noticeCard}>
          <Text style={styles.noticeText}>{syncNotice}</Text>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>
        {lang === 'hi' ? 'मेरे असाइन किए गए काम' : 'My Assigned Field Jobs'}
      </Text>

      {loadingJobs ? (
        <ActivityIndicator size="large" color="#1B4D3E" style={{ marginTop: 24 }} />
      ) : jobsError ? (
        <View style={styles.card}>
          <Text style={styles.errorText}>{jobsError}</Text>
        </View>
      ) : jobs.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.title}>
            {lang === 'hi' ? 'कोई लंबित बुकिंग नहीं' : 'No Assigned Jobs'}
          </Text>
          <Text style={styles.muted}>
            {lang === 'hi'
              ? 'मैनेजर द्वारा नई बुकिंग असाइन करने पर यहाँ दिखाई देगी।'
              : 'Pull down to refresh once a manager assigns a confirmed booking to you.'}
          </Text>
        </View>
      ) : (
        jobs.map((job) => (
          <Pressable
            key={job.id}
            style={styles.jobCard}
            onPress={() => router.push(`/job/${job.id}`)}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.machineBadge}>{job.machines?.code ?? 'MACHINE'}</Text>
              <Text style={styles.rateText}>
                {formatInrFromPaise(job.frozen_rate_paise)} /{' '}
                {job.rate_unit === 'per_hour' ? 'hr' : 'acre'}
              </Text>
            </View>
            <Text style={styles.jobFarmer}>{job.farmers?.full_name ?? 'Farmer'}</Text>
            <Text style={styles.jobMeta}>
              {lang === 'hi'
                ? SERVICE_CATALOG[job.service_type].labelHi
                : SERVICE_CATALOG[job.service_type].labelEn}{' '}
              · {lang === 'hi' ? job.villages?.name_hi : job.villages?.name_en} ·{' '}
              {job.fields?.area_acres} acres
            </Text>
            <Text style={styles.jobTime}>
              {new Date(job.scheduled_start).toLocaleString('en-IN')}
            </Text>
            <View style={styles.openPill}>
              <Text style={styles.openPillText}>
                {lang === 'hi' ? 'जॉब कार्ड खोलें →' : 'Open Job Card →'}
              </Text>
            </View>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: '#091712', marginTop: 4 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 2,
    borderColor: '#1B4D3E',
    gap: 10,
  },
  jobCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 2,
    borderColor: '#1B4D3E',
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  machineBadge: {
    backgroundColor: '#E2F5EC',
    color: '#143B2F',
    fontWeight: '800',
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  rateText: { fontSize: 15, fontWeight: '800', color: '#1B4D3E' },
  jobFarmer: { fontSize: 19, fontWeight: '800', color: '#091712', marginTop: 4 },
  jobMeta: { fontSize: 14, fontWeight: '600', color: '#284238' },
  jobTime: { fontSize: 13, color: '#456257' },
  openPill: {
    marginTop: 8,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: '#1B4D3E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  openPillText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  title: { fontSize: 20, fontWeight: '800', color: '#091712' },
  muted: { fontSize: 14, color: '#456257' },
  label: { fontSize: 13, fontWeight: '700', color: '#091712', marginTop: 6 },
  input: {
    minHeight: 50,
    borderWidth: 2,
    borderColor: '#1B4D3E',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    backgroundColor: '#FFFFFF',
    color: '#091712',
  },
  primaryBtn: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: '#1B4D3E',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  secondaryBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#1B4D3E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: '#1B4D3E', fontWeight: '700', fontSize: 14 },
  amberCard: {
    backgroundColor: '#FEF3C7',
    borderRadius: 14,
    padding: 14,
    borderWidth: 2,
    borderColor: '#D97706',
    gap: 8,
  },
  amberTitle: { fontSize: 15, fontWeight: '800', color: '#78350F' },
  amberBtn: {
    minHeight: 46,
    borderRadius: 10,
    backgroundColor: '#D97706',
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  queueLabel: { fontSize: 13, fontWeight: '600', color: '#78350F' },
  discardText: { fontSize: 13, fontWeight: '700', color: '#B91C1C' },
  noticeCard: {
    backgroundColor: '#E2F5EC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1B4D3E',
  },
  noticeText: { color: '#091712', fontWeight: '700' },
  errorText: { color: '#B91C1C', fontWeight: '700' },
});
