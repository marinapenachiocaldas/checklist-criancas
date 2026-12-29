-- Fecha as funções de apoio para quem não entrou; move o pg_net para o esquema extensions.
revoke all on function public.my_family(), public.is_parent(), public.my_kid(), public.kid_in_my_family(uuid) from public, anon;
grant execute on function public.my_family(), public.is_parent(), public.my_kid(), public.kid_in_my_family(uuid) to authenticated, service_role;
