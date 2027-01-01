-- Разработчик заводит сады и выдаёт людям вход. В самих садах его нет: ни в списках, ни в журнале; документов садов он не читает.
create table public.owners (
  uid uuid primary key references auth.users on delete cascade,
  login text not null,
  created_at timestamptz not null default now()
);
alter table public.owners enable row level security;
create policy "только себя" on public.owners for select to authenticated using (uid = (select auth.uid()));
revoke all on public.owners from anon, authenticated;
grant select on public.owners to authenticated;
grant all on public.owners to service_role;

create function private.is_owner() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.owners where uid = (select auth.uid())) $$;

-- Сады, люди и приглашения видны разработчику; правила для документов и страниц накладных не меняются
alter policy "свой сад" on public.gardens using (private.role_in(id::text) is not null or (select private.is_owner()));
alter policy "коллеги" on public.members using (private.role_in(garden::text) is not null or (select private.is_owner()));
alter policy "администратор видит приглашения" on public.invites using (private.role_in(garden::text) = 'admin' or (select private.is_owner()));
alter policy "администратор приглашает" on public.invites with check ((private.role_in(garden::text) = 'admin' or (select private.is_owner())) and used_at is null);
alter policy "администратор отзывает" on public.invites using (private.role_in(garden::text) = 'admin' or (select private.is_owner()));
create policy "разработчик заводит сад" on public.gardens for insert to authenticated with check ((select private.is_owner()));
grant insert (name) on public.gardens to authenticated;
alter table public.gardens add check (length(btrim(name)) between 1 and 120);

-- Новый сад сразу получает справочник продуктов и техкарты-заготовки, без чужих накладных, меню и имён
create table private.template (
  id text primary key check (id in ('products', 'dishes')),
  data jsonb not null
);
create function private.fill_garden() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if; -- сад, заведённый прямо в базе, приходит со своими документами
  if (select count(*) from private.template) < 2 then raise exception 'Нет заготовки справочников'; end if;
  insert into public.docs (garden, col, id, data) select new.id, 'ref', id, data from private.template;
  insert into public.docs (garden, col, id, data) values (new.id, 'ref', 'settings', jsonb_build_object('name', new.name));
  return new;
end $$;
create trigger fill after insert on public.gardens for each row execute function private.fill_garden();

-- Сад и первое приглашение появляются вместе или не появляются совсем
create function public.new_garden(title text, person text, h text) returns uuid language plpgsql security invoker set search_path = '' as $$
declare g uuid;
begin
  insert into public.gardens (name) values (btrim(title)) returning id into g;
  insert into public.invites (garden, name, role, hash) values (g, btrim(person), 'admin', h);
  return g;
end $$;
revoke all on function private.is_owner, private.fill_garden, public.new_garden from public, anon, authenticated;
grant execute on function private.is_owner, public.new_garden to authenticated;
