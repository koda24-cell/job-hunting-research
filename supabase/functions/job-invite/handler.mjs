// Pure, dependency-injected handler; no secrets or recipient details in responses/logs.
const ORIGIN='https://koda24-cell.github.io';
const REDIRECT='https://koda24-cell.github.io/job-hunting-research/site/reset-password.html';
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'};
const response=(status,code)=>new Response(JSON.stringify({code}),{status,headers:cors});
export function makeInviteHandler(deps){
 return async req=>{
  if(req.headers.get('origin')&&req.headers.get('origin')!==ORIGIN)return response(403,'origin_denied');
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST')return response(405,'method_denied');
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth)||auth.length>12000)return response(401,'unauthorized');
  try{
   const reader=req.body?.getReader();if(!reader)return response(400,'invalid_input');
   let size=0;const chunks=[];
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024){await reader.cancel();return response(413,'invalid_input')}chunks.push(value)}
   const buf=new Uint8Array(size);let off=0;for(const c of chunks){buf.set(c,off);off+=c.length}
   let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buf))}catch{return response(400,'invalid_input')}
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['email','owner'].includes(k))||typeof body.email!=='string'||typeof body.owner!=='string')return response(400,'invalid_input');
   const email=body.email.trim().toLowerCase();
   if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/[\u0000-\u001f\u007f]/.test(email))return response(400,'invalid_input');
   const user=await deps.user(auth.slice(7));
   if(!user||user.id!==body.owner)return response(401,'unauthorized');
   const permit=await deps.reserve(auth.slice(7),user.id,email);
   if(permit==='denied')return response(403,'admin_required');
   if(permit==='capacity')return response(409,'capacity');
   if(permit==='rate_limited')return response(429,'rate_limited');
   if(permit==='already_member')return response(200,'already_member');
   if(permit==='already_registered')return response(200,'already_registered');
   if(permit!=='send')return response(503,'reservation_failed');
   const sent=await deps.send(email,REDIRECT);
   if(sent==='sent')return response(200,'mail_accepted');
   if(sent==='smtp_restricted')return response(503,'smtp_restricted');
   if(sent==='rate_limited')return response(429,'mail_rate_limited');
   if(sent==='already_registered')return response(409,'mail_already_registered');
   return response(503,'mail_failed');
  }catch{return response(503,'service_unavailable')}
 };
}
