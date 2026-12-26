import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { SERVICE_CATALOG, formatInrFromPaise, type ServiceType } from '@dharti/shared';
import { SignatureCanvas } from '../../src/components/SignatureCanvas';
import {
  formatMobileError,
  isRealNetworkError,
  submitJobCardLive,
} from '../../src/lib/job-sync';
import { enqueueOfflineJob, removeOfflineJobByBooking } from '../../src/lib/offline-queue';
import { supabase } from '../../src/lib/supabase';

interface BookingDetail {
  id: string;
  status?: string;
  operator_id: string;
  machine_id: string;
  service_type: ServiceType;
  frozen_rate_paise: number;
  rate_unit: 'per_hour' | 'per_acre';
  farmers: { full_name: string; phone: string } | null;
  villages: { name_en: string; name_hi: string } | null;
  fields: { name_label: string; area_acres: number } | null;
  machines: { code: string; name: string; current_engine_hours: number } | null;
}

export default function MobileJobCardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [sharingLocation, setSharingLocation] = useState(false);

  useEffect(() => {
    if (!sharingLocation || !supabase || !booking || booking.status !== 'in_progress') return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;

    const start = async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted' || cancelled) {
        setSharingLocation(false);
        return;
      }
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 10 },
        async (pos) => {
          if (!supabase || cancelled) return;
          const { data: u } = await supabase.auth.getUser();
          const { data: sp } = await supabase
            .from('staff_profiles')
            .select('id')
            .eq('user_id', u.user?.id ?? '')
            .maybeSingle();
          if (!sp) return;
          await supabase.from('operator_live_locations').upsert({
            operator_id: sp.id,
            booking_id: booking.id,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            is_sharing: true,
            updated_at: new Date().toISOString(),
          });
        },
      );
    };
    void start();

    return () => {
      cancelled = true;
      sub?.remove();
      if (supabase) {
        void supabase.auth.getUser().then(({ data: u }) => {
          if (!u.user || !supabase) return;
          void supabase
            .from('staff_profiles')
            .select('id')
            .eq('user_id', u.user.id)
            .maybeSingle()
            .then(({ data: sp }) => {
              if (sp && supabase) {
                void supabase
                  .from('operator_live_locations')
                  .update({ is_sharing: false, updated_at: new Date().toISOString() })
                  .eq('operator_id', sp.id);
              }
            });
        });
      }
    };
  }, [sharingLocation, booking]);
  const [loading, setLoading] = useState(true);
  const [hourStart, setHourStart] = useState('0');
  const [hourEnd, setHourEnd] = useState('0');
  const [actualAcres, setActualAcres] = useState('1');
  const [stuckMinutes, setStuckMinutes] = useState('0');
  const [stuckReason, setStuckReason] = useState('');
  const [dieselLiters, setDieselLiters] = useState('');
  const [dieselRupees, setDieselRupees] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [disputeFlag, setDisputeFlag] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!supabase || !id) {
      setLoading(false);
      return;
    }
    void supabase
      .from('bookings')
      .select(
        'id, operator_id, machine_id, service_type, frozen_rate_paise, rate_unit, farmers(full_name, phone), villages(name_en, name_hi), fields(name_label, area_acres), machines!bookings_machine_id_fkey(code, name, current_engine_hours)',
      )
      .eq('id', id)
      .single()
      .then(({ data, error }) => {
        if (!error && data) {
          const b = data as unknown as BookingDetail;
          setBooking(b);
          const start = Number(b.machines?.current_engine_hours ?? 0);
          setHourStart(String(start));
          setHourEnd(String(start + 3));
          setActualAcres(String(b.fields?.area_acres ?? 1));
        }
        setLoading(false);
      });
  }, [id]);

  const pickPhoto = async (fromCamera: boolean) => {
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Camera Permission', 'Camera access is needed to photograph the finished field.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({ quality: 0.6, base64: true });
      if (!res.canceled && res.assets[0]) {
        setPhotoUri(res.assets[0].uri);
        setPhotoBase64(res.assets[0].base64 ?? null);
      }
    } else {
      const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.6, base64: true });
      if (!res.canceled && res.assets[0]) {
        setPhotoUri(res.assets[0].uri);
        setPhotoBase64(res.assets[0].base64 ?? null);
      }
    }
  };

  const handleSubmit = async (forceOffline = false) => {
    if (!booking) return;
    const start = Number(hourStart);
    const end = Number(hourEnd);
    const acres = Number(actualAcres);
    const stuck = Number(stuckMinutes) || 0;

    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
      Alert.alert('Invalid Hours', 'End hour meter cannot be less than start hour meter.');
      return;
    }
    if (!Number.isFinite(acres) || acres <= 0) {
      Alert.alert('Invalid Acres', 'Actual acres covered must be greater than 0.');
      return;
    }
    if (!signatureDataUrl) {
      Alert.alert('Farmer Signature Required', 'Please ask the farmer to sign on screen.');
      return;
    }

    const payload = {
      offlineClientId: `mob-${booking.id}`,
      bookingId: booking.id,
      operatorId: booking.operator_id,
      machineId: booking.machine_id,
      hourMeterStart: start,
      hourMeterEnd: end,
      stuckMinutes: stuck,
      stuckReason: stuckReason.trim() || null,
      actualAcres: acres,
      localPhotoUri: photoUri,
      localPhotoBase64: photoBase64,
      signatureDataUrl,
      disputeFlag,
      disputeReason: disputeReason.trim() || null,
      dieselLiters: dieselLiters ? Number(dieselLiters) : null,
      dieselCostPaise: dieselRupees ? Math.round(Number(dieselRupees) * 100) : null,
      createdAt: new Date().toISOString(),
    };

    if (forceOffline) {
      enqueueOfflineJob(payload);
      Alert.alert('Saved Offline', 'Job card saved to SQLite queue. Sync when signal returns.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
      return;
    }

    setSubmitting(true);
    try {
      const outcome = await submitJobCardLive(payload, false);
      removeOfflineJobByBooking(booking.id);
      Alert.alert(
        'Job Submitted',
        outcome === 'billed'
          ? 'Job confirmed & bill generated (no GST).'
          : 'Job saved & sent for Manager Review.',
        [{ text: 'Done', onPress: () => router.back() }],
      );
    } catch (err) {
      if (isRealNetworkError(err)) {
        enqueueOfflineJob(payload);
        Alert.alert(
          'No Network Connection — Saved Offline',
          'Could not reach server; job card was safely saved on this phone.',
          [{ text: 'OK', onPress: () => router.back() }],
        );
      } else {
        Alert.alert('Submit Failed', formatMobileError(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1B4D3E" />
      </View>
    );
  }

  if (!booking) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Booking Not Found</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>{booking.farmers?.full_name}</Text>
        <Text style={styles.meta}>
          {booking.machines?.code} · {SERVICE_CATALOG[booking.service_type].labelEn} ·{' '}
          {booking.villages?.name_en}
        </Text>
        <Text style={styles.rate}>
          Frozen Rate: {formatInrFromPaise(booking.frozen_rate_paise)} /{' '}
          {booking.rate_unit === 'per_hour' ? 'hr' : 'acre'}
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Text style={styles.label}>Hour Start</Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={hourStart}
              onChangeText={setHourStart}
            />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Hour End</Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={hourEnd}
              onChangeText={setHourEnd}
            />
          </View>
        </View>

        <View style={styles.twoCol}>
        {booking?.status === 'in_progress' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }}>
            <Text style={styles.label}>Share live location</Text>
            <Switch value={sharingLocation} onValueChange={setSharingLocation} />
          </View>
        ) : null}

          <View style={styles.col}>
            <Text style={styles.label}>Actual Acres</Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={actualAcres}
              onChangeText={setActualAcres}
            />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Stuck Mins</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={stuckMinutes}
              onChangeText={setStuckMinutes}
            />
          </View>
        </View>

        {Number(stuckMinutes) > 0 ? (
          <>
            <Text style={styles.label}>Stuck Reason (Manager Review)</Text>
            <TextInput
              style={styles.input}
              value={stuckReason}
              onChangeText={setStuckReason}
              placeholder="Wet black soil / bund..."
            />
          </>
        ) : null}
      </View>

      {/* Photo */}
      <View style={styles.card}>
        <Text style={styles.label}>Finished Field Photo / खेत की फोटो</Text>
        <View style={styles.twoCol}>
          <Pressable style={[styles.secondaryBtn, styles.col]} onPress={() => void pickPhoto(true)}>
            <Text style={styles.secondaryBtnText}>Take Photo</Text>
          </Pressable>
          <Pressable style={[styles.secondaryBtn, styles.col]} onPress={() => void pickPhoto(false)}>
            <Text style={styles.secondaryBtnText}>From Gallery</Text>
          </Pressable>
        </View>
        {photoUri ? <Image source={{ uri: photoUri }} style={styles.preview} /> : null}
      </View>

      {/* Diesel */}
      <View style={styles.card}>
        <Text style={styles.label}>Diesel Fill (Optional)</Text>
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              placeholder="Liters"
              value={dieselLiters}
              onChangeText={setDieselLiters}
            />
          </View>
          <View style={styles.col}>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              placeholder="Cost ₹"
              value={dieselRupees}
              onChangeText={setDieselRupees}
            />
          </View>
        </View>
      </View>

      {/* Signature */}
      <View style={styles.card}>
        <SignatureCanvas onChange={setSignatureDataUrl} />
      </View>

      {/* Dispute */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.label}>Farmer Dispute (Manager Review)</Text>
          <Switch value={disputeFlag} onValueChange={setDisputeFlag} />
        </View>
        {disputeFlag ? (
          <TextInput
            style={styles.input}
            value={disputeReason}
            onChangeText={setDisputeReason}
            placeholder="Describe dispute..."
          />
        ) : null}
      </View>

      <Pressable
        style={styles.primaryBtn}
        onPress={() => void handleSubmit(false)}
        disabled={submitting}
      >
        <Text style={styles.primaryBtnText}>
          {submitting ? 'Submitting...' : 'Submit Job Card & Generate Bill'}
        </Text>
      </Pressable>

      <Pressable style={styles.amberBtn} onPress={() => void handleSubmit(true)}>
        <Text style={styles.primaryBtnText}>Save Offline (No Signal)</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: '#1B4D3E',
    gap: 10,
  },
  title: { fontSize: 20, fontWeight: '800', color: '#091712' },
  meta: { fontSize: 14, fontWeight: '600', color: '#284238' },
  rate: { fontSize: 15, fontWeight: '800', color: '#1B4D3E' },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 13, fontWeight: '700', color: '#091712' },
  input: {
    minHeight: 50,
    borderWidth: 2,
    borderColor: '#1B4D3E',
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    fontWeight: '700',
    backgroundColor: '#FFFFFF',
    color: '#091712',
  },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#1B4D3E',
    backgroundColor: '#E2F5EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: '#143B2F', fontWeight: '800', fontSize: 14 },
  preview: { height: 180, borderRadius: 12, marginTop: 6 },
  primaryBtn: {
    minHeight: 54,
    borderRadius: 14,
    backgroundColor: '#1B4D3E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  amberBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: '#D97706',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
