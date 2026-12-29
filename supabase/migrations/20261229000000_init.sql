-- Checklist das crianças: banco de dados
-- Uma família tem responsáveis (conta com e-mail) e crianças. Cada aparelho de criança
-- entra com login anônimo + código da família e fica ligado a uma criança.

create extension if not exists pgcrypto;

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Família',
  join_code text not null unique,
  allowance numeric not null default 50,
  tz text not null default 'America/New_York',
  created_at timestamptz not null default now()
);

create table public.kids (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  slug text not null,
  name text not null,
  color text not null default '#2563d6',
  fem boolean not null default false,
  rules text[] not null default '{}',
  block_names jsonb not null default '{}'::jsonb,   -- {"b3":"Saída para o futebol"}
  block_days jsonb not null default '{}'::jsonb,    -- {"b1":[1,2,3,4,5]}
  position int not null default 0,
  unique (family_id, slug)
);

create table public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  family_id uuid not null references public.families(id) on delete cascade,
  role text not null check (role in ('parent','kid')),
  kid_id uuid references public.kids(id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((role = 'kid') = (kid_id is not null))
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  kid_id uuid not null references public.kids(id) on delete cascade,
  block text not null check (block in ('b1','b2','b3','b4','b5','b6','b7','b8')),
  name text not null check (length(name) between 1 and 80),
  expected text not null default '' check (length(expected) <= 160),
  days int[] check (days <@ array[0,1,2,3,4,5,6]),
  position double precision not null default 0,
  created_on date,
  removed_on date
);
create index on public.activities(kid_id);

create table public.marks (
  kid_id uuid not null references public.kids(id) on delete cascade,
  day date not null,
  activity_id uuid not null references public.activities(id) on delete cascade,
  status text not null check (status in ('f','n','na')),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (kid_id, day, activity_id)
);
create index on public.marks(kid_id, day);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  kid_id uuid not null references public.kids(id) on delete cascade,
  block text not null check (block in ('b1','b2','b3','b4','b5','b6','b7','b8')),
  at_time time not null,
  enabled boolean not null default true,
  unique (kid_id, block)
);

create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kid_id uuid references public.kids(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table public.reminder_log (
  reminder_id uuid not null references public.reminders(id) on delete cascade,
  day date not null,
  sent_at timestamptz not null default now(),
  primary key (reminder_id, day)
);

-- ---------- funções de apoio ----------
create or replace function public.my_family() returns uuid
language sql stable security definer set search_path = public as
$$ select family_id from members where user_id = auth.uid() $$;

create or replace function public.is_parent() returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from members where user_id = auth.uid() and role = 'parent') $$;

create or replace function public.my_kid() returns uuid
language sql stable security definer set search_path = public as
$$ select kid_id from members where user_id = auth.uid() and role = 'kid' $$;

create or replace function public.kid_in_my_family(k uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from kids where id = k and family_id = public.my_family()) $$;

-- ---------- segurança por linha ----------
alter table public.families enable row level security;
alter table public.kids enable row level security;
alter table public.members enable row level security;
alter table public.activities enable row level security;
alter table public.marks enable row level security;
alter table public.reminders enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.reminder_log enable row level security;

-- famílias: membros leem; só responsáveis mudam. O código só é útil para responsáveis,
-- mas a coluna é lida pela família toda (aparelhos de criança não mostram).
create policy fam_read on public.families for select to authenticated using (id = public.my_family());
create policy fam_update on public.families for update to authenticated using (id = public.my_family() and public.is_parent()) with check (id = public.my_family());

create policy kids_read on public.kids for select to authenticated using (family_id = public.my_family());
create policy kids_write on public.kids for all to authenticated using (family_id = public.my_family() and public.is_parent()) with check (family_id = public.my_family() and public.is_parent());

create policy mem_read on public.members for select to authenticated using (family_id = public.my_family());
create policy mem_delete on public.members for delete to authenticated using (family_id = public.my_family() and (public.is_parent() or user_id = auth.uid()));

create policy act_read on public.activities for select to authenticated using (public.kid_in_my_family(kid_id));
create policy act_write on public.activities for all to authenticated using (public.kid_in_my_family(kid_id) and public.is_parent()) with check (public.kid_in_my_family(kid_id) and public.is_parent());

create policy marks_read on public.marks for select to authenticated using (public.kid_in_my_family(kid_id));
create policy marks_write on public.marks for all to authenticated
  using (public.kid_in_my_family(kid_id) and (public.is_parent() or kid_id = public.my_kid()))
  with check (public.kid_in_my_family(kid_id) and (public.is_parent() or kid_id = public.my_kid()));

create policy rem_read on public.reminders for select to authenticated using (public.kid_in_my_family(kid_id));
create policy rem_write on public.reminders for all to authenticated using (public.kid_in_my_family(kid_id) and public.is_parent()) with check (public.kid_in_my_family(kid_id) and public.is_parent());

create policy push_own on public.push_subscriptions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and (kid_id is null or kid_id = public.my_kid() or (public.is_parent() and public.kid_in_my_family(kid_id))));
-- reminder_log: só o servidor (service role) usa; sem políticas = ninguém do app lê.

-- ---------- criar família (primeiro responsável) ----------
-- p_kids: [{"slug":"ana","name":"Ana","color":"#e0485a","fem":true,"rules":[...],"block_names":{},"activities":[{"block":"b1","name":"...","expected":"...","days":null}]}]
create or replace function public.create_family(p_name text, p_kids jsonb, p_tz text default 'America/New_York')
returns uuid language plpgsql security definer set search_path = public, extensions as
$$
declare
  fid uuid; k jsonb; kid uuid; a jsonb; i int; pos int := 0;
  code text := upper(substr(replace(encode(gen_random_bytes(8),'base64'),'/',''),1,8));
