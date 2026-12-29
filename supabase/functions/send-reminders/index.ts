// Envia os lembretes do checklist para os aparelhos das crianças.
// Chamada a cada 5 minutos pelo pg_cron (ver migração de agendamento).
// Publicar com verify_jwt = false: quem chama é o agendador, que manda o segredo no cabeçalho x-cron-secret.
// As chaves VAPID são criadas na primeira execução e guardadas em app_secrets / app_public.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import webpush from "npm:web-push@3.6.7";

const BLOCK_NAMES: Record<string, string> = {
  b1: "Saída para a escola", b2: "Volta da escola", b3: "Saída para a atividade",
  b4: "Volta da rua", b5: "Antes da janta", b6: "Janta", b7: "Preparar para dormir", b8: "Tarefas semanais",
};
const DEF_DAYS: Record<string, number[]> = {
  b1: [1, 2, 3, 4, 5], b2: [1, 2, 3, 4, 5], b3: [1, 2, 3, 4, 5],
  b4: [0, 1, 2, 3, 4, 5, 6], b5: [0, 1, 2, 3, 4, 5, 6], b6: [0, 1, 2, 3, 4, 5, 6], b7: [0, 1, 2, 3, 4, 5, 6], b8: [0, 1, 2, 3, 4, 5, 6],
};
const WINDOW_MIN = 10; // manda se a hora do lembrete caiu nos últimos 10 minutos e ainda não foi enviado hoje

function localParts(tz: string) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short" });
  const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]));
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { day: `${p.year}-${p.month}-${p.day}`, mins: (Number(p.hour) % 24) * 60 + Number(p.minute), wd };
}

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: secrets } = await sb.from("app_secrets").select("name,value");
  const sec = Object.fromEntries((secrets ?? []).map((r) => [r.name, r.value]));
  const given = req.headers.get("x-cron-secret") ?? "";
  if (!sec.cron_secret || given !== sec.cron_secret) return new Response("forbidden", { status: 403 });
  if (!sec.vapid_private || !sec.vapid_public) {
    const k = webpush.generateVAPIDKeys();
    await sb.from("app_secrets").upsert([{ name: "vapid_private", value: k.privateKey }, { name: "vapid_public", value: k.publicKey }]);
    await sb.from("app_public").upsert({ name: "vapid_public", value: k.publicKey });
    sec.vapid_private = k.privateKey; sec.vapid_public = k.publicKey;
  }
  webpush.setVapidDetails("mailto:avisos@example.com", sec.vapid_public, sec.vapid_private);

  const { data: fams } = await sb.from("families").select("id,tz");
  let sent = 0;
  for (const fam of fams ?? []) {
    const now = localParts(fam.tz);
    const { data: kids } = await sb.from("kids").select("id,name,block_days,block_names").eq("family_id", fam.id);
    for (const kid of kids ?? []) {
      const { data: rems } = await sb.from("reminders").select("id,block,at_time,enabled,day_times,lead_min").eq("kid_id", kid.id).eq("enabled", true);
      for (const r of rems ?? []) {
        const dayAt = (r.day_times ?? {})[String(now.wd)];
        const [h, m] = String(dayAt || r.at_time).split(":").map(Number);
        const at = h * 60 + m - (r.lead_min ?? 0); // aviso alguns minutos antes, se pedido
        if (!(at <= now.mins && now.mins - at < WINDOW_MIN)) continue;
        const days: number[] = Array.isArray(kid.block_days?.[r.block]) ? kid.block_days[r.block] : DEF_DAYS[r.block];
        // atividades do bloco que valem hoje
        const { data: acts } = await sb.from("activities").select("id,days,created_on,removed_on").eq("kid_id", kid.id).eq("block", r.block);
        const today = (acts ?? []).filter((a) =>
          (!a.created_on || a.created_on <= now.day) && (!a.removed_on || now.day < a.removed_on) &&
          (Array.isArray(a.days) ? a.days : days).includes(now.wd));
        if (!today.length) continue;
        const { data: marks } = await sb.from("marks").select("activity_id").eq("kid_id", kid.id).eq("day", now.day).in("activity_id", today.map((a) => a.id));
        const pending = today.length - (marks?.length ?? 0);
        if (pending <= 0) continue;
        // marca como enviado antes de mandar, para não repetir
        const { error: logErr } = await sb.from("reminder_log").insert({ reminder_id: r.id, day: now.day });
        if (logErr) continue; // já enviado hoje
        const { data: subs } = await sb.from("push_subscriptions").select("endpoint,p256dh,auth").eq("kid_id", kid.id);
        const block = kid.block_names?.[r.block] || BLOCK_NAMES[r.block];
        const payload = JSON.stringify({
          title: `${kid.name}, hora de: ${block}`,
          body: `Faltam ${pending} tarefa${pending > 1 ? "s" : ""}. Toque para marcar.`,
          tag: `${r.block}-${now.day}`,
        });
        for (const s of subs ?? []) {
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: "high" });
            sent++;
          } catch (e) {
            const code = (e as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410) await sb.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
          }
        }
      }
    }
  }
  return new Response(JSON.stringify({ sent }), { headers: { "content-type": "application/json" } });
});
