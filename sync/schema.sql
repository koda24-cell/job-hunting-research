-- Run once in the Supabase SQL editor of a dedicated FREE project.
-- Never put the actual backup or any password/service-role key in GitHub.
begin;
create table if not exists public.job_sync_current (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 payload jsonb not null,
 updated_at timestamptz not null default now()
);
create table if not exists public.job_sync_history (
 user_id uuid not null references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 payload jsonb not null,
 updated_at timestamptz not null,
 primary key(user_id,revision)
);
alter table public.job_sync_current enable row level security;
alter table public.job_sync_history enable row level security;
revoke all on public.job_sync_current,public.job_sync_history from public,anon,authenticated;
grant select on public.job_sync_current,public.job_sync_history to authenticated;
drop policy if exists job_sync_current_owner on public.job_sync_current;
create policy job_sync_current_owner on public.job_sync_current for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists job_sync_history_owner on public.job_sync_history;
create policy job_sync_history_owner on public.job_sync_history for select to authenticated using ((select auth.uid())=user_id);
-- A transactional compare-and-swap. Only authenticated user ID is used; clients cannot specify owners.
create schema if not exists job_sync_private;
revoke all on schema job_sync_private from public,anon,authenticated;
grant usage on schema job_sync_private to authenticated;
create or replace function job_sync_private.job_sync_save(p_expected bigint,p_payload jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare
 uid uuid := auth.uid();
 old_row public.job_sync_current%rowtype;
 new_rev bigint;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'authentication required' using errcode='42501'; end if;
 if p_expected is null or p_expected<0 or p_payload is null
    or jsonb_typeof(p_payload) is distinct from 'object'
    or p_payload->>'version' is distinct from '2'
    or jsonb_typeof(p_payload->'data') is distinct from 'array'
    or jsonb_typeof(p_payload->'state') is distinct from 'object'
    or octet_length(p_payload::text)>3000000
 then raise exception 'invalid snapshot' using errcode='22023'; end if;
 if jsonb_array_length(p_payload->'data')>5000 then raise exception 'too many rows'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 select * into old_row from public.job_sync_current where user_id=uid for update;
 if not found then
   if p_expected<>0 then return null; end if;
   insert into public.job_sync_current(user_id,revision,payload) values(uid,1,p_payload);
   return 1;
 end if;
 if old_row.revision<>p_expected then return null; end if;
 insert into public.job_sync_history(user_id,revision,payload,updated_at)
 values(uid,old_row.revision,old_row.payload,old_row.updated_at);
 new_rev:=old_row.revision+1;
 update public.job_sync_current set revision=new_rev,payload=p_payload,updated_at=now() where user_id=uid;
 delete from public.job_sync_history where user_id=uid and revision<=new_rev-21;
 return new_rev;
end;
$$;
revoke all on function job_sync_private.job_sync_save(bigint,jsonb) from public,anon,authenticated;
grant execute on function job_sync_private.job_sync_save(bigint,jsonb) to authenticated;
create or replace function public.job_sync_save(p_expected bigint,p_payload jsonb)
returns bigint language sql security invoker set search_path='' as $wrapper$
 select job_sync_private.job_sync_save(p_expected,p_payload);
$wrapper$;
revoke all on function public.job_sync_save(bigint,jsonb) from public,anon,authenticated;
grant execute on function public.job_sync_save(bigint,jsonb) to authenticated;
commit;
