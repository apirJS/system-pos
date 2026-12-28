// @ts-nocheck
// =============================================================================
// FSRMS Security Hardening — Task 7
// Supabase Edge Function: authenticate
//
// Purpose: Perform database-driven credential verification and terminal account
// Supabase Auth login SERVER-SIDE, so the terminal password (MED-3) is NEVER
// sent to or stored in the client-side JavaScript bundle.
//
// Flow:
// 1. Client computes PBKDF2 hash locally using salt from get_user_salt() RPC
// 2. Client POST to this function with { identifier, computedHash }
// 3. Edge Function verifies hash match against database using service role key
// 4. On success: performs terminal Supabase Auth login using TERMINAL_PASSWORD env var
// 5. Returns { user, access_token, expires_at } — terminal password never reaches browser
//
// Environment variables required (set via: npx supabase secrets set TERMINAL_PASSWORD=...):
//   SUPABASE_URL — auto-provided by Supabase Edge runtime
//   SUPABASE_SERVICE_ROLE_KEY — auto-provided by Supabase Edge runtime
//   TERMINAL_PASSWORD — the shared terminal account password (set as secret)
// =============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TERMINAL_CASHIER_EMAIL = "cashier-terminal@fenina.com";
const TERMINAL_OWNER_EMAIL = "owner-terminal@fenina.com";
// TERMINAL_PASSWORD is set as a Supabase secret — never in source code
const TERMINAL_PASSWORD = Deno.env.get("TERMINAL_PASSWORD");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
  }

  if (!TERMINAL_PASSWORD) {
    console.error("[authenticate] TERMINAL_PASSWORD env var is not set");
    return new Response(
      JSON.stringify({ error: "Server misconfiguration" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid body");
  } catch {
    return Response.json({ error: "Permintaan tidak valid." }, { status: 400, headers: corsHeaders });
  }

  const { action, identifier, computedHash, pin, deviceKey } = body;
  const pinIsValid = typeof pin === "string" && /^[0-9]{6}$/.test(pin);
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  let user;

  if (action === "pin_login") {
    if (!pinIsValid || typeof deviceKey !== "string" || !uuid.test(deviceKey)) {
      return Response.json({ error: "PIN atau perangkat tidak valid." }, { status: 400, headers: corsHeaders });
    }
    const { data, error } = await serviceClient.rpc("verify_terminal_pin", { device: deviceKey, pin });
    if (error) return Response.json({ error: "PIN belum bisa diperiksa." }, { status: 503, headers: corsHeaders });
    if (data?.error === "locked") {
      return Response.json({ error: "PIN terkunci selama 5 menit. Gunakan kata sandi atau coba lagi nanti." },
        { status: 429, headers: corsHeaders });
    }
    user = data?.user;
  } else {
    if (typeof identifier !== "string" || typeof computedHash !== "string" || !identifier || !computedHash) {
      return Response.json({ error: "Kredensial tidak lengkap." }, { status: 400, headers: corsHeaders });
    }
    const { data, error } = await serviceClient.from("users")
      .select("id, email, username, nama_lengkap, role, is_active, created_at")
      .eq(identifier.includes("@") ? "email" : "username", identifier)
      .eq("password_hash", computedHash)
      .eq("is_active", true)
      .in("role", ["Owner/Manager", "Kasir/Front Desk"])
      .maybeSingle();
    if (error) return Response.json({ error: "Kredensial belum bisa diperiksa." }, { status: 503, headers: corsHeaders });
    user = data;
  }

  if (!user) return Response.json({ error: "Kredensial tidak cocok atau akun tidak aktif." }, { status: 401, headers: corsHeaders });

  if (action === "enroll_pin") {
    if (!pinIsValid || (deviceKey != null && (typeof deviceKey !== "string" || !uuid.test(deviceKey)))) {
      return Response.json({ error: "Gunakan PIN dengan 6 angka." }, { status: 400, headers: corsHeaders });
    }
    const { data, error } = await serviceClient.rpc("enroll_terminal_pin", {
      operator: user.id, previous_key: deviceKey ?? null, pin,
    });
    return error
      ? Response.json({ error: "PIN belum tersimpan." }, { status: 503, headers: corsHeaders })
      : Response.json({ device_key: data }, { headers: corsHeaders });
  }

  const terminalEmail = user.role === "Owner/Manager" ? TERMINAL_OWNER_EMAIL : TERMINAL_CASHIER_EMAIL;
  const { data, error } = await serviceClient.auth.signInWithPassword({ email: terminalEmail, password: TERMINAL_PASSWORD });
  if (error || !data?.session) {
    return Response.json({ error: "Gagal membuka sesi Supabase." }, { status: 503, headers: corsHeaders });
  }
  return Response.json({
    user, access_token: data.session.access_token, expires_at: data.session.expires_at,
  }, { headers: corsHeaders });
});
