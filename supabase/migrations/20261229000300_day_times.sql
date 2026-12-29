-- Horário do aviso por dia da semana (ex.: futebol na terça às 15h, tutora na quinta às 16h).
-- day_times: {"2":"15:00","4":"16:00"} (0 = domingo). Dia sem valor usa at_time.
alter table public.reminders add column if not exists day_times jsonb not null default '{}'::jsonb;
