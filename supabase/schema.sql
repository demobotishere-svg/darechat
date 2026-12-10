-- Hush anonymous chat + dares schema
-- Run this whole file in Supabase SQL Editor.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'New friend',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_length check (char_length(display_name) between 2 and 32)
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (group_id,user_id)
);

create table if not exists public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  token_hash text not null unique,
  created_by uuid not null references auth.users(id),
  expires_at timestamptz not null default (now() + interval '14 days'),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1200),
  message_type text not null default 'chat' check (message_type in ('chat','system')),
  created_at timestamptz not null default now()
);
create index if not exists messages_group_created_idx on public.messages(group_id,created_at desc);

create table if not exists public.dares (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  status text not null default 'pending' check (status in ('pending','accepted','completed','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dares_no_self_send check (sender_id <> recipient_id)
);
create index if not exists dares_recipient_created_idx on public.dares(recipient_id,created_at desc);
create index if not exists dares_sender_created_idx on public.dares(sender_id,created_at desc);

-- Security-definer membership helper is used by RLS and private Realtime topics.
create or replace function public.is_group_member(target_group uuid, target_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.group_members gm where gm.group_id=target_group and gm.user_id=target_user); $$;
revoke all on function public.is_group_member(uuid,uuid) from public;
grant execute on function public.is_group_member(uuid,uuid) to authenticated;

-- Create a profile automatically for each new authenticated user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id,display_name)
  values(new.id, coalesce(nullif(split_part(coalesce(new.email,'friend'),'@',1),''),'New friend'))
  on conflict(id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

-- Create a group and its first reusable invite link in one transaction.
create or replace function public.create_group_with_invite(group_name text)
returns table(group_id uuid, invite_token text)
language plpgsql security definer set search_path = public, extensions
as $$
declare new_group_id uuid; raw_token text;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if char_length(trim(group_name)) < 2 or char_length(trim(group_name)) > 60 then raise exception 'Group name must be 2–60 characters'; end if;
  insert into public.groups(name,created_by) values(trim(group_name),auth.uid()) returning id into new_group_id;
  insert into public.group_members(group_id,user_id,role) values(new_group_id,auth.uid(),'owner');
  raw_token := encode(extensions.gen_random_bytes(24),'hex');
  insert into public.group_invites(group_id,token_hash,created_by) values(new_group_id,encode(extensions.digest(raw_token,'sha256'),'hex'),auth.uid());
  return query select new_group_id,raw_token;
end; $$;
grant execute on function public.create_group_with_invite(text) to authenticated;

create or replace function public.create_group_invite(target_group_id uuid)
returns text language plpgsql security definer set search_path = public, extensions
as $$
declare raw_token text;
begin
  if auth.uid() is null or not public.is_group_member(target_group_id,auth.uid()) then raise exception 'You are not a member of this group'; end if;
  raw_token := encode(extensions.gen_random_bytes(24),'hex');
  insert into public.group_invites(group_id,token_hash,created_by) values(target_group_id,encode(extensions.digest(raw_token,'sha256'),'hex'),auth.uid());
  return raw_token;
end; $$;
grant execute on function public.create_group_invite(uuid) to authenticated;

create or replace function public.join_group_by_invite(invite_token text)
returns uuid language plpgsql security definer set search_path = public, extensions
as $$
declare target_group uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if invite_token is null or char_length(invite_token) < 32 or char_length(invite_token) > 128 then raise exception 'Invalid invite link'; end if;
  select gi.group_id into target_group from public.group_invites gi
  where gi.token_hash=encode(extensions.digest(invite_token,'sha256'),'hex')
    and gi.revoked_at is null and gi.expires_at > now()
  limit 1;
  if target_group is null then raise exception 'This invite link is invalid, expired or revoked'; end if;
  insert into public.group_members(group_id,user_id) values(target_group,auth.uid()) on conflict do nothing;
  return target_group;
end; $$;
grant execute on function public.join_group_by_invite(text) to authenticated;

-- Public chat view deliberately omits sender_id. Base table SELECT is not granted to clients.
drop view if exists public.messages_public;
create view public.messages_public with (security_barrier=true) as
  select m.id,m.group_id,m.body,m.message_type,m.created_at
  from public.messages m
  where public.is_group_member(m.group_id,auth.uid());
grant select on public.messages_public to authenticated;

-- RLS
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_invites enable row level security;
alter table public.messages enable row level security;
alter table public.dares enable row level security;

 drop policy if exists "profiles visible to shared group members" on public.profiles;
create policy "profiles visible to shared group members" on public.profiles for select to authenticated
using (id=auth.uid() or exists(select 1 from public.group_members mine join public.group_members theirs on mine.group_id=theirs.group_id where mine.user_id=auth.uid() and theirs.user_id=profiles.id));
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
drop policy if exists "users insert own profile" on public.profiles;
create policy "users insert own profile" on public.profiles for insert to authenticated with check(id=auth.uid());
drop policy if exists "members read their groups" on public.groups;
create policy "members read their groups" on public.groups for select to authenticated using(public.is_group_member(id,auth.uid()));
drop policy if exists "members read group roster" on public.group_members;
create policy "members read group roster" on public.group_members for select to authenticated using(public.is_group_member(group_id,auth.uid()));
drop policy if exists "members insert own chat messages" on public.messages;
create policy "members insert own chat messages" on public.messages for insert to authenticated with check(sender_id=auth.uid() and public.is_group_member(group_id,auth.uid()));
-- No SELECT policy and no table SELECT grant for messages: clients read only messages_public.
drop policy if exists "dare sender and recipient can read" on public.dares;
create policy "dare sender and recipient can read" on public.dares for select to authenticated using((sender_id=auth.uid() or recipient_id=auth.uid()) and public.is_group_member(group_id,auth.uid()));
drop policy if exists "members send dares to group members" on public.dares;
create policy "members send dares to group members" on public.dares for insert to authenticated with check(sender_id=auth.uid() and sender_id<>recipient_id and public.is_group_member(group_id,auth.uid()) and public.is_group_member(group_id,recipient_id));
drop policy if exists "recipient updates dare status" on public.dares;
create policy "recipient updates dare status" on public.dares for update to authenticated using(recipient_id=auth.uid()) with check(recipient_id=auth.uid());

-- Lock down sensitive tables and expose only the intended operations.
revoke all on public.group_invites, public.messages, public.groups, public.group_members, public.profiles, public.dares from anon, authenticated;
grant insert on public.messages to authenticated;
grant select, insert on public.dares to authenticated;
grant update(status) on public.dares to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.groups, public.group_members to authenticated;

-- Realtime: broadcast a sanitized payload, never the sender_id.
create or replace function public.broadcast_new_message()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  perform realtime.send(
    jsonb_build_object('id',new.id,'group_id',new.group_id,'body',new.body,'message_type',new.message_type,'created_at',new.created_at),
    'new_message', 'group:'||new.group_id::text, true
  );
  return new;
end; $$;
drop trigger if exists on_message_broadcast on public.messages;
create trigger on_message_broadcast after insert on public.messages for each row execute function public.broadcast_new_message();

-- Only current members can subscribe to a group's private broadcast topic.
drop policy if exists "group members receive private chat broadcasts" on realtime.messages;
create policy "group members receive private chat broadcasts" on realtime.messages for select to authenticated
using (split_part(realtime.topic(),':',1)='group' and public.is_group_member(split_part(realtime.topic(),':',2)::uuid,auth.uid()));
