'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {URL}=require('node:url');
const {parseConst,jstDate,normalizeUrl}=require('./job-link-audit.cjs');
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/株式会社|合同会社|有限会社|\b(?:inc|corp|corporation|ltd|co)\b|[\s・.,()（）'’\-]/g,'');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function endpoint(s){
 if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}$/.test(s.token))throw Error('bad board token');
 if(s.provider==='greenhouse')return 'https://boards-api.greenhouse.io/v1/boards/'+s.token+'/jobs?content=true';
 if(s.provider==='lever')return 'https://api.lever.co/v0/postings/'+s.token+'?mode=json';
 throw Error('unsupported provider');
}
function clean(s){return String(s||'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g,' ').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<\/?(?:p|br|li|div|h[1-6]|tr)\b[^>]*>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/[ \t]+/g,' ').slice(0,160000);}
function regions(location){
 const l=String(location||'').normalize('NFKC');
 const out=[];
 if(/愛知|名古屋|西尾|安城|刈谷|岡崎|豊田|\b(?:Aichi|Nagoya|Nishio|Anjo|Kariya|Okazaki|Toyota)\b/i.test(l))out.push('愛知');
 if(/東京|\bTokyo\b/i.test(l))out.push('東京');
 if(/大阪|\bOsaka\b/i.test(l))out.push('大阪');
 return out;
}
function role(title){
 const t=String(title||'');
 if(/イラスト|キャラクターデザイン|コンセプトアート|illustrat|concept artist|character artist/i.test(t))return 1;
 if(/2D|ゲームデザイナー|game designer|game artist|ゲームアート/i.test(t))return 2;
 if(/グラフィック|UI[/／]?UX|UIデザイナー|graphic design|visual design|UI designer|brand design/i.test(t))return 3;
 if(/3D|CGデザイナー|アニメーター|映像|VFX|Live2D|VTuber|art director|animator|rigging|artist|technical art/i.test(t))return 4;
 if(/デザイナー|DTP|Web制作|印刷|製版|商品企画|designer|print production/i.test(t))return 5;
 if(/CAD|機械設計|生産技術|mechanical design|design engineer|manufacturing engineer|production engineer/i.test(t))return 6;
 return 0;
}
function numericHints(body){
 const text=clean(body).normalize('NFKC');
 const monthly=text.match(/月給\s*[:：]?\s*([0-9,]+(?:\.[0-9]+)?)\s*(万円|円)/);
 const annual=text.match(/(?:年間休日|年休)\s*[:：]?\s*(\d{2,3})\s*日/);
 const overtime=text.match(/固定残業(?:代|時間)?[^\n]{0,45}?(\d{1,3})\s*時間/);
 const amount=monthly?Number(monthly[1].replace(/,/g,''))*(monthly[2]==='万円'?10000:1):null;
 const days=annual?Number(annual[1]):null,hours=overtime?Number(overtime[1]):null;
 return {monthlyJPY:amount>=10000&&amount<=10000000?amount:null,annualDays:days>=1&&days<=366?days:null,fixedOvertimeHours:hours>=1&&hours<=100?hours:null,experienceRequiredHint:/実務経験.{0,20}(?:必須|必要)|(?:minimum|at least)\s+\d+\s+years/i.test(text),inexperiencedHint:/未経験(?:可|歓迎|OK)|第二新卒歓迎/i.test(text),employmentHint:/正社員/.test(text)?'正社員という記載あり':null,bodyHash:hash(text),bodyCharacters:text.length};
}
function postings(s,payload){
 const items=s.provider==='greenhouse'?payload?.jobs:payload;
 if(!Array.isArray(items))throw Error('unexpected feed shape');
 return items.flatMap(j=>{
  const title=clean(s.provider==='greenhouse'?j.title:j.text).trim().slice(0,300);
  const location=s.provider==='greenhouse'?[j.location?.name,...(j.offices||[]).map(x=>x.location||x.name)].filter(Boolean).join(' / '):[j.categories?.location,...(j.categories?.allLocations||[])].filter(Boolean).join(' / ');
  const rs=regions(location),rank=role(title);if(!rs.length||!rank)return [];
  const url=normalizeUrl(s.provider==='greenhouse'?j.absolute_url:j.hostedUrl);if(!url||!j.id)return [];
  const body=s.provider==='greenhouse'?j.content:[j.descriptionPlain,j.description,j.additionalPlain,...(j.lists||[]).map(x=>x.content)].filter(Boolean).join('\n');
  return [{key:s.provider+':'+s.token+':'+String(j.id),company:s.company,title,location:clean(location).slice(0,300),regions:rs,rank,url,board:s.board,updatedAt:j.updated_at||null,employment:s.provider==='lever'?clean(j.categories?.commitment).slice(0,100):null,hints:numericHints(body),status:'needs_external_review'}];
 });
}
function canonicalUrl(raw){try{const u=new URL(raw);u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^gh_src$|^source$|^lever-source$/i.test(k))u.searchParams.delete(k);return u.href.replace(/\/$/,'')}catch{return ''}}
async function getJSON(s){
 const url=endpoint(s);
 for(let i=0;i<2;i++){
  try{
   const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(25000),headers:{Accept:'application/json','User-Agent':'JobResearchFeed/1.0'}});
   if([401,403,429,451].includes(r.status))return {status:'restricted',http:r.status};
   if(!r.ok){if(r.status>=500&&i===0){await wait(1000);continue}return {status:'http_error',http:r.status}}
   const reader=r.body.getReader();let size=0;const chunks=[];
   for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>12*1024*1024){await reader.cancel();throw Error('response limit')}chunks.push(Buffer.from(value))}
   return {status:'ok',payload:JSON.parse(Buffer.concat(chunks).toString('utf8'))};
  }catch{if(i===0){await wait(1000);continue}return {status:'unverified'}}
 }
}
async function collect(config,source,{read=getJSON,previous=null,today=jstDate()}={}){
 const seed=parseConst(source,'seed'),links=parseConst(source,'companyLinkIndex');
 const known=new Set(seed.map(r=>norm(r.name))),knownUrls=new Set(Object.values(links).map(x=>canonicalUrl(x.apply)).filter(Boolean));
 const records=[],candidates=[],existingReview=[],seen=new Set(),prior=new Map((previous?.candidates||[]).map(x=>[x.key,x]));
 // Providers are independent; one source at a time per provider. No retry of 429 or restricted access.
 await Promise.all(['greenhouse','lever'].map(async provider=>{
  for(const s of config.sources.filter(x=>x.provider===provider)){
   const start=Date.now();let response;
   try{response=await read(s)}catch{response={status:'unverified'}}
   let list=[];
   if(response.status==='ok'){try{list=postings(s,response.payload)}catch{response={status:'invalid_payload'}}}
   records.push({provider,token:s.token,company:s.company,status:response.status,http:response.http||null,elapsedMs:Date.now()-start,matching:list.length});
   for(const p of list){
    const u=canonicalUrl(p.url);if(seen.has(p.key)||seen.has(u))continue;seen.add(p.key);seen.add(u);
    const exists=knownUrls.has(u)||[s.company,...s.aliases||[]].some(a=>known.has(norm(a)));
    p.changed=prior.has(p.key)?prior.get(p.key).hints?.bodyHash!==p.hints.bodyHash:null;
    p.firstSeen=prior.get(p.key)?.firstSeen||today;p.lastSeen=today;
    if(exists)existingReview.push(p);else candidates.push(p);
   }
   if(read===getJSON)await wait(1100);
  }
 }));
 candidates.sort((a,b)=>a.rank-b.rank||Number(b.hints.inexperiencedHint)-Number(a.hints.inexperiencedHint)||a.company.localeCompare(b.company,'ja'));
 const queues={},assigned=new Set();
 for(const region of config.regions){
  const list=candidates.filter(p=>p.regions.includes(region)),companies=new Set();
  const first=[];
  for(const p of list){const k=norm(p.company);if(assigned.has(k)||companies.has(k))continue;companies.add(k);assigned.add(k);first.push(p.key);if(first.length>=config.targetPerRegion)break}
  queues[region]={target:config.targetPerRegion,candidateJobs:list.length,distinctCompanies:new Set(list.map(p=>norm(p.company))).size,firstPass:first,shortfall:Math.max(0,config.targetPerRegion-first.length),manualSearchQueries:config.queryTemplates.map(q=>region+' '+q)};
 }
 return {date:today,sourceSha256:hash(source),registered:seed.length,sourceResults:records,candidates,existingReview,queues,counts:{sources:records.length,sourcesOK:records.filter(x=>x.status==='ok').length,candidateJobs:candidates.length,distinctNewCompanyNames:new Set(candidates.map(p=>norm(p.company))).size,existingReview:existingReview.length},limitations:'Published feed results are candidates only. Company identity, exact region, qualifications, salary and active status require independent review. No new jobs are registered automatically. No full text or personal state is saved. Coverage limited to configured public APIs; broader searches require GPT public web search.'};
}
async function main(){
 const config=JSON.parse(fs.readFileSync('config/job-discovery-sources.json','utf8')),source=fs.readFileSync('site/app.js','utf8'),out='reports/job-discovery-latest.json';let previous=null;try{previous=JSON.parse(fs.readFileSync(out,'utf8'))}catch{}
 const result=await collect(config,source,{previous});fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({counts:result.counts,queues:result.queues,sourceResults:result.sourceResults},null,2));
}
module.exports={norm,endpoint,regions,role,numericHints,postings,canonicalUrl,collect};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
