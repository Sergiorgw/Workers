-- Contactar's database objects live in the dedicated contactar schema.
-- In Supabase Dashboard > API, expose the `contactar` schema for PostgREST.
create schema if not exists contactar;
grant usage on schema contactar to anon, authenticated;

create table if not exists contactar.profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null,
  surname_initial text not null default '',
  contact text not null,
  trade text not null,
  location text not null,
  rate numeric(12, 2) not null check (rate >= 500),
  specialty text not null,
  skills text[] not null default '{}',
  visit_policy text not null default '',
  available boolean not null default true,
  portfolio jsonb not null default '[]'::jsonb check (jsonb_typeof(portfolio) = 'array'),
  profile_status text not null default 'pending_review'
    check (profile_status in ('draft', 'pending_review', 'published', 'paused')),
  identity_confirmed boolean not null default false,
  trade_evidence boolean not null default false,
  subscription_status text not null default 'trial'
    check (subscription_status in ('trial', 'active', 'past_due', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_name_not_blank check (length(trim(name)) > 0 and length(trim(surname_initial)) > 0),
  constraint profiles_trade_not_blank check (length(trim(trade)) >= 3),
  constraint profiles_location_not_blank check (length(trim(location)) >= 2),
  constraint profiles_specialty_not_blank check (length(trim(specialty)) >= 8),
  constraint profiles_contact_not_blank check (length(trim(contact)) > 0),
  constraint profiles_contact_format check (
    contact ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or (
      contact ~ '^\+?[0-9[:space:]().-]+$'
      and length(regexp_replace(contact, '[^0-9]', '', 'g')) between 8 and 15
    )
  )
);

create table if not exists contactar.inquiries (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references contactar.profiles(id) on delete cascade,
  client_token text not null unique,
  client_name text not null,
  client_contact text not null,
  shared_contact text,
  description text not null,
  area text not null default '',
  urgency text not null default '',
  status text not null default 'pending_acceptance'
    check (status in ('pending_acceptance', 'in_progress', 'completed', 'cancelled')),
  accepted_at timestamptz,
  completion_requested_by text check (completion_requested_by in ('client', 'professional')),
  completion_requested_at timestamptz,
  completion_auto_confirm_at timestamptz,
  completion_confirmed_at timestamptz,
  completion_confirmed_by text check (completion_confirmed_by in ('client', 'professional', 'automatic')),
  completion_objection_by text check (completion_objection_by in ('client', 'professional')),
  completion_objection_at timestamptz,
  cancelled_by text check (cancelled_by in ('client', 'professional')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists contactar.inquiry_messages (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references contactar.inquiries(id) on delete cascade,
  sender_role text not null check (sender_role in ('client', 'professional')),
  sender_name text not null,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);

create table if not exists contactar.reviews (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null unique references contactar.inquiries(id) on delete cascade,
  worker_id uuid not null references contactar.profiles(id) on delete cascade,
  author text not null,
  rating integer not null check (rating between 1 and 5),
  highlight text not null,
  text text not null check (char_length(text) between 1 and 500),
  would_rehire boolean not null,
  worker_response text not null default '',
  response_updated_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists profiles_catalog_idx
  on contactar.profiles (profile_status, subscription_status, trade, location);
create index if not exists inquiries_worker_created_idx
  on contactar.inquiries (worker_id, created_at desc);
create index if not exists inquiries_contact_created_idx
  on contactar.inquiries (lower(client_contact), created_at desc);
create index if not exists inquiry_messages_thread_idx
  on contactar.inquiry_messages (inquiry_id, created_at);
create index if not exists reviews_worker_created_idx
  on contactar.reviews (worker_id, created_at desc);

create or replace function contactar.set_updated_at()
returns trigger
language plpgsql
set search_path = contactar, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on contactar.profiles;
create trigger profiles_set_updated_at
before update on contactar.profiles
for each row execute function contactar.set_updated_at();

drop trigger if exists inquiries_set_updated_at on contactar.inquiries;
create trigger inquiries_set_updated_at
before update on contactar.inquiries
for each row execute function contactar.set_updated_at();

create or replace function contactar.require_profile_review_after_owner_edit()
returns trigger
language plpgsql
security definer
set search_path = contactar, auth, pg_temp
as $$
begin
  if old.profile_status = 'published'
    and auth.uid() = old.owner_id
    and row(new.name, new.surname_initial, new.contact, new.trade, new.location,
      new.rate, new.specialty, new.skills, new.visit_policy, new.available, new.portfolio)
      is distinct from
      row(old.name, old.surname_initial, old.contact, old.trade, old.location,
      old.rate, old.specialty, old.skills, old.visit_policy, old.available, old.portfolio)
  then
    new.profile_status := 'pending_review';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_owner_edit_requires_review on contactar.profiles;
create trigger profiles_owner_edit_requires_review
before update on contactar.profiles
for each row execute function contactar.require_profile_review_after_owner_edit();

alter table contactar.profiles enable row level security;
alter table contactar.inquiries enable row level security;
alter table contactar.inquiry_messages enable row level security;
alter table contactar.reviews enable row level security;

drop policy if exists "profile owner reads own profile" on contactar.profiles;
create policy "profile owner reads own profile" on contactar.profiles
for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "profile owner inserts own profile" on contactar.profiles;
create policy "profile owner inserts own profile" on contactar.profiles
for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists "profile owner updates own profile" on contactar.profiles;
create policy "profile owner updates own profile" on contactar.profiles
for update to authenticated using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

drop policy if exists "inquiry participants read inquiries" on contactar.inquiries;
create policy "inquiry participants read inquiries" on contactar.inquiries
for select to authenticated using (
  exists (select 1 from contactar.profiles p where p.id = worker_id and p.owner_id = (select auth.uid()))
);
drop policy if exists "inquiry owner reads messages" on contactar.inquiry_messages;
create policy "inquiry owner reads messages" on contactar.inquiry_messages
for select to authenticated using (
  exists (
    select 1 from contactar.inquiries i
    join contactar.profiles p on p.id = i.worker_id
    where i.id = inquiry_id and p.owner_id = (select auth.uid())
  )
);
drop policy if exists "reviews are readable through public RPC" on contactar.reviews;
create policy "reviews are readable through public RPC" on contactar.reviews
for select to authenticated using (true);

-- Direct table access stays disabled; all public/participant reads go through column-safe RPCs.
revoke all on all tables in schema contactar from anon, authenticated;
revoke all on all sequences in schema contactar from anon, authenticated;
grant select on contactar.profiles to authenticated;

create or replace function contactar.profile_from_auth_user()
returns trigger
language plpgsql
security definer
set search_path = contactar, auth, pg_temp
as $$
declare
  data jsonb := new.raw_user_meta_data -> 'contactar_profile';
begin
  if data is not null then
    insert into contactar.profiles (
      owner_id, name, surname_initial, contact, trade, location, rate,
      specialty, skills, visit_policy, available, portfolio
    ) values (
      new.id,
      coalesce(data ->> 'name', ''),
      coalesce(data ->> 'surname_initial', ''),
      coalesce(data ->> 'contact', ''),
      coalesce(data ->> 'trade', ''),
      coalesce(data ->> 'location', ''),
      nullif(data ->> 'rate', '')::numeric,
      coalesce(data ->> 'specialty', ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(data -> 'skills', '[]'::jsonb))), '{}'),
      coalesce(data ->> 'visit_policy', ''),
      coalesce((data ->> 'available')::boolean, true),
      '[]'::jsonb
    );
  end if;
  return new;
end;
$$;

drop trigger if exists contactar_create_profile_after_signup on auth.users;
create trigger contactar_create_profile_after_signup
after insert on auth.users
for each row execute function contactar.profile_from_auth_user();

create or replace function contactar.catalog_profiles()
returns setof jsonb
language sql
stable
security definer
set search_path = contactar, pg_temp
as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.name, 'surname_initial', p.surname_initial,
    'trade', p.trade, 'location', p.location, 'rate', p.rate,
    'specialty', p.specialty, 'skills', p.skills, 'visit_policy', p.visit_policy,
    'available', p.available, 'portfolio', p.portfolio,
    'profile_status', p.profile_status, 'identity_confirmed', p.identity_confirmed,
    'trade_evidence', p.trade_evidence, 'subscription_status', p.subscription_status,
    'created_at', p.created_at, 'updated_at', p.updated_at
  )
  from contactar.profiles p
  where p.profile_status = 'published'
    and p.subscription_status in ('trial', 'active')
  order by p.created_at desc;
$$;

create or replace function contactar.my_profiles()
returns setof jsonb
language plpgsql
stable
security definer
set search_path = contactar, auth, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Iniciá sesión para ver tus perfiles.'; end if;
  return query
    select to_jsonb(p) from contactar.profiles p where p.owner_id = auth.uid();
end;
$$;

-- Moderators receive this role in auth.users.raw_app_meta_data: {"role":"moderator"}.
-- Example (run as project owner): update auth.users
-- set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"moderator"}'::jsonb
-- where email = 'moderator@example.com';
create or replace function contactar.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = auth, pg_temp
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role' = 'moderator', false);
$$;

