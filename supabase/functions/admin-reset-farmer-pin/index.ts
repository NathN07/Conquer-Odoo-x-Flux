import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller } } = await callerClient.auth.getUser();
    if (!caller) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: staff } = await admin
      .from('staff_profiles')
      .select('role, approval_status, is_active')
      .eq('user_id', caller.id)
      .maybeSingle();

    if (!staff || staff.approval_status !== 'approved' || !staff.is_active || !['owner', 'manager'].includes(staff.role)) {
      return new Response(JSON.stringify({ error: 'Only owner or manager can set farmer PINs.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { phone, new_pin } = await req.json();
    const cleanPhone = String(phone ?? '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    const cleanPin = String(new_pin ?? '').trim();

    if (!/^[6-9]\d{9}$/.test(cleanPhone) || !/^\d{6}$/.test(cleanPin)) {
      return new Response(JSON.stringify({ error: 'Valid 10-digit phone and 6-digit PIN required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: farmer } = await admin
      .from('farmers')
      .select('id, user_id')
      .eq('phone', cleanPhone)
      .maybeSingle();

    if (!farmer) {
      return new Response(JSON.stringify({ error: 'Farmer not found for this phone.' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const email = `farmer_${cleanPhone}@farmer.dharti.internal`;
    if (farmer.user_id) {
      const { data: existingAuth, error: getErr } = await admin.auth.admin.getUserById(farmer.user_id);
      if (getErr || !existingAuth.user) throw getErr ?? new Error('Linked auth user not found');
      if (existingAuth.user.email !== email) {
        return new Response(
          JSON.stringify({ error: 'Linked auth email does not match farmer phone.' }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      const { error: updErr } = await admin.auth.admin.updateUserById(farmer.user_id, {
        password: cleanPin,
        email_confirm: true,
      });
      if (updErr) throw updErr;
    } else {
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password: cleanPin,
        email_confirm: true,
        user_metadata: { role: 'farmer', phone: cleanPhone },
      });
      if (createErr || !created.user) throw createErr ?? new Error('Failed to create auth user');
      await admin.from('farmers').update({ user_id: created.user.id }).eq('id', farmer.id);
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