begin
  if auth.uid() is null then raise exception 'precisa entrar'; end if;
  if (select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)) then raise exception 'responsável precisa entrar com e-mail'; end if;
  if exists(select 1 from members where user_id = auth.uid()) then raise exception 'já faz parte de uma família'; end if;
  code := translate(code, '+=O0I1L', 'XYZ2345');
  insert into families(name, join_code, tz) values (coalesce(nullif(p_name,''),'Família'), code, coalesce(p_tz,'America/New_York')) returning id into fid;
  insert into members(user_id, family_id, role) values (auth.uid(), fid, 'parent');
  for k in select * from jsonb_array_elements(p_kids) loop
    insert into kids(family_id, slug, name, color, fem, rules, block_names, position)
    values (fid, k->>'slug', k->>'name', coalesce(k->>'color','#2563d6'), coalesce((k->>'fem')::boolean,false),
            coalesce(array(select jsonb_array_elements_text(k->'rules')),'{}'), coalesce(k->'block_names','{}'::jsonb), pos)
    returning id into kid;
    pos := pos + 1; i := 0;
    for a in select * from jsonb_array_elements(k->'activities') loop
      insert into activities(kid_id, block, name, expected, days, position)
      values (kid, a->>'block', a->>'name', coalesce(a->>'expected',''),
              case when jsonb_typeof(a->'days') = 'array' then array(select jsonb_array_elements_text(a->'days')::int) end, i);
      i := i + 1;
    end loop;
    insert into reminders(kid_id, block, at_time) values
      (kid,'b1','07:20'),(kid,'b2','15:30'),(kid,'b3','16:40'),(kid,'b4','17:30'),
      (kid,'b5','18:00'),(kid,'b6','19:00'),(kid,'b7','20:10');
  end loop;
  return fid;
end $$;

-- ---------- aparelho de criança entra na família ----------
create or replace function public.join_family(p_code text, p_kid_slug text)
returns uuid language plpgsql security definer set search_path = public, extensions as
$$
declare fid uuid; kid uuid;
begin
  if auth.uid() is null then raise exception 'precisa entrar'; end if;
  select id into fid from families where join_code = upper(trim(p_code));
  if fid is null then raise exception 'código não encontrado'; end if;
  select id into kid from kids where family_id = fid and slug = p_kid_slug;
  if kid is null then raise exception 'criança não encontrada'; end if;
  if exists(select 1 from members where user_id = auth.uid() and role = 'parent') then raise exception 'esta conta é de responsável'; end if;
  insert into members(user_id, family_id, role, kid_id) values (auth.uid(), fid, 'kid', kid)
  on conflict (user_id) do update set family_id = excluded.family_id, role = 'kid', kid_id = excluded.kid_id;
  return kid;
end $$;

-- nomes das crianças de uma família, para a tela de entrada do aparelho (só com o código certo)
create or replace function public.family_kids_by_code(p_code text)
returns table(slug text, name text, color text) language sql stable security definer set search_path = public as
$$ select k.slug, k.name, k.color from kids k join families f on f.id = k.family_id
   where f.join_code = upper(trim(p_code)) order by k.position $$;

-- segundo responsável (por exemplo, o outro pai ou mãe) entra com o código
create or replace function public.join_as_parent(p_code text)
returns uuid language plpgsql security definer set search_path = public, extensions as
$$
declare fid uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'responsável precisa entrar com e-mail'; end if;
  if exists(select 1 from members where user_id = auth.uid()) then raise exception 'já faz parte de uma família'; end if;
  select id into fid from families where join_code = upper(trim(p_code));
  if fid is null then raise exception 'código não encontrado'; end if;
  insert into members(user_id, family_id, role) values (auth.uid(), fid, 'parent');
  return fid;
end $$;

create or replace function public.new_join_code()
returns text language plpgsql security definer set search_path = public, extensions as
$$
declare code text := translate(upper(substr(replace(encode(gen_random_bytes(8),'base64'),'/',''),1,8)), '+=O0I1L', 'XYZ2345');
begin
  if not public.is_parent() then raise exception 'só responsável'; end if;
  update families set join_code = code where id = public.my_family();
  return code;
end $$;

revoke all on function public.create_family(text, jsonb, text) from public, anon;
revoke all on function public.join_family(text, text) from public, anon;
revoke all on function public.join_as_parent(text) from public, anon;
revoke all on function public.family_kids_by_code(text) from public, anon;
revoke all on function public.new_join_code() from public, anon;
grant execute on function public.create_family(text, jsonb, text), public.join_family(text, text), public.join_as_parent(text), public.family_kids_by_code(text), public.new_join_code() to authenticated;

-- tempo real (atualiza as telas sozinhas quando outro aparelho marca)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.marks, public.activities, public.kids, public.reminders;
  end if;
end $$;

-- ---------- chaves dos avisos ----------
-- app_secrets: só o servidor lê (sem políticas). A função de avisos cria as chaves VAPID
-- na primeira vez que roda. app_public: valores públicos que o app precisa (chave pública VAPID).
create table public.app_secrets (name text primary key, value text not null);
alter table public.app_secrets enable row level security;
create table public.app_public (name text primary key, value text not null);
alter table public.app_public enable row level security;
create policy app_public_read on public.app_public for select to authenticated using (true);
insert into public.app_secrets(name, value) values ('cron_secret', encode(extensions.gen_random_bytes(24), 'hex'));

-- permissões de tabela (a segurança fina vem das regras acima)
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.families, public.kids, public.members, public.activities, public.marks, public.reminders, public.push_subscriptions to authenticated;
grant select on public.app_public to authenticated;
grant all on all tables in schema public to service_role;
revoke all on public.app_secrets, public.reminder_log from anon, authenticated;
