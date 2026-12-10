create or replace function job_sync_private.is_owner() returns boolean language sql stable security definer set search_path='' as $owner$
 select exists(select 1 from job_sync_private.allowed_owner a join auth.sessions s on s.user_id=a.user_id where a.user_id=(select auth.uid()) and s.id::text=(auth.jwt()->>'session_id') and (s.not_after is null or s.not_after>pg_catalog.now())) and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false);
$owner$;
revoke all on function job_sync_private.is_owner() from public,anon,authenticated;
grant execute on function job_sync_private.is_owner() to authenticated;