-- Correção do alerta "rls_disabled_in_public" (Supabase, 12/12/2026)
-- Rodar no Supabase → SQL Editor → Run. Pode rodar mais de uma vez sem problema.

-- 1) Remove qualquer política antiga ("Allow all access" etc.) dessas 4 tabelas
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public'
             and tablename in ('client_portals','portal_ideas','client_dashboards','client_forms')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- 2) Liga a proteção (RLS)
alter table public.client_portals    enable row level security;
alter table public.portal_ideas      enable row level security;
alter table public.client_dashboards enable row level security;
alter table public.client_forms      enable row level security;

-- 3) client_portals e portal_ideas: SEM política = só o servidor do Hub (service role) acessa.

-- 4) client_dashboards: só a dona (login do Hub) acessa
create policy "dona gerencia dashboards" on public.client_dashboards
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 5) client_forms: só a dona do cliente acessa
create policy "dona gerencia formularios" on public.client_forms
  for all to authenticated
  using (exists (select 1 from public.clients c where c.id = client_forms.client_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.clients c where c.id = client_forms.client_id and c.user_id = auth.uid()));