create or replace function contactar.moderation_profiles()
returns setof jsonb
language plpgsql
stable
security definer
set search_path = contactar, auth, pg_temp
as $$
begin
  if not contactar.is_moderator() then raise exception 'No tenés permisos de moderación.'; end if;
  return query select to_jsonb(p) from contactar.profiles p order by p.created_at desc;
end;
$$;

create or replace function contactar.save_my_profile(p_profile jsonb)
returns jsonb
language plpgsql
security definer
set search_path = contactar, auth, pg_temp
as $$
declare
  saved contactar.profiles;
begin
  if auth.uid() is null then raise exception 'Iniciá sesión para guardar tu perfil.'; end if;
  if length(trim(coalesce(p_profile ->> 'name', ''))) = 0
    or length(trim(coalesce(p_profile ->> 'surname_initial', ''))) = 0
    or length(trim(coalesce(p_profile ->> 'trade', ''))) < 3
    or length(trim(coalesce(p_profile ->> 'location', ''))) < 2
    or length(trim(coalesce(p_profile ->> 'specialty', ''))) < 8
    or length(trim(coalesce(p_profile ->> 'contact', ''))) = 0
  then raise exception 'Completá nombre, apellido, oficio, zona, contacto y especialidad antes de guardar.'; end if;
  if (p_profile ->> 'contact') !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    and (
      (p_profile ->> 'contact') !~ '^\+?[0-9[:space:]().-]+$'
      or length(regexp_replace(p_profile ->> 'contact', '[^0-9]', '', 'g')) not between 8 and 15
    )
  then raise exception 'Ingresá un email válido o un teléfono con entre 8 y 15 dígitos.'; end if;
  if exists (
    select 1
    from jsonb_array_elements_text(coalesce(p_profile -> 'skills', '[]'::jsonb)) as skill(value)
    where length(trim(value)) < 2
  ) then raise exception 'Cada habilidad debe describir una tarea concreta.'; end if;
  if coalesce(jsonb_array_length(p_profile -> 'skills'), 0) = 0
    and coalesce(jsonb_array_length(p_profile -> 'portfolio'), 0) = 0
  then raise exception 'Agregá al menos una habilidad concreta o una foto de un trabajo.'; end if;
  if octet_length(coalesce(p_profile -> 'portfolio', '[]'::jsonb)::text) > 200000
    or (coalesce(p_profile -> 'portfolio', '[]'::jsonb)::text ilike '%data:image/%')
  then raise exception 'Las fotos deben subirse al almacenamiento de Contactar antes de guardar el perfil.'; end if;
  update contactar.profiles p set
    name = p_profile ->> 'name',
    surname_initial = coalesce(p_profile ->> 'surname_initial', ''),
    contact = p_profile ->> 'contact',
    trade = p_profile ->> 'trade',
    location = p_profile ->> 'location',
    rate = (p_profile ->> 'rate')::numeric,
    specialty = p_profile ->> 'specialty',
    skills = coalesce(array(select jsonb_array_elements_text(coalesce(p_profile -> 'skills', '[]'::jsonb))), '{}'),
    visit_policy = coalesce(p_profile ->> 'visit_policy', ''),
    available = coalesce((p_profile ->> 'available')::boolean, true),
    portfolio = coalesce(p_profile -> 'portfolio', '[]'::jsonb)
  where p.owner_id = auth.uid()
  returning p.* into saved;
  if not found then raise exception 'No se encontró el perfil asociado a esta cuenta.'; end if;
  return to_jsonb(saved);
