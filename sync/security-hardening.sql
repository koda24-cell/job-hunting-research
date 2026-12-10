begin;
create table if not exists job_sync_private.allowed_owner (user_id uuid primary key references auth.users(id) on delete cascade);
alter table job_sync_private.allowed_owner enable row level security;
revoke all on job_sync_private.allowed_owner from public,anon,authenticated;
do $enroll$ begin
 if (select count(*) from public.job_sync_current)<>1 or (select count(*) from auth.users)<>1 then raise exception 'owner verification required'; end if;
 insert into job_sync_private.allowed_owner select user_id from public.job_sync_current on conflict do nothing;
end $enroll$;
create or replace function job_sync_private.is_owner() returns boolean language sql stable security definer set search_path='' as $owner$
 select exists(select 1 from job_sync_private.allowed_owner where user_id=(select auth.uid())) and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false);
$owner$;
revoke all on function job_sync_private.is_owner() from public,anon,authenticated;
grant execute on function job_sync_private.is_owner() to authenticated;
alter policy job_sync_current_owner on public.job_sync_current using ((select auth.uid())=user_id and (select job_sync_private.is_owner()));
alter policy job_sync_history_owner on public.job_sync_history using ((select auth.uid())=user_id and (select job_sync_private.is_owner()));
create table if not exists public.job_sync_archive(user_id uuid not null references auth.users(id) on delete cascade, name text not null, content text not null, archived_at timestamptz not null default now(),primary key(user_id,name));
alter table public.job_sync_archive enable row level security;
revoke all on public.job_sync_archive from public,anon,authenticated;
grant select on public.job_sync_archive to authenticated;
create policy job_sync_archive_owner on public.job_sync_archive for select to authenticated using ((select auth.uid())=user_id and (select job_sync_private.is_owner()));
create or replace function job_sync_private.job_sync_save(p_expected bigint,p_payload jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare
 uid uuid := auth.uid();
 old_row public.job_sync_current%rowtype;
 new_rev bigint;
begin
 if uid is null or not job_sync_private.is_owner() or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'authentication required' using errcode='42501'; end if;
 if p_expected is null or p_expected<0 or p_payload is null
    or jsonb_typeof(p_payload) is distinct from 'object'
    or p_payload->>'version' is distinct from '2'
    or jsonb_typeof(p_payload->'data') is distinct from 'array'
    or jsonb_typeof(p_payload->'state') is distinct from 'object'
    or octet_length(p_payload::text)>3000000
 then raise exception 'invalid snapshot' using errcode='22023'; end if;
 if jsonb_array_length(p_payload->'data')>5000 then raise exception 'too many rows'; end if;
 if exists(select 1 from jsonb_array_elements(p_payload->'data') as d(v) where jsonb_typeof(v) is distinct from 'object' or jsonb_typeof(v->'id') is distinct from 'number' or coalesce(v->>'id','') !~ '^[1-9][0-9]{0,15}$' or jsonb_typeof(v->'name') is distinct from 'string' or length(btrim(v->>'name')) not between 1 and 200 or jsonb_typeof(p_payload->'state'->(v->>'id')) is distinct from 'object') then raise exception 'invalid row' using errcode='22023'; end if;
 if (select count(distinct v->>'id') from jsonb_array_elements(p_payload->'data') as d(v)) <> jsonb_array_length(p_payload->'data') or (select count(*) from jsonb_object_keys(p_payload->'state')) <> jsonb_array_length(p_payload->'data') then raise exception 'invalid row state' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 select * into old_row from public.job_sync_current where user_id=uid for update;
 if not found then
   if p_expected<>0 then return null; end if;
   insert into public.job_sync_current(user_id,revision,payload) values(uid,1,p_payload);
   return 1;
 end if;
 if old_row.revision<>p_expected then return null; end if;
 if old_row.updated_at > pg_catalog.clock_timestamp() - interval '1 second' then raise exception 'save rate limit: retry shortly' using errcode='P0001'; end if;
 insert into public.job_sync_history(user_id,revision,payload,updated_at)
 values(uid,old_row.revision,old_row.payload,old_row.updated_at);
 new_rev:=old_row.revision+1;
 update public.job_sync_current set revision=new_rev,payload=p_payload,updated_at=now() where user_id=uid;
 delete from public.job_sync_history where user_id=uid and revision<=new_rev-21;
 return new_rev;
end;
$$;

commit;