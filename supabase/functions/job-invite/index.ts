import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { makeInviteHandler } from './handler.mjs';
const url=Deno.env.get('SUPABASE_URL')||'';
const publicKey=Deno.env.get('SUPABASE_ANON_KEY')||'';
const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
if(!url||!publicKey||!secret)throw new Error('Missing server configuration');
const publicClient=createClient(url,publicKey,options);
// The privileged client is never given a browser token or returned to the caller.
const adminClient=createClient(url,secret,options);
Deno.serve(makeInviteHandler({
 async user(token){
  const {data,error}=await publicClient.auth.getUser(token);
  return error?null:data.user;
 },
 async reserve(token,owner,email){
  const caller=createClient(url,publicKey,{...options,global:{headers:{Authorization:'Bearer '+token}}});
  const {data,error}=await caller.rpc('job_sync_invite_reserve',{p_owner:owner,p_email:email});
  if(error){if(error.code==='42501')return 'denied';if(error.message==='invitation capacity reached')return 'capacity';return 'failed'}
  return data;
 },
 async send(email,redirectTo){
  const {error}=await adminClient.auth.admin.inviteUserByEmail(email,{redirectTo});
  if(!error)return 'sent';
  const code=error.code||'',message=(error.message||'').toLowerCase();
  if(error.status===429||code==='over_email_send_rate_limit'||code==='over_request_rate_limit')return 'rate_limited';
  if(code==='email_address_not_authorized'||message.includes('email address not authorized')||message.includes('email address not allowed'))return 'smtp_restricted';
  if(code==='email_exists'||code==='user_already_exists')return 'already_registered';
  return 'failed';
 }
}));