end;
$$;

create or replace function contactar.moderate_profile(p_profile_id uuid, p_changes jsonb)
returns jsonb
language plpgsql
security definer
set search_path = contactar, auth, pg_temp
as $$
declare
  saved contactar.profiles;
begin
  if not contactar.is_moderator() then raise exception 'No tenés permisos de moderación.'; end if;
  if p_changes ? 'profile_status' and p_changes ->> 'profile_status' not in ('draft', 'pending_review', 'published', 'paused') then
    raise exception 'El estado de publicación no es válido.';
  end if;
  if p_changes ->> 'profile_status' = 'published' then
    if not exists (
      select 1 from contactar.profiles p
      where p.id = p_profile_id
        and length(trim(p.name)) > 0 and length(trim(p.surname_initial)) > 0
        and length(trim(p.trade)) >= 3 and length(trim(p.location)) >= 2
        and length(trim(p.specialty)) >= 8 and p.rate >= 500
        and (cardinality(p.skills) > 0 or jsonb_array_length(p.portfolio) > 0)
    ) then raise exception 'El perfil necesita datos completos y al menos una habilidad o foto antes de publicarse.'; end if;
  end if;
  update contactar.profiles p set
    profile_status = coalesce(p_changes ->> 'profile_status', p.profile_status),
    identity_confirmed = coalesce((p_changes ->> 'identity_confirmed')::boolean, p.identity_confirmed),
    trade_evidence = coalesce((p_changes ->> 'trade_evidence')::boolean, p.trade_evidence)
  where p.id = p_profile_id
  returning p.* into saved;
  if not found then raise exception 'No se encontró el perfil.'; end if;
  return to_jsonb(saved);
