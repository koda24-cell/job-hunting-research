do $test$
declare a uuid; sa uuid; b uuid:=gen_random_uuid(); sb uuid:=gen_random_uuid(); n int; r text; e text:=b::text||'@example.invalid'; f text:=gen_random_uuid()::text||'@example.invalid'; g text:=gen_random_uuid()::text||'@example.invalid';
begin
 select o.user_id,s.id into strict a,sa from job_sync_private.allowed_owner o join auth.sessions s on s.user_id=o.user_id where o.is_admin and (s.not_after is null or s.not_after>now()) limit 1;
 begin
 insert into auth.users(id,email,email_confirmed_at,created_at,updated_at,role,aud) values(b,e,now(),now(),now(),'authenticated','authenticated');
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sb,b,now(),now());
 perform set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated','session_id',sb)::text,true);
 execute 'set local role authenticated';
 begin perform public.job_sync_invite_reserve(b,f);raise exception 'non-admin permitted';exception when sqlstate '42501' then null;end;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated','session_id',sa)::text,true);
 begin perform public.job_sync_invite_reserve(b,f);raise exception 'wrong scope permitted';exception when sqlstate '42501' then null;end;
 if public.job_sync_invite_reserve(a,e)<>'already_registered' then raise exception 'confirmed user handling';end if;
 if public.job_sync_invite_reserve(a,f)<>'send' then raise exception 'admin reserve failed';end if;
 if public.job_sync_invite_reserve(a,g)<>'rate_limited' then raise exception 'cooldown failed';end if;
 begin perform public.job_sync_invite_reserve(a,'bad');raise exception 'invalid email accepted';exception when sqlstate '22023' then null;end;
 execute 'reset role';
 select count(*) into n from job_sync_private.invite_dispatch where recipient=f;if n<>1 then raise exception 'missing reservation';end if;
 update job_sync_private.invite_dispatch set requested_at=clock_timestamp()-interval '61 seconds' where recipient=f;
 execute 'set local role authenticated';
 if public.job_sync_invite_reserve(a,g)<>'send' then raise exception 'second reservation failed';end if;
 execute 'reset role';
 update job_sync_private.invite_dispatch set requested_at=clock_timestamp()-interval '61 seconds' where recipient=g;
 execute 'set local role authenticated';
 if public.job_sync_invite_reserve(a,gen_random_uuid()::text||'@example.invalid')<>'rate_limited' then raise exception 'hourly limit failed';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated','session_id',gen_random_uuid())::text,true);
 begin perform public.job_sync_invite_reserve(a,f);raise exception 'invalid session accepted';exception when sqlstate '42501' then null;end;
 execute 'reset role';
 raise exception using errcode='P7777',message='rollback synthetic fixture';
 exception when sqlstate 'P7777' then null;end;
end $test$;