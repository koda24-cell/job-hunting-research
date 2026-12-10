do $test$
declare a uuid; sa uuid; b uuid:=gen_random_uuid(); sb uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); sc uuid:=gen_random_uuid(); rev bigint; n integer; r text; test_email text:=b::text||'@example.invalid'; snap jsonb:='{"version":2,"data":[{"id":1,"name":"synthetic"}],"state":{"1":{"memo":"synthetic"}}}'::jsonb;
begin
 select o.user_id,s.id into strict a,sa from job_sync_private.allowed_owner o join auth.sessions s on s.user_id=o.user_id where o.is_admin and (s.not_after is null or s.not_after>now()) limit 1;
 begin
 insert into auth.users(id,email,email_confirmed_at,created_at,updated_at,role,aud) values(b,test_email,now(),now(),now(),'authenticated','authenticated'),(c,c::text||'@example.invalid',now(),now(),now(),'authenticated','authenticated');
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sb,b,now(),now()),(sc,c,now(),now());
 perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated','session_id',sa)::text,true);
 execute 'set local role authenticated';
 if public.job_sync_access(a)<>'admin' then raise exception 'admin access';end if;
 select revision into strict rev from public.job_sync_current where user_id=a;
 if not public.job_sync_invite(test_email) then raise exception 'invite failed';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',c,'role','authenticated','session_id',sc)::text,true);
 if public.job_sync_access(c) is not null then raise exception 'uninvited access';end if;
 if public.job_sync_access(b) is not null then raise exception 'spoofed access';end if;
 begin perform public.job_sync_save_scoped(c,0,snap);raise exception 'uninvited write';exception when sqlstate '42501' then null;end;
 perform set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated','session_id',sb)::text,true);
 if public.job_sync_access(b)<>'member' then raise exception 'invite claim failed';end if;
 if public.job_sync_access(b)<>'member' then raise exception 'repeat claim failed';end if;
 select count(*) into n from public.job_sync_current; if n<>0 then raise exception 'member sees owner';end if;
 select count(*) into n from public.job_sync_archive; if n<>0 then raise exception 'member sees archive';end if;
 begin perform public.job_sync_invite('bad@example.invalid');raise exception 'member invite';exception when sqlstate '42501' then null;end;
 begin perform public.job_sync_save_scoped(a,rev,snap);raise exception 'cross-owner write';exception when sqlstate '42501' then null;end;
 begin perform public.job_sync_save(0,snap);raise exception 'member legacy write';exception when sqlstate '42501' then null;end;
 if public.job_sync_save_scoped(b,0,snap)<>1 then raise exception 'member initial save';end if;
 select count(*) into n from public.job_sync_current where user_id=b and payload=snap; if n<>1 then raise exception 'member own read';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated','session_id',sa)::text,true);
 select count(*) into n from public.job_sync_current where user_id=b; if n<>0 then raise exception 'admin sees member';end if;
 begin perform public.job_sync_save_scoped(b,1,snap);raise exception 'admin cross-write';exception when sqlstate '42501' then null;end;
 perform set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated','session_id',gen_random_uuid())::text,true);
 if public.job_sync_access(b) is not null then raise exception 'invalid session allowed';end if;
 execute 'reset role';
 raise exception using errcode='P7777',message='rollback synthetic fixtures';
 exception when sqlstate 'P7777' then null; end;
end $test$;