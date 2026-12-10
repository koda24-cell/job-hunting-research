'use strict';
// Read-only inventory and public HTTP link audit. No job status is inferred from HTTP alone.
const fs=require('node:fs');
const dns=require('node:dns').promises;
const https=require('node:https');
const crypto=require('node:crypto');
const net=require('node:net');
const {URL}=require('node:url');
const path=require('node:path');
function parseConst(source,name){
  const m=source.match(new RegExp('^const '+name+'=(.*);\\s*$','m'));
  if(!m)throw Error('missing '+name);
  return JSON.parse(m[1]);
}
function jstDate(now=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)}
function deadline(notes){
  const dates=[];
  for(const m of String(notes||'').matchAll(/^\s*(?:掲載(?:・紹介)?予定期限|掲載期限|紹介期限|応募期限)\s*[:：]\s*(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?\s*$/gm)){
    const [y,mo,d]=m.slice(1).map(Number),dt=new Date(Date.UTC(y,mo-1,d));
    if(y>=2000&&dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d)dates.push(dt.toISOString().slice(0,10));
  }
  return dates.sort().at(-1)||null;
}
function normalizeUrl(value){
  if(typeof value!=='string'||value.length>2048)return null;
  try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||net.isIP(u.hostname.replace(/^\[|\]$/g,''))||!u.hostname.includes('.')||/\.(?:local|internal|localhost|test|invalid|example)$/i.test(u.hostname))return null;u.hash='';return u.href}catch{return null}
}
function buildInventory(source,today=jstDate()){
  const seed=parseConst(source,'seed'),links=parseConst(source,'companyLinkIndex');
  if(!Array.isArray(seed)||new Set(seed.map(x=>x.id)).size!==seed.length)throw Error('duplicate or invalid IDs');
  const rows=seed.map(r=>{
    const link=links[r.id]||{},same=String(link.name||'').normalize('NFKC')===String(r.name||'').normalize('NFKC');
    let due=deadline(r.notes);
    // Match the legacy deadline formats already recognized by the site.
    if(!due&&/製版・印刷オペレーター/.test(r.job||'')){const m=String(r.notes||'').match(/旧求人掲載期限(\d{4})\/(\d{1,2})\/(\d{1,2})、継続不明/);if(m)due=deadline('掲載予定期限：'+m.slice(1).join('/'))}
    if(!due&&/機械設計（2D\/3DCAD）/.test(r.job||'')){const m=String(r.notes||'').match(/【(\d{4})\/\d{1,2}\/\d{1,2} 再検査】掲載予定終了(\d{1,2})\/(\d{1,2})（本日）/);if(m)due=deadline('掲載予定期限：'+m.slice(1).join('/'))}
    const closed=/(?:募集終了|掲載終了|募集停止|受付終了)[）)\s]*$/.test(r.job||'')||same&&/(?:募集終了|掲載終了|募集停止|受付終了)[）)\s]*$/.test(link.label||'')||/^\s*募集状況\s*[:：]\s*(?:募集終了|掲載終了|募集停止|受付終了|応募終了)\s*$/m.test(r.notes||'');
    const legacyClosed=/製品デザイン補助・パッケージ作図/.test(r.job||'')&&/旧安城デザイン補助求人は掲載終了/.test(r.notes||'');
    const fields=['job','address','salary','benefits','hours','requirements','work'];
    const missing=fields.filter(k=>!r[k]||/^(?:未確認|不明|詳細(?:未確認|要確認)|個別給与未確認)[。.]?$/.test(r[k]));
    if(r.monthly==null)missing.push('monthly');if(r.days==null)missing.push('days');
    const apply=same?normalizeUrl(link.apply):null,official=same?normalizeUrl(link.official):null;
    return {id:r.id,regions:r.regions||[],deadline:due,statusHint:closed||legacyClosed?'recorded_closed':due&&due<today?'deadline_elapsed':due===today?'deadline_today':'unknown',apply,official,linkNameMismatch:!!links[r.id]&&!same,missing};
  });
  return rows;
}
function publicIPv4(ip){
  if(net.isIP(ip)!==4)return false;
  const [a,b,c]=ip.split('.').map(Number);
  return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a===100&&b>=64&&b<=127||a===192&&b===0||a===192&&b===88&&c===99||a===198&&(b===18||b===19)||a===198&&b===51&&c===100||a===203&&b===0&&c===113);
}
function classify(code){
  if(code>=200&&code<300)return 'reachable_http';
  if(code===404||code===410)return 'not_found_review';
  if([401,403,429,451].includes(code))return 'restricted_review';
  return 'http_review';
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const hostQueue=new Map();
async function perHost(host,fn){
  const prior=hostQueue.get(host)||Promise.resolve();
  let unlock;const next=new Promise(r=>{unlock=r});hostQueue.set(host,next);
  await prior;try{return await fn()}finally{await pause(600);unlock();if(hostQueue.get(host)===next)hostQueue.delete(host)}
}
async function requestOnce(url){
  const u=new URL(url);
  // Resolve and pin a public IPv4 address; do not send credentials, cookies or custom headers from source data.
  const ips=await Promise.race([dns.resolve4(u.hostname),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('dns timeout')),6000);t.unref()})]);
  const ip=ips.find(publicIPv4);if(!ip||ips.some(x=>!publicIPv4(x)))throw Error('nonpublic destination');
  return new Promise((resolve,reject)=>{
    let settled=false,req,timer;
    const finish=(err,result)=>{if(settled)return;settled=true;clearTimeout(timer);if(err)reject(err);else resolve(result)};
    req=https.request(u,{method:'GET',family:4,agent:false,lookup:(_host,opts,cb)=>{if(opts&&opts.all)cb(null,[{address:ip,family:4}]);else cb(null,ip,4)},headers:{'User-Agent':'JobResearchLinkAudit/1.0 (public URL validation)','Accept':'text/html,application/xhtml+xml,*/*;q=0.1','Accept-Encoding':'identity','Range':'bytes=0-65535'}},res=>{
      const code=res.statusCode||0,loc=res.headers.location;
      if(code<200||code>=300){finish(null,{code,loc});res.destroy();return}
      const hash=crypto.createHash('sha256');let size=0;
      res.on('data',chunk=>{const part=chunk.subarray(0,Math.max(0,65536-size));hash.update(part);size+=part.length;if(size>=65536){finish(null,{code,hash:hash.digest('hex')});res.destroy()}});
      res.on('end',()=>{if(!settled)finish(null,{code,hash:hash.digest('hex')})});
      res.on('error',e=>finish(e));
    });
    timer=setTimeout(()=>{finish(Error('timeout'));req.destroy()},10000);
    req.on('error',e=>finish(e));req.end();
  });
}
async function inspect(raw,request=requestOnce){
  let url=normalizeUrl(raw);if(!url)return {status:'invalid_url'};
  const seen=new Set();
  try{for(let i=0;i<=4;i++){
    if(seen.has(url))return {status:'redirect_loop_review'};seen.add(url);
    const r=await perHost(new URL(url).hostname,()=>request(url));
    if([301,302,303,307,308].includes(r.code)&&r.loc){
      const next=normalizeUrl(new URL(r.loc,url).href);if(!next)return {status:'redirect_restricted_review',code:r.code};url=next;continue;
    }
    return {status:classify(r.code),code:r.code,finalUrl:url,redirected:seen.size>1,bodyPrefixHash:r.hash||null};
  }return {status:'redirect_limit_review'}}catch{return {status:'network_unverified'}}
}
async function audit(source,{today=jstDate(),request=requestOnce,previous=null}={}){
  const rows=buildInventory(source,today),urls=[...new Set(rows.flatMap(r=>[r.apply,r.official]).filter(Boolean))];
  const results={};let cursor=0;
  await Promise.all(Array.from({length:8},async()=>{while(cursor<urls.length){const u=urls[cursor++];results[u]=await inspect(u,request)}}));
  const old=previous?.links||{};
  for(const [url,r] of Object.entries(results))r.changed=!!(r.bodyPrefixHash&&old[url]?.bodyPrefixHash&&r.bodyPrefixHash!==old[url].bodyPrefixHash);
  const tasks=rows.map(r=>{
    const applyStatus=r.apply?results[r.apply].status:'missing_url',officialStatus=r.official?results[r.official].status:'missing_url';
    const changed=!!(results[r.apply]?.changed||results[r.official]?.changed);
    let priority=(r.statusHint!=='unknown'?30:0)+(applyStatus!=='reachable_http'?30:0)+(officialStatus!=='reachable_http'?10:0)+(changed?15:0)+r.missing.length*3;
    return {...r,applyStatus,officialStatus,changed,priority};
  }).sort((a,b)=>b.priority-a.priority||a.id-b.id);
  const linkCounts={};for(const r of Object.values(results))linkCounts[r.status]=(linkCounts[r.status]||0)+1;
  return {date:today,sourceSha256:crypto.createHash('sha256').update(source).digest('hex'),counts:{registered:rows.length,inventoryChecked:rows.length,uniqueUrls:urls.length,attemptedUrls:Object.keys(results).length,missingApply:rows.filter(r=>!r.apply).length,missingOfficial:rows.filter(r=>!r.official).length,linkCounts,deadlineElapsed:rows.filter(r=>r.statusHint==='deadline_elapsed').length,recordedClosed:rows.filter(r=>r.statusHint==='recorded_closed').length},limitations:'HTTP reachability/hash changes are not vacancy availability or semantic verification. Missing fields and deadlines are conservative inventory hints. No personal state is read or changed.',queue:tasks,links:results};
}
async function main(){
  const input=process.argv[2]||'site/app.js',out=process.argv[3]||'reports/job-audit-latest.json';
  const source=fs.readFileSync(input,'utf8');let previous=null;try{previous=JSON.parse(fs.readFileSync(out,'utf8'))}catch{}
  const result=await audit(source,{previous});fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result.counts,null,2));
}
module.exports={parseConst,jstDate,deadline,normalizeUrl,buildInventory,publicIPv4,classify,inspect,audit};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
