-- Сады, сотрудники, приглашения, документы. Каждый видит только свой сад.
create schema if not exists private;
grant usage on schema private to authenticated, service_role;

create table public.gardens (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
create table public.members (
  garden uuid not null references public.gardens on delete cascade,
  uid uuid not null references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 80),
  login text not null,
  role text not null default 'edit' check (role in ('admin', 'edit')),
  created_at timestamptz not null default now(),
  primary key (garden, uid)
);
create index on public.members (uid);
create index on public.members (login);
-- Сам код нигде не хранится, только его отпечаток
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  garden uuid not null references public.gardens on delete cascade,
  name text not null check (length(name) between 1 and 80),
  role text not null default 'edit' check (role in ('admin', 'edit')),
  hash text not null unique check (hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days' check (expires_at <= created_at + interval '31 days'),
  used_at timestamptz
);
create index on public.invites (garden);
create table public.docs (
  garden uuid not null references public.gardens on delete cascade,
  col text not null check (col in ('ref', 'days', 'invoices', 'counts', 'months', 'log')),
  id text not null check (length(id) between 1 and 80),
  data jsonb not null check (jsonb_typeof(data) = 'object' and length(data::text) < 1000000),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (garden, col, id)
);
create index on public.docs (garden, updated_at);
create function private.role_in(g text) returns text language sql stable security definer set search_path = '' as
$$ select role from public.members where garden::text = g and uid = (select auth.uid()) $$;

-- Слияние: вложенные объекты дополняются, остальное заменяется
create function private.merge(a jsonb, b jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb;
begin
  if jsonb_typeof(a) is distinct from 'object' or jsonb_typeof(b) is distinct from 'object' then return b; end if;
  for k, v in select * from jsonb_each(b) loop
    a := a || jsonb_build_object(k, case when a ? k then private.merge(a -> k, v) else v end);
  end loop;
  return a;
end $$;

-- Журнал только дополняется. Кто и когда записал, ставит база, а не страница
create function private.stamp() returns trigger language plpgsql security definer set search_path = '' as $$
declare was jsonb := '{}'; k text; me text;
begin
  new.updated_at := clock_timestamp(); new.updated_by := auth.uid();
  if new.col = 'log' and auth.uid() is not null then
    if tg_op = 'UPDATE' then was := coalesce(old.data -> 'items', '{}'); end if;
    for k in select jsonb_object_keys(was) loop
      if new.data -> 'items' -> k is distinct from was -> k then raise exception 'Журнал нельзя переписать' using errcode = '42501'; end if;
    end loop;
    select name into me from public.members where garden = new.garden and uid = auth.uid();
    for k in select jsonb_object_keys(coalesce(new.data -> 'items', '{}')) loop
      if not was ? k then
        new.data := jsonb_set(new.data, array['items', k], (new.data -> 'items' -> k) || jsonb_build_object('who', me, 'at', to_char(clock_timestamp() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
      end if;
    end loop;
  end if;
  return new;
end $$;
create trigger stamp before insert or update on public.docs for each row execute function private.stamp();

-- Запись документа целиком и частичное изменение
create function public.put_doc(g uuid, c text, i text, d jsonb) returns public.docs language sql security invoker set search_path = '' as
$$ insert into public.docs (garden, col, id, data) values (g, c, i, d) on conflict (garden, col, id) do update set data = excluded.data returning * $$;
create function public.patch_doc(g uuid, c text, i text, d jsonb, make boolean default false) returns public.docs language plpgsql security invoker set search_path = '' as $$
declare r public.docs;
begin
  if make then insert into public.docs (garden, col, id, data) values (g, c, i, '{}') on conflict do nothing; end if;
  select * into r from public.docs where garden = g and col = c and id = i for update;
  if not found then raise exception 'Документа нет' using errcode = 'P0002'; end if;
  update public.docs set data = private.merge(r.data, d) where garden = g and col = c and id = i returning * into r;
  return r;
end $$;
alter table public.gardens enable row level security;
alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.docs enable row level security;
create policy "свой сад" on public.gardens for select to authenticated using (private.role_in(id::text) is not null);
create policy "коллеги" on public.members for select to authenticated using (private.role_in(garden::text) is not null);
create policy "администратор убирает доступ" on public.members for delete to authenticated using (private.role_in(garden::text) = 'admin' and uid <> (select auth.uid()));
create policy "администратор видит приглашения" on public.invites for select to authenticated using (private.role_in(garden::text) = 'admin');
create policy "администратор приглашает" on public.invites for insert to authenticated with check (private.role_in(garden::text) = 'admin' and used_at is null);
create policy "администратор отзывает" on public.invites for delete to authenticated using (private.role_in(garden::text) = 'admin');
create policy "читать" on public.docs for select to authenticated using (private.role_in(garden::text) is not null);
create policy "вносить" on public.docs for insert to authenticated with check (private.role_in(garden::text) is not null);
create policy "исправлять" on public.docs for update to authenticated using (private.role_in(garden::text) is not null) with check (private.role_in(garden::text) is not null);

revoke all on public.gardens, public.members, public.invites, public.docs from anon, authenticated;
grant select on public.gardens to authenticated;
grant select, delete on public.members to authenticated;
grant select (id, garden, name, role, created_at, expires_at, used_at), insert (garden, name, role, hash), delete on public.invites to authenticated;
grant select, insert (garden, col, id, data), update (data) on public.docs to authenticated;
grant all on public.gardens, public.members, public.invites, public.docs to service_role;
revoke all on function public.put_doc, public.patch_doc, private.role_in, private.merge, private.stamp from public, anon, authenticated;
grant execute on function public.put_doc, public.patch_doc, private.role_in, private.merge to authenticated;
grant execute on function private.merge to service_role;

-- Фото накладных: закрытая папка, путь начинается с номера сада
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('photos', 'photos', false, 8388608, array['image/jpeg']);
create policy "фото читает свой сад" on storage.objects for select to authenticated using (bucket_id = 'photos' and private.role_in((storage.foldername(name))[1]) is not null);
create policy "фото добавляет свой сад" on storage.objects for insert to authenticated with check (bucket_id = 'photos' and private.role_in((storage.foldername(name))[1]) is not null);

alter publication supabase_realtime add table public.docs;