end;
$$;

create or replace function contactar.inquiry_json(p_inquiry_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = contactar, pg_temp
as $$
  select (to_jsonb(i) - 'client_token') || jsonb_build_object(
    'worker_name', concat_ws(' ', p.name, p.surname_initial),
    'messages', coalesce((
      select jsonb_agg(to_jsonb(m) order by m.created_at)
      from contactar.inquiry_messages m where m.inquiry_id = i.id
    ), '[]'::jsonb)
  )
  from contactar.inquiries i
  join contactar.profiles p on p.id = i.worker_id
  where i.id = p_inquiry_id;
$$;

create or replace function contactar.authorized_inquiry(p_inquiry_id uuid, p_client_token text default null)
returns boolean
language sql
stable
security definer
set search_path = contactar, auth, pg_temp
as $$
  select exists (
    select 1 from contactar.inquiries i
    join contactar.profiles p on p.id = i.worker_id
    where i.id = p_inquiry_id
      and ((p_client_token is not null and i.client_token = p_client_token)
        or (auth.uid() is not null and p.owner_id = auth.uid()))
  );
$$;

create or replace function contactar.resolve_expired_completion(p_inquiry_id uuid)
returns void
language sql
security definer
set search_path = contactar, pg_temp
as $$
  update contactar.inquiries
  set completion_confirmed_at = now(), completion_confirmed_by = 'automatic'
  where id = p_inquiry_id and status = 'completed'
    and completion_confirmed_at is null
    and completion_auto_confirm_at <= now();
$$;

create or replace function contactar.create_inquiry(
  p_worker_id uuid, p_client_name text, p_client_contact text,
  p_description text, p_area text, p_urgency text
)
returns jsonb
language plpgsql
security definer
set search_path = contactar, pg_temp
as $$
declare
  created contactar.inquiries;
  secret text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not exists (
    select 1 from contactar.profiles
    where id = p_worker_id and profile_status = 'published' and subscription_status in ('trial', 'active')
  ) then raise exception 'Este profesional ya no está disponible en el catálogo.'; end if;
  if length(trim(coalesce(p_client_name, ''))) not between 1 and 80 then raise exception 'Ingresá tu nombre.'; end if;
  if length(trim(coalesce(p_client_contact, ''))) not between 1 and 120 then raise exception 'Ingresá un teléfono o email de contacto.'; end if;
  if length(trim(coalesce(p_description, ''))) not between 1 and 500 then raise exception 'La descripción debe tener entre 1 y 500 caracteres.'; end if;
  if (
    select count(*) from contactar.inquiries i
    where lower(i.client_contact) = lower(trim(p_client_contact))
      and i.created_at > now() - interval '1 hour'
  ) >= 5 then raise exception 'Se alcanzó el límite de consultas recientes para este contacto. Intentá nuevamente más tarde.'; end if;
  insert into contactar.inquiries (
    worker_id, client_token, client_name, client_contact, description, area, urgency
  ) values (
    p_worker_id, secret, trim(p_client_name), trim(p_client_contact),
    trim(p_description), trim(coalesce(p_area, '')), trim(coalesce(p_urgency, ''))
  ) returning * into created;
  return jsonb_build_object('inquiry', contactar.inquiry_json(created.id), 'client_token', secret);
end;
$$;

create or replace function contactar.get_inquiry(p_inquiry_id uuid, p_client_token text default null)
returns jsonb
language plpgsql
security definer
set search_path = contactar, auth, pg_temp
as $$
begin
  perform contactar.resolve_expired_completion(p_inquiry_id);
  if not contactar.authorized_inquiry(p_inquiry_id, p_client_token) then
    raise exception 'No tenés acceso a esta consulta.';
  end if;
  return contactar.inquiry_json(p_inquiry_id);
end;
$$;

create or replace function contactar.list_my_inquiries(p_worker_id uuid)
returns setof jsonb
language plpgsql
security definer
set search_path = contactar, auth, pg_temp
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from contactar.profiles where id = p_worker_id and owner_id = auth.uid()
  ) then raise exception 'No tenés acceso a este perfil.'; end if;
  update contactar.inquiries
  set completion_confirmed_at = now(), completion_confirmed_by = 'automatic'
  where worker_id = p_worker_id and status = 'completed'
    and completion_confirmed_at is null and completion_auto_confirm_at <= now();
  return query select contactar.inquiry_json(i.id)
    from contactar.inquiries i where i.worker_id = p_worker_id order by i.created_at desc;
