import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-job-secret" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });
  const secret = Deno.env.get("REMINDER_JOB_SECRET");
  if (!secret || req.headers.get("x-job-secret") !== secret) return new Response("Unauthorized", { status: 401, headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, key, { auth: { persistSession: false } });
  const now = Date.now();
  const { data: schedules, error } = await db.from("schedules").select("id,title,starts_at,attendance_cutoff");
  if (error) return Response.json({ error: error.message }, { status: 500, headers: cors });
  const { data: members, error: memberError } = await db.from("profiles").select("id").eq("status", "approved");
  if (memberError) return Response.json({ error: memberError.message }, { status: 500, headers: cors });
  let sent = 0;
  for (const s of schedules ?? []) {
    const checks = [
      { key: "schedule-24h", at: s.starts_at ? new Date(s.starts_at).getTime() - 24*60*60*1000 : NaN, title: "Pengingat Jadwal Latihan", message: `Kegiatan "${s.title}" dijadwalkan sekitar 24 jam lagi.` },
      { key: "cutoff-1h", at: s.attendance_cutoff ? new Date(s.attendance_cutoff).getTime() - 60*60*1000 : NaN, title: "Pengingat Batas Absensi", message: `Batas absensi kegiatan "${s.title}" tinggal sekitar satu jam lagi.` }
    ];
    for (const item of checks) {
      if (!Number.isFinite(item.at) || now < item.at || now > item.at + 60*60*1000) continue;
      const { error: claimError } = await db.from("notification_dispatch_log").insert({ schedule_id: s.id, reminder_key: item.key });
      if (claimError) { if (claimError.code === "23505") continue; return Response.json({ error: claimError.message }, { status: 500, headers: cors }); }
      if (!members?.length) continue;
      const rows = members.map(m => ({ recipient_id: m.id, title: item.title, message: item.message, notification_type: "reminder", target_url: null, created_by: null }));
      const { error: sendError } = await db.from("notifications").insert(rows);
      if (sendError) return Response.json({ error: sendError.message }, { status: 500, headers: cors });
      sent += rows.length;
    }
  }
  return Response.json({ ok: true, notifications_created: sent }, { headers: cors });
});