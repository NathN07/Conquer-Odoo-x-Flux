import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { action, phone, pin, full_name, village_id } = await req.json();
    const cleanPhone = normalizeIndianPhone(String(phone ?? ''));
    if (!cleanPhone) {
      return new Response(
        JSON.stringify({ error: 'Enter a valid 10-digit Indian mobile number.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const cleanPin = String(pin ?? '').trim();
    if (!/^\d{6}$/.test(cleanPin)) {
      return new Response(
        JSON.stringify({ error: 'PIN must be exactly 6 digits.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const email = `farmer_${cleanPhone}@farmer.dharti.internal`;

    if (action === 'register') {
      if (!full_name || String(full_name).trim().length < 2) {
        return new Response(
          JSON.stringify({ error: 'Full name is required.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (!village_id) {
        return new Response(
          JSON.stringify({ error: 'Village is required.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { data: existingFarmer } = await admin
        .from('farmers')
        .select('id')
        .eq('phone', cleanPhone)
        .maybeSingle();

      if (existingFarmer) {
        return new Response(
          JSON.stringify({
            error: 'This mobile number is already registered. Ask the owner/manager to set your PIN.',
          }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password: cleanPin,
        email_confirm: true,
        user_metadata: { role: 'farmer', phone: cleanPhone },
      });

      if (createErr || !created.user) {
        return new Response(
          JSON.stringify({ error: createErr?.message ?? 'Could not create farmer account.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { error: insertErr } = await admin.from('farmers').insert({
        user_id: created.user.id,
        full_name: String(full_name).trim(),
        phone: cleanPhone,
        village_id: village_id || null,
        is_demo: false,
      });

      if (insertErr) {
        await admin.auth.admin.deleteUser(created.user.id);
        return new Response(
          JSON.stringify({ error: insertErr.message }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      return new Response(
        JSON.stringify({ ok: true, email }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({ error: 'Unsupported action.' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
