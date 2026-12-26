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
import { SERVICE_CATALOG, formatInrFromPaise, type ServiceType } from '@dharti/shared';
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

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
      if (data.session) void fetchAssignedJobs();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, next) => {
      setSession(next);
      if (next) void fetchAssignedJobs();
    });
    return () => sub.subscription.unsubscribe();
  }, [fetchAssignedJobs]);

  useFocusEffect(
    useCallback(() => {
      if (session) {
        void fetchAssignedJobs();
      } else {
        refreshOfflineQueue();
      }
    }, [session, fetchAssignedJobs, refreshOfflineQueue]),
  );

  const handleSignIn = async () => {
    if (!supabase) return;
    setSigningIn(true);
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) setAuthError(error.message);
    setSigningIn(false);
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

  if (!session) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.topRow}>
          <Pressable
            style={styles.secondaryBtn}
            onPress={() => setLang((prev) => (prev === 'hi' ? 'en' : 'hi'))}
          >
            <Text style={styles.secondaryBtnText}>{lang === 'hi' ? 'English' : 'हिंदी'}</Text>
          </Pressable>
        </View>

        {!showStaffLogin ? (
          <View style={styles.card}>
            <Text style={styles.title}>
              {lang === 'hi' ? 'धरती कृषि रेंटल्स में स्वागत है' : 'Welcome to Dharti Agri Rentals'}
            </Text>
            <Text style={styles.muted}>
              {lang === 'hi' ? 'अपनी भूमिका चुनें:' : 'Choose how you want to continue:'}
            </Text>

            <Pressable style={styles.primaryBtn} onPress={() => router.push('/farmer')}>
              <Text style={styles.primaryBtnText}>
                {lang === 'hi' ? 'मैं किसान हूँ (I am a Farmer)' : 'I am a Farmer (मैं किसान हूँ)'}
              </Text>
            </Pressable>

            <Pressable style={styles.secondaryBtn} onPress={() => setShowStaffLogin(true)}>
              <Text style={styles.secondaryBtnText}>
                {lang === 'hi' ? 'स्टाफ / ऑपरेटर (Staff / Operator)' : 'Staff / Operator Login'}
              </Text>
            </Pressable>
          </View>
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

            {authError ? <Text style={styles.errorText}>{authError}</Text> : null}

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
              onPress={() => void handleSignIn()}
              disabled={signingIn}
            >
              <Text style={styles.primaryBtnText}>
                {signingIn ? '...' : lang === 'hi' ? 'लॉगिन करें' : 'Sign In'}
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

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={loadingJobs} onRefresh={() => void fetchAssignedJobs()} />}
    >
      <View style={styles.topRow}>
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
