import assert from 'node:assert/strict';
import {makeInviteHandler} from '../supabase/functions/job-invite/handler.mjs';
const origin='https://koda24-cell.github.io',url='https://example.invalid/invite',owner='00000000-0000-4000-8000-000000000001';
const body={email:' Invite@Example.invalid ',owner};
let permits=0,sends=0,users=0,allowed='send',delivery='sent',validUser=true;
const fn=makeInviteHandler({user:async token=>{users++;assert.equal(token,'a.b.c');return validUser?{id:owner}:null},reserve:async(token,id,email)=>{permits++;assert.equal(token,'a.b.c');assert.equal(id,owner);assert.equal(email,'invite@example.invalid');return allowed},send:async(email,redirect)=>{sends++;assert.equal(email,'invite@example.invalid');assert.equal(redirect,origin+'/job-hunting-research/site/reset-password.html');return delivery}});
function req(value=body,{method='POST',authorization='Bearer a.b.c',from=origin,raw}={}){
 return new Request(url,{method,headers:{authorization,origin:from,'content-type':'application/json'},...(method==='POST'?{body:raw??JSON.stringify(value)}:{})})
}
async function expect(request,status,code){const r=await fn(request);assert.equal(r.status,status);assert.equal(r.headers.get('cache-control'),'no-store');if(code)assert.deepEqual(await r.json(),{code});return r}
await expect(req(body,{method:'OPTIONS'}),204);
await expect(req(body,{method:'GET'}),405,'method_denied');
await expect(req(body,{from:'https://evil.invalid'}),403,'origin_denied');
await expect(req(body,{authorization:''}),401,'unauthorized');
await expect(req({...body,redirectTo:'https://evil.invalid'}),400,'invalid_input');
await expect(req({...body,email:'invalid'}),400,'invalid_input');
await expect(req(body,{raw:'x'.repeat(1025)}),413,'invalid_input');
await expect(req(body,{raw:'{'}),400,'invalid_input');
assert.equal(users,0);assert.equal(sends,0);
validUser=false;await expect(req(),401,'unauthorized');validUser=true;
await expect(req({...body,owner:'wrong'}),401,'unauthorized');assert.equal(permits,0);
allowed='denied';await expect(req(),403,'admin_required');
allowed='capacity';await expect(req(),409,'capacity');
allowed='rate_limited';await expect(req(),429,'rate_limited');
allowed='already_member';await expect(req(),200,'already_member');
allowed='already_registered';await expect(req(),200,'already_registered');
allowed='unexpected';await expect(req(),503,'reservation_failed');assert.equal(sends,0);
allowed='send';delivery='smtp_restricted';await expect(req(),503,'smtp_restricted');
delivery='rate_limited';await expect(req(),429,'mail_rate_limited');
delivery='already_registered';await expect(req(),409,'mail_already_registered');
delivery='failed';await expect(req(),503,'mail_failed');
delivery='sent';await expect(req(),200,'mail_accepted');assert.equal(sends,5);
const crash=makeInviteHandler({user:async()=>{throw Error('private token or recipient must not be exposed')}});
const cr=await crash(req());assert.deepEqual(await cr.json(),{code:'service_unavailable'});
console.log('22 invitation endpoint scenarios passed (mock email provider; no email sent)');
