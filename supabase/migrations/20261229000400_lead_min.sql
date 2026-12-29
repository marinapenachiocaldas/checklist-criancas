-- Aviso alguns minutos antes do horário (ex.: 20 minutos antes da saída para a atividade).
alter table public.reminders add column if not exists lead_min int not null default 0 check (lead_min between 0 and 120);