end;
$$;

create or replace function contactar.accept_inquiry(p_inquiry_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = contactar, auth, pg_temp
as $$
declare
  item contactar.inquiries;
begin
  update contactar.inquiries i set
    status = case when p_accept then 'in_progress' else 'cancelled' end,
    accepted_at = case when p_accept then now() else null end,
    cancelled_by = case when p_accept then null else 'professional' end,
    closed_at = case when p_accept then null else now() end
  from contactar.profiles p
  where i.id = p_inquiry_id and i.worker_id = p.id and p.owner_id = auth.uid()
    and i.status = 'pending_acceptance'
  returning i.* into item;
  if not found then raise exception 'No se encontró una solicitud pendiente para este perfil.'; end if;
  return contactar.inquiry_json(item.id);
end;
$$;

create or replace function contactar.send_inquiry_message(
  p_inquiry_id uuid, p_text text, p_client_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = contactar, auth, pg_temp
as $$
declare
  item contactar.inquiries;
  worker contactar.profiles;
  role_name text;
  sender text;
begin
  select i, p into item, worker
  from contactar.inquiries i join contactar.profiles p on p.id = i.worker_id
  where i.id = p_inquiry_id
  for update of i;
  if item.id is null then raise exception 'No se encontró la consulta.'; end if;
  if item.status <> 'in_progress' or item.accepted_at is null then
    raise exception 'El hilo se habilita cuando el profesional acepta la solicitud y se cierra al finalizar.';
  end if;
  if p_client_token is not null and item.client_token = p_client_token then
    role_name := 'client'; sender := item.client_name;
  elsif auth.uid() is not null and worker.owner_id = auth.uid() then
    role_name := 'professional'; sender := worker.name;
  else
    raise exception 'No tenés acceso a esta consulta.';
  end if;
  if length(trim(coalesce(p_text, ''))) not between 1 and 500 then
    raise exception 'El mensaje debe tener entre 1 y 500 caracteres.';
  end if;
  if (
    select count(*) from contactar.inquiry_messages
    where inquiry_id = p_inquiry_id and created_at > now() - interval '1 minute'
  ) >= 12 then raise exception 'Esperá un momento antes de enviar más mensajes.'; end if;
  insert into contactar.inquiry_messages(inquiry_id, sender_role, sender_name, text)
  values (p_inquiry_id, role_name, sender, trim(p_text));
  update contactar.inquiries set updated_at = now() where id = p_inquiry_id;
  return contactar.inquiry_json(p_inquiry_id);
end;
$$;

create or replace function contactar.update_inquiry(
  p_inquiry_id uuid, p_action text, p_actor text, p_client_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = contactar, auth, pg_temp
as $$
declare
  item contactar.inquiries;
  worker contactar.profiles;
  actual_actor text;
begin
  select i, p into item, worker
  from contactar.inquiries i join contactar.profiles p on p.id = i.worker_id
  where i.id = p_inquiry_id
  for update of i;
  if item.id is null then raise exception 'No se encontró la consulta.'; end if;
  if p_client_token is not null and item.client_token = p_client_token then
    actual_actor := 'client';
  elsif auth.uid() is not null and worker.owner_id = auth.uid() then
    actual_actor := 'professional';
  else
    raise exception 'No tenés acceso a esta consulta.';
  end if;
  if p_actor <> actual_actor then raise exception 'No tenés permiso para realizar esta acción.'; end if;

  if p_action = 'cancel' and item.status in ('pending_acceptance', 'in_progress') then
    update contactar.inquiries set status = 'cancelled', cancelled_by = actual_actor, closed_at = now()
      where id = p_inquiry_id;
  elsif p_action = 'request_completion' and item.status = 'in_progress' and item.accepted_at is not null then
    update contactar.inquiries set status = 'completed', completion_requested_by = actual_actor,
      completion_requested_at = now(), completion_auto_confirm_at = now() + interval '3 days',
      completion_confirmed_at = null, completion_confirmed_by = null,
      completion_objection_by = null, completion_objection_at = null
      where id = p_inquiry_id;
  elsif p_action = 'confirm_completion' and item.status = 'completed'
    and item.completion_confirmed_at is null and item.completion_requested_by <> actual_actor then
    update contactar.inquiries set completion_confirmed_at = now(), completion_confirmed_by = actual_actor
      where id = p_inquiry_id;
  elsif p_action = 'object_completion' and item.status = 'completed'
    and item.completion_confirmed_at is null and item.completion_requested_by <> actual_actor
    and not exists (select 1 from contactar.reviews where inquiry_id = p_inquiry_id) then
    update contactar.inquiries set status = 'in_progress', completion_objection_by = actual_actor,
      completion_objection_at = now(), completion_requested_by = null,
      completion_requested_at = null, completion_auto_confirm_at = null, completion_confirmed_at = null,
      completion_confirmed_by = null
      where id = p_inquiry_id;
  else
    raise exception 'La acción no está permitida para el estado actual de la consulta.';
  end if;
  return contactar.inquiry_json(p_inquiry_id);
end;
$$;

create or replace function contactar.create_review(
  p_inquiry_id uuid, p_rating integer, p_highlight text, p_text text,
  p_would_rehire boolean, p_client_token text
)
returns jsonb
language plpgsql
security definer
set search_path = contactar, auth, pg_temp
as $$
declare
  item contactar.inquiries;
  created contactar.reviews;
begin
  select * into item from contactar.inquiries where id = p_inquiry_id for update;
  if item.id is null or item.client_token <> p_client_token then raise exception 'No tenés acceso a esta consulta.'; end if;
  if item.status <> 'completed' then raise exception 'Solo se puede valorar un trabajo aceptado y finalizado.'; end if;
  if p_rating not between 1 and 5 then raise exception 'Elegí una calificación de 1 a 5 estrellas.'; end if;
  if p_highlight not in ('Puntualidad y comunicación', 'Prolijidad y calidad del trabajo', 'Cumplimiento del presupuesto') then
    raise exception 'Elegí un aspecto destacado.';
  end if;
  if length(trim(coalesce(p_text, ''))) not between 1 and 500 then
    raise exception 'El comentario debe tener entre 1 y 500 caracteres.';
  end if;
  insert into contactar.reviews(inquiry_id, worker_id, author, rating, highlight, text, would_rehire)
  values (item.id, item.worker_id, item.client_name, p_rating, p_highlight, trim(p_text), p_would_rehire)
  returning * into created;
  return to_jsonb(created) || jsonb_build_object(
    'worker_name', (select concat_ws(' ', name, surname_initial) from contactar.profiles where id = created.worker_id)
  );
exception when unique_violation then
  raise exception 'Ya dejaste una reseña para este trabajo.';
end;
$$;

create or replace function contactar.respond_review(p_review_id uuid, p_text text)
returns jsonb
language plpgsql
security definer
set search_path = contactar, auth, pg_temp
as $$
declare
  saved contactar.reviews;
begin
  if length(trim(coalesce(p_text, ''))) not between 1 and 500 then
    raise exception 'La respuesta debe tener entre 1 y 500 caracteres.';
  end if;
  update contactar.reviews r set worker_response = trim(p_text), response_updated_at = now()
  from contactar.profiles p
  where r.id = p_review_id and r.worker_id = p.id and p.owner_id = auth.uid()
  returning r.* into saved;
  if not found then raise exception 'No tenés acceso a esta reseña.'; end if;
  return to_jsonb(saved) || jsonb_build_object(
    'worker_name', (select concat_ws(' ', name, surname_initial) from contactar.profiles where id = saved.worker_id)
  );
end;
$$;

create or replace function contactar.public_reviews()
returns setof jsonb
language sql
stable
security definer
set search_path = contactar, pg_temp
as $$
  select to_jsonb(r) || jsonb_build_object('worker_name', concat_ws(' ', p.name, p.surname_initial))
  from contactar.reviews r
  join contactar.profiles p on p.id = r.worker_id
  where p.profile_status = 'published' and p.subscription_status in ('trial', 'active')
  order by r.created_at desc;
$$;

revoke all on all functions in schema contactar from public;
grant execute on function contactar.catalog_profiles() to anon, authenticated;
grant execute on function contactar.my_profiles() to authenticated;
grant execute on function contactar.moderation_profiles() to authenticated;
grant execute on function contactar.save_my_profile(jsonb) to authenticated;
grant execute on function contactar.moderate_profile(uuid, jsonb) to authenticated;
grant execute on function contactar.create_inquiry(uuid, text, text, text, text, text) to anon, authenticated;
grant execute on function contactar.get_inquiry(uuid, text) to anon, authenticated;
grant execute on function contactar.list_my_inquiries(uuid) to authenticated;
grant execute on function contactar.accept_inquiry(uuid, boolean) to authenticated;
grant execute on function contactar.send_inquiry_message(uuid, text, text) to anon, authenticated;
grant execute on function contactar.update_inquiry(uuid, text, text, text) to anon, authenticated;
grant execute on function contactar.create_review(uuid, integer, text, text, boolean, text) to anon, authenticated;
grant execute on function contactar.respond_review(uuid, text) to authenticated;
grant execute on function contactar.public_reviews() to anon, authenticated;

-- Storage public reads are appropriate for already-public portfolio images.
insert into storage.buckets (id, name, public)
values ('contactar-portfolio', 'contactar-portfolio', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Contactar public portfolio images" on storage.objects;
create policy "Contactar public portfolio images" on storage.objects
for select to anon, authenticated
using (bucket_id = 'contactar-portfolio');

drop policy if exists "Contactar owners upload portfolio images" on storage.objects;
create policy "Contactar owners upload portfolio images" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'contactar-portfolio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from contactar.profiles p
    where p.owner_id = (select auth.uid())
      and p.id::text = (storage.foldername(name))[2]
  )
);

drop policy if exists "Contactar owners update portfolio images" on storage.objects;
create policy "Contactar owners update portfolio images" on storage.objects
for update to authenticated
using (
  bucket_id = 'contactar-portfolio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'contactar-portfolio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Contactar owners delete portfolio images" on storage.objects;
create policy "Contactar owners delete portfolio images" on storage.objects
for delete to authenticated
using (
  bucket_id = 'contactar-portfolio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

notify pgrst, 'reload schema';
