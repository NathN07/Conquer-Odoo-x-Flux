import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { z } from 'https://esm.sh/zod@3.24.2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/aac',
  'audio/ogg',
  'audio/flac',
  'audio/m4a',
  'audio/mp4',
  'audio/webm',
]);

const ALLOWED_SLOTS = [
  '06:00 - 09:00',
  '09:00 - 12:00',
  '12:00 - 15:00',
  '15:00 - 18:00',
] as const;

const GEMINI_AUDIO_MODEL = 'gemini-3.5-flash-lite';
const MAX_AUDIO_DURATION_SECONDS = 30;
const MAX_AUDIO_BASE64_LENGTH = 3_500_000; // ~2.6 MB binary ceiling for a 30s voice clip
const RATE_LIMIT_PER_MINUTE = 5;
const RATE_LIMIT_PER_HOUR = 20;

const requestBodySchema = z.object({
  audio_base64: z.string().min(100).max(MAX_AUDIO_BASE64_LENGTH),
  mime_type: z.string().trim().toLowerCase(),
  duration_seconds: z.number().positive().max(MAX_AUDIO_DURATION_SECONDS).optional(),
  language: z.enum(['hi', 'en']).optional(),
});

const geminiOutputSchema = z.object({
  transcript: z.string().default(''),
  service_type: z
    .enum(['tractor_rotavator', 'seed_drill', 'combine_harvester', 'straw_reaper'])
    .nullable(),
  requested_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  preferred_time_slot: z.enum(ALLOWED_SLOTS).nullable(),
  field_id: z.string().uuid().nullable(),
  reply: z.string().min(1).max(400),
});

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function getIstDateInfo() {
  const now = new Date();
  const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
  const [y, m, d] = todayIst.split('-').map(Number);
  const tomorrowIst = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  const dayAfterIst = new Date(Date.UTC(y, m - 1, d + 2)).toISOString().slice(0, 10);
  const timeIst = now.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return { todayIst, tomorrowIst, dayAfterIst, timeIst };
}

