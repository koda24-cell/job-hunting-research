begin;
alter table job_sync_private.allowed_owner add column if not exists is_admin boolean not null default false;
do $init$ begin
 if (select count(*) from job_sync_private.allowed_owner)<>1 then raise exception 'expected existing single owner';end if;
 update job_sync_private.allowed_owner set is_admin=true;
end $init$;
create unique index if not exists job_sync_one_admin on job_sync_private.allowed_owner(is_admin) where is_admin;
create table job_sync_private.invited_email(email text primary key, created_at timestamptz not null default now(), created_by uuid not null references auth.users(id) on delete cascade);
alter table job_sync_private.invited_email enable row level security;
revoke all on job_sync_private.invited_email from public,anon,authenticated;
create function job_sync_private.session_valid(p_owner uuid) returns boolean language sql stable security definer set search_path='' as $f$
 select p_owner is not null and p_owner=(select auth.uid()) and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false) and exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id where s.user_id=p_owner and s.id::text=(auth.jwt()->>'session_id') and u.email_confirmed_at is not null and u.email is not null and (s.not_after is null or s.not_after>pg_catalog.now()));
$f$;
create or replace function job_sync_private.is_owner() returns boolean language sql stable security definer set search_path='' as $f$
 select job_sync_private.session_valid(auth.uid()) and exists(select 1 from job_sync_private.allowed_owner a where a.user_id=(select auth.uid()));
$f$;
create function job_sync_private.is_admin() returns boolean language sql stable security definer set search_path='' as $f$
 select job_sync_private.is_owner() and exists(select 1 from job_sync_private.allowed_owner a where a.user_id=(select auth.uid()) and a.is_admin);
$f$;
create function job_sync_private.access_role(p_owner uuid) returns text language plpgsql security definer set search_path='' as $f$
declare normalized text; admin boolean; claimed text;
begin
 if not job_sync_private.session_valid(p_owner) then return null; end if;
 select a.is_admin into admin from job_sync_private.allowed_owner a where a.user_id=p_owner;
 if found then return case when admin then 'admin' else 'member' end; end if;
 select lower(btrim(u.email)) into normalized from auth.users u where u.id=p_owner and u.email_confirmed_at is not null;
 -- Delete and claim atomically; a confirmed invitation belongs only to the authenticated UUID.
 delete from job_sync_private.invited_email i where i.email=normalized and i.created_at>now()-interval '30 days' returning i.email into claimed;
 if claimed is null then return null; end if;
 insert into job_sync_private.allowed_owner(user_id,is_admin) values(p_owner,false) on conflict(user_id) do nothing;
 return 'member';
end $f$;
create function job_sync_private.invite_email(p_email text) returns boolean language plpgsql security definer set search_path='' as $f$
declare e text:=lower(btrim(p_email));
begin
 if not job_sync_private.is_admin() then raise exception 'administrator required' using errcode='42501';end if;
 if e is null or length(e)>254 or e !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'invalid email' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(73112026);
 delete from job_sync_private.invited_email where created_at<=now()-interval '30 days';
 if exists(select 1 from auth.users u join job_sync_private.allowed_owner a on a.user_id=u.id where lower(btrim(u.email))=e) then return true;end if;
 if (select count(*) from job_sync_private.allowed_owner)+(select count(*) from job_sync_private.invited_email)>=10 and not exists(select 1 from job_sync_private.invited_email where email=e) then raise exception 'invitation capacity reached';end if;
 insert into job_sync_private.invited_email(email,created_by) values(e,auth.uid()) on conflict(email) do nothing;
 return true;
end $f$;
create function job_sync_private.save_scoped(p_owner uuid,p_expected bigint,p_payload jsonb) returns bigint language plpgsql security invoker set search_path='' as $f$
begin if p_owner is null or p_owner is distinct from auth.uid() or not job_sync_private.is_owner() then raise exception 'account mismatch' using errcode='42501';end if;
 return job_sync_private.job_sync_save(p_expected,p_payload);
end $f$;
-- Old browser versions are only compatible with the original owner's account.
create function job_sync_private.legacy_save(p_expected bigint,p_payload jsonb) returns bigint language plpgsql security invoker set search_path='' as $f$
begin if not job_sync_private.is_admin() then raise exception 'update client' using errcode='42501';end if;
 return job_sync_private.job_sync_save(p_expected,p_payload);
end $f$;
create or replace function public.job_sync_save(p_expected bigint,p_payload jsonb) returns bigint language sql security invoker set search_path='' as $f$ select job_sync_private.legacy_save(p_expected,p_payload); $f$;
create function public.job_sync_save_scoped(p_owner uuid,p_expected bigint,p_payload jsonb) returns bigint language sql security invoker set search_path='' as $f$ select job_sync_private.save_scoped(p_owner,p_expected,p_payload); $f$;
create function public.job_sync_access(p_owner uuid) returns text language sql security invoker set search_path='' as $f$ select job_sync_private.access_role(p_owner); $f$;
create function public.job_sync_invite(p_email text) returns boolean language sql security invoker set search_path='' as $f$ select job_sync_private.invite_email(p_email); $f$;
revoke all on function job_sync_private.session_valid(uuid),job_sync_private.is_admin(),job_sync_private.access_role(uuid),job_sync_private.invite_email(text),job_sync_private.save_scoped(uuid,bigint,jsonb),job_sync_private.legacy_save(bigint,jsonb),public.job_sync_save_scoped(uuid,bigint,jsonb),public.job_sync_access(uuid),public.job_sync_invite(text) from public,anon,authenticated;
grant execute on function job_sync_private.is_admin(),job_sync_private.access_role(uuid),job_sync_private.invite_email(text),job_sync_private.save_scoped(uuid,bigint,jsonb),job_sync_private.legacy_save(bigint,jsonb),public.job_sync_save_scoped(uuid,bigint,jsonb),public.job_sync_access(uuid),public.job_sync_invite(text) to authenticated;
-- Private schema is not exposed; prevent unscoped direct helper invocation through API.
-- The existing inner save routine remains usable by invoker wrappers only in the non-exposed schema.
commit;