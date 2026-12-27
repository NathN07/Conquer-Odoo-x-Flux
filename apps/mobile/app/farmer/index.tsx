import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useRouter } from 'expo-router';
import {
  SERVICE_CATALOG,
  convertToAcres,
  voiceAssistantResponseSchema,
  type AreaUnit,
  type CropType,
  type ServiceType,
  type VoiceAssistantResponse,
} from '@dharti/shared';
import type { Session } from '@supabase/supabase-js';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File } from 'expo-file-system';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { supabase } from '../../src/lib/supabase';
import {
  extractVoiceError,
  getTodayIstIso,
  isSlotSelectableIst,
  planVoiceFormPrefill,
} from '../../src/lib/voice-assistant';

interface VillageOption {
  id: string;
  district_id: string;
  name_en: string;
  name_hi: string;
  districts?: { bigha_to_acre_factor: number } | null;
}

interface FarmerProfile {
  id: string;
  full_name: string;
  phone: string;
  village_id: string;
}

interface FieldOption {
  id: string;
  name_label: string;
  area_acres: number;
  original_area_value: number;
  original_area_unit: AreaUnit;
  crop: CropType;
}

interface FarmerRequestRow {
  id: string;
  field_id: string | null;
  service_type: ServiceType;
  requested_date: string;
  preferred_time_slot?: string | null;
  crop: CropType;
  computed_acres: number | null;
  original_area_value: number | null;
  original_area_unit: AreaUnit | null;
  status: string;
  created_at: string;
}