function extractInteractionText(payload: Record<string, unknown>): string | null {
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text;
  }

  const steps = Array.isArray(payload.steps) ? payload.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i] as Record<string, unknown>;
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const item of step.content as Array<Record<string, unknown>>) {
        if (item?.type === 'text' && typeof item.text === 'string' && item.text.trim()) {
          return item.text;
        }
      }
    }
  }

  const outputs = Array.isArray(payload.outputs) ? payload.outputs : [];
  for (let i = outputs.length - 1; i >= 0; i--) {
    const out = outputs[i] as Record<string, unknown>;
    if (typeof out?.text === 'string' && out.text.trim()) {
      return out.text;
    }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Sign in as a farmer first.' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY') ?? '';

    if (!supabaseUrl || !anonKey || !serviceKey || !geminiApiKey) {
      return jsonResponse({ error: 'Voice assistant is not configured on the server.' }, 500);
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user: caller },
    } = await callerClient.auth.getUser();

    if (!caller) {
      return jsonResponse({ error: 'Session expired. Please sign in again.' }, 401);
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: farmer, error: farmerErr } = await admin
      .from('farmers')
      .select('id, full_name, preferred_language')
      .eq('user_id', caller.id)
      .maybeSingle();

    if (farmerErr) throw farmerErr;
    if (!farmer) {
      return jsonResponse({ error: 'Voice assistant is only available for logged-in farmers.' }, 403);
    }

    const rawBody = await req.json();
    const bodyCheck = requestBodySchema.safeParse(rawBody);
    if (!bodyCheck.success) {
      const tooLong =
        typeof rawBody?.duration_seconds === 'number' &&
        rawBody.duration_seconds > MAX_AUDIO_DURATION_SECONDS;
      return jsonResponse(
        {
          error: tooLong
            ? 'Recording cannot be longer than 30 seconds.'
            : 'Invalid or empty audio clip. Please try recording again.',
        },
        400,
      );
    }

    const { audio_base64, mime_type, language } = bodyCheck.data;
    const normalizedMime = mime_type === 'audio/x-m4a' ? 'audio/m4a' : mime_type;
    if (!ALLOWED_AUDIO_MIME_TYPES.has(normalizedMime)) {
      return jsonResponse({ error: `Unsupported audio format: ${mime_type}` }, 400);
    }

    // Per-farmer rate limiting
    const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
    const oneHourAgo = new Date(Date.now() - 3_600_000).toISOString();

    const [{ count: minuteCount }, { count: hourCount }] = await Promise.all([
      admin
        .from('voice_assistant_requests')
        .select('id', { count: 'exact', head: true })
        .eq('farmer_id', farmer.id)
        .gte('created_at', oneMinuteAgo),
      admin
        .from('voice_assistant_requests')
        .select('id', { count: 'exact', head: true })
        .eq('farmer_id', farmer.id)
        .gte('created_at', oneHourAgo),
    ]);

    if ((minuteCount ?? 0) >= RATE_LIMIT_PER_MINUTE || (hourCount ?? 0) >= RATE_LIMIT_PER_HOUR) {
      return jsonResponse(
        {
          error:
            language === 'en'
              ? 'Too many voice requests. Please wait a minute or use the form below.'
              : 'बहुत अधिक वॉइस अनुरोध भेजे गए हैं। कृपया एक मिनट रुकें या नीचे फॉर्म से बुकिंग करें।',
        },
        429,
      );
    }

    const { data: farmerFields } = await admin
      .from('fields')
      .select('id, name_label, area_acres, original_area_value, original_area_unit, crop')
      .eq('farmer_id', farmer.id)
      .order('name_label');

    const fieldsList = farmerFields ?? [];
    const allowedFieldIds = new Set(fieldsList.map((f) => f.id));
    const preferredLang = language ?? (farmer.preferred_language === 'en' ? 'en' : 'hi');
    const { todayIst, tomorrowIst, dayAfterIst, timeIst } = getIstDateInfo();

    const fieldsContext =
      fieldsList.length > 0
        ? fieldsList
            .map(
              (f) =>
                `- id="${f.id}", name="${f.name_label}", size="${f.original_area_value} ${f.original_area_unit}" (${f.area_acres} acres), crop="${f.crop}"`,
            )
            .join('\n')
        : '(no saved fields)';

    const promptText = [
      'You are the Dharti Agri Rentals voice booking helper for an Indian farmer.',
      `Current IST date: ${todayIst}, current IST time: ${timeIst}. Tomorrow IST: ${tomorrowIst}. Day after tomorrow IST: ${dayAfterIst}.`,
      `Preferred reply language: ${preferredLang === 'en' ? 'English' : 'Simple everyday Hindi (Devanagari)'}.`,
      '',
      "Farmer's saved fields (ONLY match field_id from this exact list):",
      fieldsContext,
      '',
      'Strict extraction rules:',
      '1. Set "transcript" to what the farmer said.',
      '2. Match "service_type" ONLY to one of: tractor_rotavator, seed_drill, combine_harvester, straw_reaper. If unclear or not mentioned, set null.',
      '3. Set "requested_date" in YYYY-MM-DD (Asia/Kolkata). Understand relative words like aaj/today, kal/tomorrow, parso/day after. If no date or day is mentioned, set null. NEVER guess.',
      '4. Match "preferred_time_slot" ONLY to one of: "06:00 - 09:00", "09:00 - 12:00", "12:00 - 15:00", "15:00 - 18:00". Map subah/morning -> 06:00 - 09:00 or 09:00 - 12:00 if clear (e.g. 7 baje -> 06:00 - 09:00, 10 baje -> 09:00 - 12:00, dopahar -> 12:00 - 15:00, shaam -> 15:00 - 18:00). If no time or period is mentioned, set null. NEVER guess.',
      '5. Match "field_id" ONLY to one of the saved field IDs above if the speaker names or clearly refers to that field (including Hindi/Hinglish inflections like "nala wale khet" -> "Nala Wala Khet"). Otherwise set null. NEVER invent a UUID.',
      '6. Set "reply" to a short, helpful 1-2 sentence spoken confirmation in the farmer\'s language (or matching the language spoken in the audio), reminding them to review the filled form and tap Submit/Confirm. Keep under 280 characters.',
      '7. If the audio is silent, unclear, or unrelated to booking a farm machine, set service_type, requested_date, preferred_time_slot, and field_id to null and politely ask them to repeat.',
    ].join('\n');

    const geminiController = new AbortController();
    const geminiTimeout = setTimeout(() => geminiController.abort(), 25_000);
    let geminiRes: Response;
    try {
      geminiRes = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        signal: geminiController.signal,
        headers: {
          'x-goog-api-key': geminiApiKey,
          'Content-Type': 'application/json',
          'Api-Revision': '2026-05-20',
        },
        body: JSON.stringify({
          model: GEMINI_AUDIO_MODEL,
          generation_config: {
            thinking_level: 'minimal',
          },
          input: [
            { type: 'text', text: promptText },
            {
              type: 'audio',
              data: audio_base64,
              mime_type: normalizedMime,
            },
          ],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                transcript: { type: 'string' },
                service_type: {
                  type: ['string', 'null'],
                  enum: ['tractor_rotavator', 'seed_drill', 'combine_harvester', 'straw_reaper', null],
                },
                requested_date: { type: ['string', 'null'] },
                preferred_time_slot: {
                  type: ['string', 'null'],
                  enum: ['06:00 - 09:00', '09:00 - 12:00', '12:00 - 15:00', '15:00 - 18:00', null],
                },
                field_id: { type: ['string', 'null'] },
                reply: { type: 'string' },
              },
              required: [
                'transcript',
                'service_type',
                'requested_date',
                'preferred_time_slot',
                'field_id',
                'reply',
              ],
              additionalProperties: false,
            },
          },
        }),
      });
    } catch (fetchErr) {
      clearTimeout(geminiTimeout);
      const isAbort = fetchErr instanceof Error && fetchErr.name === 'AbortError';
      return jsonResponse(
        {
          error: isAbort
            ? 'Voice service timed out. Please try a shorter clip or use the form below.'
            : 'Could not reach voice service. Please use the booking form below.',
        },
        504,
      );
    }
    clearTimeout(geminiTimeout);

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return jsonResponse(
        {
          error: 'Could not process voice note right now. Please try again or use the form below.',
          upstream_status: geminiRes.status,
          upstream_detail: errText.slice(0, 300),
        },
        502,
      );
    }

    const geminiJson = (await geminiRes.json()) as Record<string, unknown>;
    const rawText = extractInteractionText(geminiJson);
    if (!rawText) {
      return jsonResponse(
        { error: 'Voice service returned an empty response. Please try again.' },
        502,
      );
    }

    let parsedRaw: Record<string, unknown>;
    try {
      parsedRaw = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return jsonResponse(
        { error: 'Voice service returned invalid JSON. Please try again.' },
        502,
      );
    }

    // Never allow field_id outside this farmer's own fields, and drop invalid optional values to null
    const sanitized = {
      transcript: typeof parsedRaw.transcript === 'string' ? parsedRaw.transcript.trim() : '',
      service_type:
        typeof parsedRaw.service_type === 'string' &&
        ['tractor_rotavator', 'seed_drill', 'combine_harvester', 'straw_reaper'].includes(
          parsedRaw.service_type,
        )
          ? parsedRaw.service_type
          : null,
      requested_date:
        typeof parsedRaw.requested_date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(parsedRaw.requested_date)
          ? parsedRaw.requested_date
          : null,
      preferred_time_slot:
        typeof parsedRaw.preferred_time_slot === 'string' &&
        (ALLOWED_SLOTS as readonly string[]).includes(parsedRaw.preferred_time_slot)
          ? parsedRaw.preferred_time_slot
          : null,
      field_id:
        typeof parsedRaw.field_id === 'string' && allowedFieldIds.has(parsedRaw.field_id)
          ? parsedRaw.field_id
          : null,
      reply:
        typeof parsedRaw.reply === 'string' && parsedRaw.reply.trim()
          ? parsedRaw.reply.trim().slice(0, 400)
          : preferredLang === 'en'
            ? 'Please check the booking form and tap Submit to confirm.'
            : 'कृपया नीचे फॉर्म जांचें और बुकिंग भेजने के लिए बटन दबाएं।',
    };

    const validated = geminiOutputSchema.safeParse(sanitized);
    if (!validated.success) {
      return jsonResponse(
        { error: 'Could not validate voice response. Please use the booking form below.' },
        502,
      );
    }

    await admin.from('voice_assistant_requests').insert({ farmer_id: farmer.id });

    return jsonResponse(validated.data, 200);
  } catch (err) {
    return jsonResponse(
      { error: (err as Error).message || 'Unexpected voice assistant error.' },
      500,
    );
  }
});
