-- Agenda o envio dos lembretes a cada 5 minutos (rodar depois de publicar a função send-reminders).
create extension if not exists pg_cron;
create extension if not exists pg_net schema extensions;

select cron.schedule(
  'checklist-lembretes',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://szxzczdmqnhgsbstlqwj.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
