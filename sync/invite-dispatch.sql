begin;
create table job_sync_private.invite_dispatch (
 id bigint generated always as identity primary key,
 requested_by uuid not null references auth.users(id) on delete cascade,
 recipient text not null,
 requested_at timestamptz not null default clock_timestamp()
);
alter table job_sync_private.invite_dispatch enable row level security;
revoke all on job_sync_private.invite_dispatch from public,anon,authenticated;
create index invite_dispatch_requested_at on job_sync_private.invite_dispatch(requested_at);
create function job_sync_private.reserve_invite(p_owner uuid,p_email text) returns text
language plpgsql security definer set search_path='' as $f$
declare e text:=lower(btrim(p_email)); t timestamptz:=clock_timestamp();
begin
 if p_owner is null or p_owner is distinct from auth.uid() or not job_sync_private.is_admin() then
  raise exception 'administrator required' using errcode='42501';
 end if;
 if e is null or length(e)>254 or e !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
  raise exception 'invalid email' using errcode='22023';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(73112026);
 delete from job_sync_private.invite_dispatch where requested_at<t-interval '24 hours';
 if exists(select 1 from auth.users u join job_sync_private.allowed_owner a on a.user_id=u.id where lower(btrim(u.email))=e) then return 'already_member';end if;
 if (select count(*) from job_sync_private.invite_dispatch where requested_at>t-interval '1 hour')>=2
 or (select count(*) from job_sync_private.invite_dispatch)>=8
 or exists(select 1 from job_sync_private.invite_dispatch where requested_at>t-interval '60 seconds') then
  return 'rate_limited';
 end if;
 -- Existing grant and capacity logic, including expired invitation cleanup, remains the authority.
 perform job_sync_private.invite_email(e);
 if exists(select 1 from auth.users u where lower(btrim(u.email))=e and u.email_confirmed_at is not null) then
  return 'already_registered';
 end if;
 insert into job_sync_private.invite_dispatch(requested_by,recipient,requested_at) values(p_owner,e,t);
 return 'send';
end $f$;
create function public.job_sync_invite_reserve(p_owner uuid,p_email text) returns text
language sql security invoker set search_path='' as $f$
 select job_sync_private.reserve_invite(p_owner,p_email);
$f$;
revoke all on function job_sync_private.reserve_invite(uuid,text),public.job_sync_invite_reserve(uuid,text) from public,anon,authenticated;
grant execute on function job_sync_private.reserve_invite(uuid,text),public.job_sync_invite_reserve(uuid,text) to authenticated;
commit;