export default function FarmerPortalScreen() {
  const router = useRouter();
  const [lang, setLang] = useState<'hi' | 'en'>('hi');
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  // PIN Login / Register state
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authBusy, setAuthBusy] = useState(false);

  // Weather & Operator Live Location
  const [weather, setWeather] = useState<{ temp: number; rainMm: number; place: string; updatedAt: string } | null>(null);
  const [opLocation, setOpLocation] = useState<{ sharing: boolean; operator_name?: string; lat?: number; lng?: number; updated_at?: string } | null>(null);

  // Farmer data state
  const [farmer, setFarmer] = useState<FarmerProfile | null>(null);
  const [villages, setVillages] = useState<VillageOption[]>([]);
  const [villagesError, setVillagesError] = useState<string | null>(null);
  const [loadingVillages, setLoadingVillages] = useState(false);
  const [villageSearch, setVillageSearch] = useState('');
  const [fields, setFields] = useState<FieldOption[]>([]);
  const [requests, setRequests] = useState<FarmerRequestRow[]>([]);
  const [tab, setTab] = useState<'book' | 'requests'>('book');

  // New farmer onboarding (asked only once)
  const [newName, setNewName] = useState('');
  const [newVillageId, setNewVillageId] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Self-booking form
  const [serviceType, setServiceType] = useState<ServiceType>('tractor_rotavator');
  const [selectedFieldId, setSelectedFieldId] = useState('');
  const [addingField, setAddingField] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [areaValue, setAreaValue] = useState('4');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('bigha');
  const [crop, setCrop] = useState<CropType>('soybean');
  const [preferredDate, setPreferredDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [slots, setSlots] = useState<Array<{ label: string; available: boolean }>>([]);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [submittingReq, setSubmittingReq] = useState(false);

  // Voice booking assistant state (all hooks remain unconditionally above any early return)
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder, 250);
  const autoStopTriggeredRef = useRef(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceResult, setVoiceResult] = useState<VoiceAssistantResponse | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const loadPublicVillages = useCallback(async () => {
    if (!supabase) return;
    setLoadingVillages(true);
    setVillagesError(null);
    const { data, error } = await supabase
      .from('villages')
      .select('id, name_en, name_hi')
      .order('name_en');
    if (error) {
      setVillagesError(error.message);
    } else if (Array.isArray(data)) {
      setVillages(data as unknown as VillageOption[]);
    }
    setLoadingVillages(false);
  }, []);

  useEffect(() => {
    void loadPublicVillages();
  }, [loadPublicVillages]);

  useEffect(() => {
    return () => {
      void Speech.stop();
    };
  }, []);
  const dateOffsetIso = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  };

  const loadFarmerData = useCallback(async (uid: string) => {
    if (!supabase) return;
    setLoading(true);
    const [vilRes, fRes] = await Promise.all([
      supabase.from('villages').select('id, district_id, name_en, name_hi, districts(bigha_to_acre_factor)').order('name_en'),
      supabase.from('farmers').select('id, full_name, phone, village_id').eq('user_id', uid).maybeSingle(),
    ]);
    if (vilRes.data) setVillages(vilRes.data as unknown as VillageOption[]);

    const profile = (fRes.data as FarmerProfile | null) ?? null;
    setFarmer(profile);

    if (profile) {
      const [fldRes, reqRes] = await Promise.all([
        supabase.from('fields').select('*').eq('farmer_id', profile.id).order('name_label'),
        supabase
          .from('booking_requests')
          .select('id, field_id, service_type, requested_date, preferred_time_slot, crop, computed_acres, original_area_value, original_area_unit, status, created_at')
          .eq('farmer_id', profile.id)
          .order('created_at', { ascending: false }),
      ]);
      const loadedFields = (fldRes.data ?? []) as FieldOption[];
      const loadedReqs = (reqRes.data ?? []) as FarmerRequestRow[];
      setFields(loadedFields);
      setRequests(loadedReqs);

      if (loadedFields.length > 0) {
        setAddingField(false);
        const lastUsedFieldId = loadedReqs.find(
          (r) => r.field_id && loadedFields.some((f) => f.id === r.field_id),
        )?.field_id;
        setSelectedFieldId((prev) =>
          prev && loadedFields.some((f) => f.id === prev)
            ? prev
            : (lastUsedFieldId ?? loadedFields[0]!.id),
        );
      } else {
        setAddingField(true);
      }
    }
    setLoading(false);
  }, [selectedFieldId]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) {
        void loadFarmerData(data.session.user.id);
      } else {
        setLoading(false);
      }
    });
  }, [loadFarmerData]);

  const loadSlots = useCallback(async () => {
    if (!supabase || !preferredDate) return;
    setSlotsError(null);
    const { data, error } = await supabase.rpc('get_service_slot_availability', {
      p_service_type: serviceType,
      p_date: preferredDate,
    });
    if (error) {
      setSlotsError(error.message);
      setSlots([]);
    } else if (Array.isArray(data)) {
      setSlots(data as Array<{ label: string; available: boolean }>);
    }
  }, [serviceType, preferredDate]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  useEffect(() => {
    let cancelled = false;
    const fetchWeather = async () => {
      let lat = 22.7196;
      let lng = 75.8577;
      let place = 'Indore';
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
          lat = pos.coords.latitude;
          lng = pos.coords.longitude;
          place = lang === 'hi' ? 'आपका स्थान' : 'Current Location';
        }
      } catch {
        // Fallback to Indore
      }
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current_weather=true&daily=precipitation_sum&forecast_days=1&timezone=Asia/Kolkata`,
        );
        const d = await res.json();
        if (!cancelled && d?.current_weather) {
          setWeather({
            temp: d.current_weather.temperature,
            rainMm: d.daily?.precipitation_sum?.[0] ?? 0,
            place,
            updatedAt: new Date().toLocaleTimeString('en-IN', {
              timeZone: 'Asia/Kolkata',
              hour: '2-digit',
              minute: '2-digit',
            }),
          });
        }
      } catch {
        // Ignore network error
      }
    };
    void fetchWeather();
    const timer = setInterval(() => void fetchWeather(), 10 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [lang]);

  useEffect(() => {
    if (!supabase || !session || !farmer) return;
    const checkOp = async () => {
      if (!supabase) return;
      const { data: bks } = await supabase
        .from('bookings')
        .select('id')
        .eq('farmer_id', farmer.id)
        .eq('status', 'in_progress')
        .limit(1);
      const bkId = bks?.[0]?.id;
      if (!bkId) {
        setOpLocation(null);
        return;
      }
      const { data: loc } = await supabase.rpc('farmer_get_assigned_operator_location', {
        p_booking_id: bkId,
      });
      if (loc) setOpLocation(loc as typeof opLocation);
    };
    void checkOp();
    const timer = setInterval(() => void checkOp(), 15000);
    return () => clearInterval(timer);
  }, [session, farmer]);

  const handlePinLogin = async () => {
    if (!supabase) return;
    const cleanPhone = phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone) || !/^\d{6}$/.test(pin)) {
      Alert.alert('Invalid Input', 'Enter a valid 10-digit mobile number and 6-digit PIN.');
      return;
    }
    setAuthBusy(true);
    try {
      const { data: authData, error: signErr } = await supabase.auth.signInWithPassword({
        email: `farmer_${cleanPhone}@farmer.dharti.internal`,
        password: pin,
      });
      if (signErr) throw signErr;
      setSession(authData.session);
      if (authData.session) {
        await loadFarmerData(authData.session.user.id);
      }
    } catch {
      Alert.alert('Login Failed', 'Wrong mobile number or PIN.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePinRegister = async () => {
    if (!supabase) return;
    const cleanPhone = phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    if (!newName.trim() || !newVillageId || !/^[6-9]\d{9}$/.test(cleanPhone) || !/^\d{6}$/.test(pin)) {
      Alert.alert('Invalid Input', 'Enter name, village, 10-digit mobile, and 6-digit PIN.');
      return;
    }
    if (pin !== pinConfirm) {
      Alert.alert('PIN Mismatch', 'PINs do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('farmer-auth', {
        body: {
          action: 'register',
          phone: cleanPhone,
          pin,
          full_name: newName.trim(),
          village_id: newVillageId,
        },
      });
      if (error || data?.error) {
        throw new Error(data?.error ?? error?.message ?? 'Registration failed');
      }
      const { data: authData, error: signErr } = await supabase.auth.signInWithPassword({
        email: data.email,
        password: pin,
      });
      if (signErr) throw signErr;
      setSession(authData.session);
      if (authData.session) {
        await loadFarmerData(authData.session.user.id);
      }
    } catch (err) {
      Alert.alert('Registration Failed', (err as { message?: string }).message ?? 'Could not register');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveNewFarmer = async () => {
    if (!supabase || !session) return;
    if (!newName.trim() || !newVillageId) {
      Alert.alert('Missing Info', lang === 'hi' ? 'अपना नाम और गाँव चुनें।' : 'Enter your name and village.');
      return;
    }
    setSavingProfile(true);
    const cleanPhone = phone.trim().replace(/^\+91/, '') || session.user.email?.replace('farmer_', '').split('@')[0] || '';
    const { error } = await supabase.from('farmers').insert({
      user_id: session.user.id,
      full_name: newName.trim(),
      phone: cleanPhone,
      village_id: newVillageId,
      preferred_language: lang,
    });
    setSavingProfile(false);
    if (error) {
      Alert.alert('Error', error.message);
      return;
    }
    await loadFarmerData(session.user.id);
  };

  const handleSubmitBookingRequest = async () => {
    if (!supabase || !farmer) return;
    setSubmittingReq(true);
    try {
      let fieldId = selectedFieldId;
      let acres = 0;
      let origVal = Number(areaValue);
      let origUnit: AreaUnit = areaUnit;

      if (addingField || fields.length === 0) {
        const label = newFieldLabel.trim() || `${farmer.full_name} खेत`;
        const existingDup = fields.find(
          (f) => f.name_label.trim().toLowerCase() === label.toLowerCase(),
        );
        if (existingDup) {
          fieldId = existingDup.id;
          acres = Number(existingDup.area_acres);
          origVal = Number(existingDup.original_area_value);
          origUnit = existingDup.original_area_unit;
        } else {
          const village = villages.find((v) => v.id === farmer.village_id);
          const factor = Number(village?.districts?.bigha_to_acre_factor ?? 0.625);
          acres = convertToAcres(origVal, origUnit, factor);
          const { data: newFld, error: fldErr } = await supabase
            .from('fields')
            .insert({
              farmer_id: farmer.id,
              village_id: farmer.village_id,
              name_label: label,
              area_acres: acres,
              original_area_value: origVal,
              original_area_unit: origUnit,
              crop,
            })
            .select()
            .single();
          if (fldErr) throw fldErr;
          fieldId = newFld.id;
        }
      } else {
        const chosen = fields.find((f) => f.id === selectedFieldId);
        if (!chosen) throw new Error('Select a field');
        acres = Number(chosen.area_acres);
        origVal = Number(chosen.original_area_value);
        origUnit = chosen.original_area_unit;
      }

      const { error: reqErr } = await supabase.from('booking_requests').insert({
        farmer_id: farmer.id,
        field_id: fieldId,
        village_id: farmer.village_id,
        source: 'farmer_app',
        caller_name: farmer.full_name,
        caller_phone: farmer.phone,
        service_type: serviceType,
        requested_date: preferredDate,
        preferred_time_slot: selectedSlot || null,
        crop,
        crop_urgency: 1,
        original_area_value: origVal,
        original_area_unit: origUnit,
        computed_acres: acres,
        notes: 'Submitted by farmer via Dharti mobile app',
        status: 'new',
      });
      if (reqErr) throw reqErr;

      Alert.alert(
        lang === 'hi' ? 'अनुरोध भेजा गया' : 'Request Sent',
        lang === 'hi'
          ? 'आपका अनुरोध कतार में जोड़ दिया गया है। स्टाफ जल्द ही मशीन तय करेगा।'
          : 'Your request is in the queue. Staff will confirm your machine slot soon.',
      );
      setAddingField(false);
      setTab('requests');
      if (session) await loadFarmerData(session.user.id);
    } catch (err) {
      Alert.alert('Error', (err as { message?: string }).message ?? 'Could not submit request');
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleSubmitRecordedAudio = useCallback(
    async (uri: string, durationSec: number) => {
      if (!supabase || !session || !farmer) return;
      setVoiceBusy(true);
      setVoiceError(null);
      setVoiceNotice(null);
      try {
        const audioBase64 = await new File(uri).base64();
        const { data, error } = await supabase.functions.invoke('voice-assistant', {
          body: {
            audio_base64: audioBase64,
            mime_type: 'audio/m4a',
            duration_seconds: Math.min(30, Math.max(1, Math.round(durationSec))),
            language: lang,
          },
        });

        if (error) {
          const parsedErr = await extractVoiceError(error, lang);
          setVoiceError(parsedErr.message);
          return;
        }

        if (data && typeof (data as { error?: unknown }).error === 'string') {
          setVoiceError((data as { error: string }).error);
          return;
        }

        const parsed = voiceAssistantResponseSchema.safeParse(data);
        if (!parsed.success) {
          setVoiceError(
            lang === 'hi'
              ? 'वॉइस जवाब समझा नहीं जा सका। कृपया नीचे फॉर्म से बुकिंग करें।'
              : 'Could not read assistant response. Please use the booking form below.',
          );
          return;
        }

        const ai = parsed.data;
        const targetService = ai.service_type ?? serviceType;
        const todayIst = getTodayIstIso();
        const targetDate =
          ai.requested_date && ai.requested_date >= todayIst ? ai.requested_date : preferredDate;

        // Fetch fresh availability for the AI-matched service/date so we never pre-select a busy slot
        let targetSlots = slots;
        if (ai.service_type || ai.requested_date) {
          const { data: freshSlots } = await supabase.rpc('get_service_slot_availability', {
            p_service_type: targetService,
            p_date: targetDate,
          });
          if (Array.isArray(freshSlots)) {
            targetSlots = freshSlots as Array<{ label: string; available: boolean }>;
            setSlots(targetSlots);
          }
        }

        const plan = planVoiceFormPrefill(
          ai,
          fields.map((f) => f.id),
          targetSlots,
          targetDate,
        );

        if (plan.nextServiceType) setServiceType(plan.nextServiceType);
        if (plan.nextFieldId) {
          setAddingField(false);
          setSelectedFieldId(plan.nextFieldId);
        }
        if (plan.nextDate) {
          setShowCustomDate(false);
          setPreferredDate(plan.nextDate);
        }
        if (plan.nextSlot) {
          setSelectedSlot(plan.nextSlot);
        } else if (plan.clearSlot) {
          setSelectedSlot('');
        }

        if (plan.slotUnavailable) {
          setVoiceNotice(
            lang === 'hi'
              ? 'बोलकर मांगा गया समय खाली नहीं है। कृपया नीचे उपलब्ध (Free) स्लॉट चुनें।'
              : 'The requested time slot is already booked/past. Please pick an available Free slot below.',
          );
        } else {
          setVoiceNotice(
            lang === 'hi'
              ? 'फॉर्म भर दिया गया है — विवरण जांचकर नीचे "बुकिंग अनुरोध भेजें" दबाएं।'
              : 'Form pre-filled — please review the details and press Submit Booking Request below.',
          );
        }

        setVoiceResult(ai);
        void Speech.stop().then(() => {
          Speech.speak(ai.reply, {
            language: lang === 'hi' ? 'hi-IN' : 'en-IN',
            rate: 0.95,
          });
        });
      } catch (err) {
        const parsedErr = await extractVoiceError(err, lang);
        setVoiceError(parsedErr.message);
      } finally {
        setVoiceBusy(false);
      }
    },
    [farmer, fields, lang, preferredDate, serviceType, session, slots],
  );

  const handleStopAndSendVoice = useCallback(async () => {
    if (!recorderState.isRecording) return;
    const durationSec = Math.max(1, recorderState.durationMillis / 1000);
    try {
      await audioRecorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = audioRecorder.uri;
      if (!uri) {
        setVoiceError(
          lang === 'hi'
            ? 'ऑडियो रिकॉर्ड नहीं हो पाया। कृपया फिर से कोशिश करें।'
            : 'No audio recording was captured. Please try again.',
        );
        return;
      }
      await handleSubmitRecordedAudio(uri, durationSec);
    } catch (err) {
      const parsedErr = await extractVoiceError(err, lang);
      setVoiceError(parsedErr.message);
    }
  }, [audioRecorder, handleSubmitRecordedAudio, lang, recorderState.durationMillis, recorderState.isRecording]);

  useEffect(() => {
    if (!recorderState.isRecording) {
      autoStopTriggeredRef.current = false;
      return;
    }
    if (recorderState.durationMillis >= 29_500 && !autoStopTriggeredRef.current) {
      autoStopTriggeredRef.current = true;
      void handleStopAndSendVoice();
    }
  }, [handleStopAndSendVoice, recorderState.durationMillis, recorderState.isRecording]);

  const handleToggleVoice = async () => {
    if (!supabase || !session || !farmer || voiceBusy) return;
    if (recorderState.isRecording) {
      await handleStopAndSendVoice();
      return;
    }
    setVoiceError(null);
    setVoiceNotice(null);
    try {
      await Speech.stop();
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setVoiceError(
          lang === 'hi'
            ? 'माइक की अनुमति नहीं मिली। फोन सेटिंग से माइक चालू करें या नीचे मैनुअल फॉर्म से बुक करें।'
            : 'Microphone permission denied. Allow mic access in settings or use the manual form below.',
        );
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
    } catch (err) {
      const parsedErr = await extractVoiceError(err, lang);
      setVoiceError(parsedErr.message);
    }
  };

  const handleSignOut = async () => {
    await Speech.stop();
    if (recorderState.isRecording) {
      try {
        await audioRecorder.stop();
      } catch {
        // Ignore stop error on signout
      }
    }
    if (supabase) await supabase.auth.signOut();
    setSession(null);
    setFarmer(null);
    setVoiceResult(null);
    setVoiceError(null);
    setVoiceNotice(null);
    router.replace('/');
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1B4D3E" />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => {
            if (session) void loadFarmerData(session.user.id);
          }}
        />
      }
    >
      <View style={styles.topRow}>
        <Pressable
          style={styles.secondaryBtn}
          onPress={() => setLang((p) => (p === 'hi' ? 'en' : 'hi'))}
        >
          <Text style={styles.secondaryBtnText}>{lang === 'hi' ? 'English' : 'हिंदी'}</Text>
        </Pressable>
        {session ? (
          <Pressable style={styles.secondaryBtn} onPress={() => void handleSignOut()}>
            <Text style={styles.secondaryBtnText}>{lang === 'hi' ? 'बाहर निकलें' : 'Sign Out'}</Text>
          </Pressable>
        ) : null}
      </View>

      {weather ? (
        <View style={styles.card}>
          <Text style={styles.label}>
            {lang === 'hi' ? `मौसम · ${weather.place}` : `Weather · ${weather.place}`}
          </Text>
          <Text style={{ fontSize: 20, fontWeight: '800', color: '#1B4D3E' }}>
            {weather.temp}°C · {weather.rainMm} mm {lang === 'hi' ? 'बारिश' : 'rain'}
          </Text>
          <Text style={styles.muted}>
            {lang === 'hi' ? 'अंतिम अपडेट:' : 'Last updated:'} {weather.updatedAt} IST
          </Text>
        </View>
      ) : null}

      {opLocation?.sharing ? (
        <View style={[styles.card, { borderColor: '#F59E0B', borderWidth: 1.5 }]}>
          <Text style={styles.label}>
            {lang === 'hi' ? 'ऑपरेटर लाइव लोकेशन' : 'Assigned Operator Live Location'}
          </Text>
          <Text style={{ fontWeight: '800', color: '#14202a' }}>
            {opLocation.operator_name ?? 'Operator'}
          </Text>
          <Text style={styles.muted}>
            GPS: {opLocation.lat?.toFixed(4)}, {opLocation.lng?.toFixed(4)}
          </Text>
        </View>
      ) : null}

      {!session ? (
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
            <Pressable
              style={[styles.secondaryBtn, { flex: 1 }, authMode === 'login' && { backgroundColor: '#1B4D3E' }]}
              onPress={() => setAuthMode('login')}
            >
              <Text style={[styles.secondaryBtnText, authMode === 'login' && { color: '#fff' }]}>
                {lang === 'hi' ? 'लॉगिन (PIN)' : 'Login (PIN)'}
              </Text>
            </Pressable>
            <Pressable
              style={[styles.secondaryBtn, { flex: 1 }, authMode === 'register' && { backgroundColor: '#1B4D3E' }]}
              onPress={() => setAuthMode('register')}
            >
              <Text style={[styles.secondaryBtnText, authMode === 'register' && { color: '#fff' }]}>
                {lang === 'hi' ? 'नया पंजीकरण' : 'Register'}
              </Text>
            </Pressable>
          </View>

          {authMode === 'register' ? (
            <>
              <Text style={styles.label}>{lang === 'hi' ? 'पूरा नाम' : 'Full Name'}</Text>
              <TextInput style={styles.input} placeholder="Ramesh Patidar" value={newName} onChangeText={setNewName} />
              <Text style={styles.label}>{lang === 'hi' ? 'गाँव चुनें' : 'Select Village'}</Text>
              <TextInput
                style={styles.input}
                placeholder={lang === 'hi' ? 'गाँव खोजें...' : 'Search village...'}
                value={villageSearch}
                onChangeText={setVillageSearch}
              />
              {villagesError ? (
                <View style={{ gap: 6 }}>
                  <Text style={{ color: '#b91c1c', fontWeight: '600', fontSize: 12 }}>{villagesError}</Text>
                  <Pressable style={styles.secondaryBtn} onPress={() => void loadPublicVillages()}>
                    <Text style={styles.secondaryBtnText}>{lang === 'hi' ? 'पुनः प्रयास करें' : 'Retry'}</Text>
                  </Pressable>
                </View>
              ) : loadingVillages ? (
                <ActivityIndicator size="small" color="#1B4D3E" />
              ) : (
                <View style={styles.chipWrap}>
                  {villages
                    .filter((v) => {
                      const q = villageSearch.trim().toLowerCase();
                      if (!q) return true;
                      return v.name_en.toLowerCase().includes(q) || v.name_hi.toLowerCase().includes(q);
                    })
                    .map((v) => {
                      const active = newVillageId === v.id;
                      return (
                        <Pressable
                          key={v.id}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => setNewVillageId(v.id)}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {lang === 'hi' ? v.name_hi : v.name_en}
                          </Text>
                        </Pressable>
                      );
                    })}
                </View>
              )}
            </>
          ) : null}

          <Text style={styles.label}>{lang === 'hi' ? '10-अंकों का मोबाइल नंबर' : '10-digit Mobile'}</Text>
          <TextInput
            style={styles.input}
            keyboardType="phone-pad"
            maxLength={10}
            placeholder="9826111001"
            value={phone}
            onChangeText={setPhone}
          />
          <Text style={styles.label}>{lang === 'hi' ? '6-अंकों का पिन' : '6-digit PIN'}</Text>
          <TextInput
            style={styles.input}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            placeholder="••••••"
            value={pin}
            onChangeText={setPin}
          />
          {authMode === 'register' ? (
            <>
              <Text style={styles.label}>{lang === 'hi' ? 'पिन दोबारा डालें' : 'Confirm 6-digit PIN'}</Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="••••••"
                value={pinConfirm}
                onChangeText={setPinConfirm}
              />
            </>
          ) : null}
          <Pressable
            style={styles.primaryBtn}
            onPress={() => void (authMode === 'login' ? handlePinLogin() : handlePinRegister())}
            disabled={authBusy}
          >
            <Text style={styles.primaryBtnText}>
              {authBusy ? '...' : authMode === 'login' ? (lang === 'hi' ? 'लॉगिन करें' : 'Sign In') : (lang === 'hi' ? 'खाता बनाएं' : 'Create Account')}
            </Text>
          </Pressable>
        </View>
      ) : !farmer ? (
        <View style={styles.card}>
          <Text style={styles.title}>
            {lang === 'hi' ? 'आपका विवरण (सिर्फ एक बार)' : 'Your Details (Asked Only Once)'}
          </Text>
          <Text style={styles.label}>{lang === 'hi' ? 'पूरा नाम *' : 'Full Name *'}</Text>
          <TextInput style={styles.input} value={newName} onChangeText={setNewName} />

          <Text style={styles.label}>{lang === 'hi' ? 'गाँव चुनें *' : 'Select Village *'}</Text>
          <View style={styles.chipWrap}>
            {villages.slice(0, 12).map((v) => (
              <Pressable
                key={v.id}
                style={[styles.chip, newVillageId === v.id && styles.chipActive]}
                onPress={() => setNewVillageId(v.id)}
              >
                <Text style={[styles.chipText, newVillageId === v.id && styles.chipTextActive]}>
                  {lang === 'hi' ? v.name_hi : v.name_en}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => void handleSaveNewFarmer()}
            disabled={savingProfile}
          >
            <Text style={styles.primaryBtnText}>
              {lang === 'hi' ? 'सहेजें और आगे बढ़ें' : 'Save & Continue'}
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.title}>
              {lang === 'hi' ? `नमस्ते, ${farmer.full_name} जी` : `Welcome, ${farmer.full_name}`}
            </Text>
            <View style={styles.twoCol}>
              <Pressable
                style={[styles.tabBtn, tab === 'book' && styles.tabBtnActive]}
                onPress={() => setTab('book')}
              >
                <Text style={[styles.tabText, tab === 'book' && styles.tabTextActive]}>
                  {lang === 'hi' ? 'मशीन बुक करें' : 'Book Machine'}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.tabBtn, tab === 'requests' && styles.tabBtnActive]}
                onPress={() => setTab('requests')}
              >
                <Text style={[styles.tabText, tab === 'requests' && styles.tabTextActive]}>
                  {lang === 'hi' ? `मेरे अनुरोध (${requests.length})` : `My Requests (${requests.length})`}
                </Text>
              </Pressable>
            </View>
          </View>

          {tab === 'book' ? (
            <View style={{ gap: 14 }}>
              <View style={[styles.card, { backgroundColor: '#EEF8F3' }]}>
                <Text style={styles.title}>
                  {lang === 'hi' ? 'आवाज़ से बुकिंग भरें' : 'Voice Booking Assistant'}
                </Text>
                <Text style={styles.muted}>
                  {lang === 'hi'
                    ? 'माइक दबाकर बताएं कौन-सी मशीन, किस दिन और किस समय चाहिए (अधिकतम 30 सेकंड)। यह केवल फॉर्म भरेगा।'
                    : 'Tap the mic and say the machine, date, time, and field (max 30s). It only fills the form below.'}
                </Text>

                <Pressable
                  style={[
                    styles.micBtn,
                    recorderState.isRecording && styles.micBtnRecording,
                    voiceBusy && { opacity: 0.7 },
                  ]}
                  onPress={() => void handleToggleVoice()}
                  disabled={voiceBusy}
                >
                  {voiceBusy ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.micBtnText}>
                      {recorderState.isRecording
                        ? lang === 'hi'
                          ? `⏹️ रोकें · ${Math.min(30, Math.ceil(recorderState.durationMillis / 1000))}s / 30s`
                          : `⏹️ Tap to Stop · ${Math.min(30, Math.ceil(recorderState.durationMillis / 1000))}s / 30s`
                        : lang === 'hi'
                          ? '🎤 बोलने के लिए दबाएं (30s)'
                          : '🎤 Tap to Speak (Max 30s)'}
                    </Text>
                  )}
                </Pressable>

                {voiceError ? (
                  <View style={styles.voiceErrorBox}>
                    <Text style={styles.voiceErrorText}>{voiceError}</Text>
                  </View>
                ) : null}

                {voiceResult ? (
                  <View style={styles.voiceReplyBox}>
                    {voiceResult.transcript ? (
                      <Text style={styles.muted}>
                        <Text style={{ fontWeight: '800', color: '#091712' }}>
                          {lang === 'hi' ? 'आपने कहा: ' : 'Heard: '}
                        </Text>
                        {voiceResult.transcript}
                      </Text>
                    ) : null}
                    <Text style={{ fontSize: 15, fontWeight: '700', color: '#1B4D3E' }}>
                      {voiceResult.reply}
                    </Text>
                    {voiceNotice ? (
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#B45309' }}>
                        {voiceNotice}
                      </Text>
                    ) : null}
                    <Pressable
                      style={styles.secondaryBtn}
                      onPress={() => {
                        void Speech.stop().then(() => {
                          Speech.speak(voiceResult.reply, {
                            language: lang === 'hi' ? 'hi-IN' : 'en-IN',
                            rate: 0.95,
                          });
                        });
                      }}
                    >
                      <Text style={styles.secondaryBtnText}>
                        🔊 {lang === 'hi' ? 'दोबारा सुनें' : 'Speak Reply Again'}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              <View style={styles.card}>
                <Text style={styles.label}>{lang === 'hi' ? '1. सेवा चुनें' : '1. Select Service'}</Text>
              <View style={styles.chipWrap}>
                {(Object.keys(SERVICE_CATALOG) as ServiceType[]).map((key) => (
                  <Pressable
                    key={key}
                    style={[styles.chip, serviceType === key && styles.chipActive]}
                    onPress={() => setServiceType(key)}
                  >
                    <Text style={[styles.chipText, serviceType === key && styles.chipTextActive]}>
                      {lang === 'hi' ? SERVICE_CATALOG[key].labelHi : SERVICE_CATALOG[key].labelEn}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>{lang === 'hi' ? '2. खेत चुनें' : '2. Select Field'}</Text>
              {fields.length > 0 && !addingField ? (
                <View style={{ gap: 8 }}>
                  {fields.map((f) => {
                    const active = selectedFieldId === f.id;
                    return (
                      <Pressable
                        key={f.id}
                        style={[styles.fieldCard, active && styles.fieldCardActive]}
                        onPress={() => setSelectedFieldId(f.id)}
                      >
                        <Text style={[styles.fieldCardTitle, active && styles.chipTextActive]}>
                          {f.name_label}
                        </Text>
                        <Text style={[styles.fieldCardMeta, active && styles.chipTextActive]}>
                          {f.area_acres} acres ({f.original_area_value} {f.original_area_unit}) · {f.crop}
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable style={styles.secondaryBtn} onPress={() => setAddingField(true)}>
                    <Text style={styles.secondaryBtnText}>
                      + {lang === 'hi' ? 'नया खेत जोड़ें' : 'Add New Field'}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  {fields.length > 0 ? (
                    <Pressable onPress={() => setAddingField(false)}>
                      <Text style={styles.linkText}>
                        ← {lang === 'hi' ? 'सहेजे गए खेत चुनें' : 'Back to Saved Fields'}
                      </Text>
                    </Pressable>
                  ) : null}
                  <TextInput
                    style={styles.input}
                    placeholder={lang === 'hi' ? 'खेत का नाम (जैसे: नाला वाला खेत)' : 'Field name'}
                    value={newFieldLabel}
                    onChangeText={setNewFieldLabel}
                  />
                  <View style={styles.twoCol}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      keyboardType="decimal-pad"
                      value={areaValue}
                      onChangeText={setAreaValue}
                    />
                    <Pressable
                      style={[styles.secondaryBtn, { minWidth: 96 }]}
                      onPress={() => setAreaUnit((u) => (u === 'bigha' ? 'acre' : 'bigha'))}
                    >
                      <Text style={styles.secondaryBtnText}>
                        {areaUnit === 'bigha'
                          ? lang === 'hi'
                            ? 'बीघा'
                            : 'Bigha'
                          : lang === 'hi'
                            ? 'एकड़'
                            : 'Acre'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}

              <Text style={styles.label}>{lang === 'hi' ? '3. फसल' : '3. Crop'}</Text>
              <View style={styles.chipWrap}>
                {(['soybean', 'wheat', 'other'] as CropType[]).map((c) => (
                  <Pressable
                    key={c}
                    style={[styles.chip, crop === c && styles.chipActive]}
                    onPress={() => setCrop(c)}
                  >
                    <Text style={[styles.chipText, crop === c && styles.chipTextActive]}>
                      {c === 'soybean'
                        ? lang === 'hi'
                          ? 'सोयाबीन'
                          : 'Soybean'
                        : c === 'wheat'
                          ? lang === 'hi'
                            ? 'गेहूँ'
                            : 'Wheat'
                          : lang === 'hi'
                            ? 'अन्य'
                            : 'Other'}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>
                {lang === 'hi' ? '4. पसंदीदा तारीख चुनें' : '4. Preferred Date'}
              </Text>
              <View style={styles.chipWrap}>
                {[
                  { label: lang === 'hi' ? 'आज' : 'Today', days: 0 },
                  { label: lang === 'hi' ? 'कल' : 'Tomorrow', days: 1 },
                  { label: lang === 'hi' ? 'परसों' : 'Day After', days: 2 },
                ].map((opt) => {
                  const val = dateOffsetIso(opt.days);
                  const active = !showCustomDate && preferredDate === val;
                  return (
                    <Pressable
                      key={opt.days}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => {
                        setShowCustomDate(false);
                        setPreferredDate(val);
                      }}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  style={[styles.chip, showCustomDate && styles.chipActive]}
                  onPress={() => setShowCustomDate((v) => !v)}
                >
                  <Text style={[styles.chipText, showCustomDate && styles.chipTextActive]}>
                    {lang === 'hi' ? '📅 तारीख लिखें' : '📅 Pick Date'}
                  </Text>
                </Pressable>
              </View>
              {showCustomDate ? (
                <TextInput
                  style={styles.input}
                  value={preferredDate}
                  onChangeText={setPreferredDate}
                  placeholder="YYYY-MM-DD"
                />
              ) : null}

              <View style={{ marginTop: 10, gap: 6 }}>
                <Text style={styles.label}>
                  {lang === 'hi' ? 'उपलब्ध समय (Free Time Slots)' : 'Available Time Slots'}
                </Text>
                {slotsError ? (
                  <View style={{ gap: 6 }}>
                    <Text style={{ color: '#b91c1c', fontSize: 12 }}>{slotsError}</Text>
                    <Pressable style={styles.secondaryBtn} onPress={() => void loadSlots()}>
                      <Text style={styles.secondaryBtnText}>{lang === 'hi' ? 'पुनः प्रयास करें' : 'Retry'}</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {slots.map((s) => {
                      const active = selectedSlot === s.label;
                      const disabled = !isSlotSelectableIst(s.label, s.available, preferredDate);
                      return (
                        <Pressable
                          key={s.label}
                          disabled={disabled}
                          onPress={() => setSelectedSlot(s.label)}
                          style={[
                            styles.chip,
                            disabled && { opacity: 0.4, borderColor: '#FCA5A5' },
                            active && styles.chipActive,
                          ]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {s.label} · {disabled ? (lang === 'hi' ? 'बुक' : 'Booked') : (lang === 'hi' ? 'खाली' : 'Free')}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>

              <Pressable
                style={styles.primaryBtn}
                onPress={() => void handleSubmitBookingRequest()}
                disabled={submittingReq}
              >
                <Text style={styles.primaryBtnText}>
                  {submittingReq
                    ? '...'
                    : lang === 'hi'
                      ? 'बुकिंग अनुरोध भेजें'
                      : 'Submit Booking Request'}
                </Text>
              </Pressable>
              </View>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {requests.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.muted}>
                    {lang === 'hi' ? 'अभी कोई अनुरोध नहीं है।' : 'No booking requests yet.'}
                  </Text>
                </View>
              ) : (
                requests.map((r) => (
                  <View key={r.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.rateText}>
                        {lang === 'hi'
                          ? SERVICE_CATALOG[r.service_type].labelHi
                          : SERVICE_CATALOG[r.service_type].labelEn}
                      </Text>
                      <Text style={styles.statusBadge}>{r.status.toUpperCase()}</Text>
                    </View>
                    <Text style={styles.muted}>
                      {r.requested_date}{r.preferred_time_slot ? ` · ${r.preferred_time_slot}` : ''} · {r.computed_acres ?? '-'} acres ({r.crop})
                    </Text>
                  </View>
                ))
              )}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: '#1B4D3E',
    gap: 10,
  },
  title: { fontSize: 20, fontWeight: '800', color: '#091712' },
  muted: { fontSize: 14, color: '#456257' },
  label: { fontSize: 14, fontWeight: '700', color: '#091712', marginTop: 4 },
  input: {
    minHeight: 50,
    borderWidth: 2,
    borderColor: '#1B4D3E',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '700',
    backgroundColor: '#FFFFFF',
    color: '#091712',
  },
  primaryBtn: {
    minHeight: 54,
    borderRadius: 14,
    backgroundColor: '#1B4D3E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  amberBtn: {
    minHeight: 54,
    borderRadius: 14,
    backgroundColor: '#D97706',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  secondaryBtn: {
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#1B4D3E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: '#1B4D3E', fontWeight: '700', fontSize: 14 },
  demoBanner: {
    backgroundColor: '#FEF3C7',
    borderColor: '#D97706',
    borderWidth: 2,
    borderRadius: 12,
    padding: 12,
  },
  demoText: { color: '#78350F', fontWeight: '800', textAlign: 'center', fontSize: 15 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#CFE2D8',
    backgroundColor: '#F2FBF7',
  },
  chipActive: { backgroundColor: '#1B4D3E', borderColor: '#1B4D3E' },
  chipText: { fontSize: 14, fontWeight: '700', color: '#091712' },
  chipTextActive: { color: '#FFFFFF' },
  fieldCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#CFE2D8',
    backgroundColor: '#F2FBF7',
    gap: 4,
  },
  fieldCardActive: {
    backgroundColor: '#1B4D3E',
    borderColor: '#1B4D3E',
  },
  fieldCardTitle: { fontSize: 16, fontWeight: '800', color: '#091712' },
  fieldCardMeta: { fontSize: 13, fontWeight: '600', color: '#284238' },
  twoCol: { flexDirection: 'row', gap: 10 },
  tabBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#1B4D3E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: { backgroundColor: '#1B4D3E' },
  tabText: { fontWeight: '800', color: '#1B4D3E' },
  tabTextActive: { color: '#FFFFFF' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rateText: { fontSize: 16, fontWeight: '800', color: '#1B4D3E' },
  statusBadge: {
    backgroundColor: '#E2F5EC',
    color: '#143B2F',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    fontWeight: '800',
    fontSize: 12,
  },
  linkText: { color: '#1B4D3E', fontWeight: '800', fontSize: 14, paddingVertical: 4 },
  micBtn: {
    minHeight: 72,
    borderRadius: 18,
    backgroundColor: '#1B4D3E',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  micBtnRecording: {
    backgroundColor: '#B91C1C',
    borderWidth: 2,
    borderColor: '#F59E0B',
  },
  micBtnText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', textAlign: 'center' },
  voiceErrorBox: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1.5,
    borderColor: '#DC2626',
    borderRadius: 12,
    padding: 12,
  },
  voiceErrorText: { color: '#991B1B', fontSize: 13, fontWeight: '700' },
  voiceReplyBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#4BB08E',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
});
