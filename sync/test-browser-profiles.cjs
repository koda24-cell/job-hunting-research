// Real Chromium, synthetic auth and snapshots only. Never contact a live account.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),dir=fs.mkdtempSync(path.join(os.tmpdir(),'job-profile-browser-'));
const chrome=cp.spawn('google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const fixture="(()=>{\n const A='00000000-0000-4000-8000-000000000001', B='00000000-0000-4000-8000-000000000002';\n const project='https://wxzucdupqyiyhxnvyfdb.supabase.co', snap=(id,memo)=>({version:2,data:[{id,name:'synthetic '+memo}],state:{[id]:{memo}},savedSearches:[],decisionHistory:[]});\n const guest='job-notebook:profiles:v1:'+encodeURIComponent('guest')+':data';\n if(!localStorage.getItem(guest))localStorage.setItem(guest,JSON.stringify(snap(9001,'guest-only')));\n localStorage.setItem('job-judgment-v2',JSON.stringify(snap(9002,'owner-only')));\n localStorage.setItem('job-sync-v1-meta',JSON.stringify({owner:project+'|'+A,revision:6,hash:'fixture'}));\n let current=null,callback=null;const cloud=new Map();window.__savedB=false;window.__savedOwner=false;window.confirm=()=>true;\n const session=()=>current?{user:{id:current}}:null;\n window.__switch=name=>{current=name==='A'?A:name==='B'?B:null;callback?.(current?'SIGNED_IN':'SIGNED_OUT',session());};\n const auth={onAuthStateChange:fn=>{callback=fn},getSession:async()=>({data:{session:session()},error:null}),getUser:async()=>({data:{user:current?{id:current}:null},error:null}),signOut:async()=>{window.__switch(null);return {error:null}},signInWithPassword:async()=>({data:{session:session()},error:null})};\n const rpc=async(name,args)=>{\n  if(args.p_owner!==current)return {data:null,error:{message:'scope mismatch'}};\n  if(name==='job_sync_access')return {data:current===A?'admin':'member',error:null};\n  if(name==='job_sync_save_scoped'){if(current===B){cloud.set(B,{revision:1,updated_at:new Date().toISOString(),payload:args.p_payload});window.__savedB=true}else window.__savedOwner=true;return {data:1,error:null}}\n  return {error:{message:'unexpected rpc'}};\n };\n const from=table=>{let id=null;const chain={select(){return chain},eq(k,v){if(k==='user_id')id=v;return chain},maybeSingle:async()=>({data:id===current&&table==='job_sync_current'?cloud.get(id)||null:null,error:null}),order(){return chain},limit(){return chain},then(resolve){return Promise.resolve({data:[],error:null}).then(resolve)}};return chain};\n window.supabase={createClient:()=>({auth,rpc,from})};\n const append=Element.prototype.append;Element.prototype.append=function(...args){if(args.length===1&&args[0] instanceof HTMLScriptElement&&args[0].src.includes('cdn.jsdelivr.net/npm/@supabase/')){queueMicrotask(()=>args[0].onload?.());return}return append.apply(this,args)};\n})();";
async function main(){
 const appRevision=cp.execFileSync('git',['hash-object','site/app.js'],{encoding:'utf8'}).trim();
 const index=fs.readFileSync('site/index.html','utf8');
 assert(index.includes('./app.js?v='+appRevision+'"'),'Refresh app.js cache key in site/index.html after each job data change');

 let port;for(let i=0;i<100;i++){try{port=Number(fs.readFileSync(path.join(dir,'DevToolsActivePort'),'utf8').split('\n')[0]);if(port)break}catch{}await sleep(100)}
 assert(port,'Chrome debug port');const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const ws=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});let seq=0;const pending=new Map();
 ws.onmessage=e=>{const v=JSON.parse(e.data);if(v.id&&pending.has(v.id)){const {resolve,reject}=pending.get(v.id);pending.delete(v.id);v.error?reject(Error(v.error.message)):resolve(v.result)}};
 const cmd=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const ev=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text+' '+(r.exceptionDetails.exception?.description||''));return r.result.value};
 async function until(expression){for(let i=0;i<150;i++){try{if(await ev(expression))return}catch{}await sleep(100)}throw Error('Timed out: '+expression+' | '+await ev('document.body?.innerText?.slice(0,800)'))}
 const btn=label=>'Array.from(document.querySelectorAll("button")).find(b=>b.textContent==='+JSON.stringify(label)+')';
 const click=label=>ev(btn(label)+'.click()');
 const mainOpen='!document.querySelector("main").hidden';
 const curtainOpen='document.getElementById("atlasCurtain").open';
 const introOpen='document.getElementById("careerIntro").open';
 async function navigateAtlas(id,target,sample=''){
  if(sample){
   await ev(`(()=>{const curtain=document.getElementById('atlasCurtain');window.__atlasFrameIntervals=[];document.getElementById(${JSON.stringify(id)}).click();let last=null;const tick=t=>{if(last!==null)window.__atlasFrameIntervals.push(t-last);last=t;if(curtain.open)requestAnimationFrame(tick)};requestAnimationFrame(tick)})()`);
  }else await ev('document.getElementById('+JSON.stringify(id)+').click()');
  assert.equal(await ev(curtainOpen),true,'cinematic curtain opens');
  assert.equal(await ev('getComputedStyle(document.querySelector("#atlasCurtain .atlas-sheet")).clipPath'),'none','no animated clipping');
  assert.equal(await ev('getComputedStyle(document.querySelector("#atlasCurtain .atlas-sheet")).willChange'),'transform','compositor hint');
  assert.equal(await ev('document.documentElement.classList.contains("atlas-moving")'),true,'background motion paused');
  await ev('document.getElementById('+JSON.stringify(id)+').click()'); // repeated click must not restart the transition
  await until('!'+curtainOpen+' && new URL(location.href).searchParams.get("view")==='+JSON.stringify(target));
  assert.equal(await ev(introOpen),target==='home','correct destination after transition');
  assert.equal(await ev('document.documentElement.classList.contains("atlas-moving")'),false,'transition state cleared');
  if(sample){
   const frames=await ev('window.__atlasFrameIntervals.slice()');
   assert(frames.length>=3,'animation sampled across multiple frames');
   const sorted=frames.slice().sort((a,b)=>a-b);
   console.log('Atlas '+sample+' frame sample: '+frames.length+' intervals, median '+sorted[Math.floor(sorted.length/2)].toFixed(1)+' ms, p95 '+sorted[Math.floor((sorted.length-1)*.95)].toFixed(1)+' ms, max '+Math.max(...frames).toFixed(1)+' ms (CI environment, not a device FPS guarantee)');
  }
 }
 const has=id=>'payload().data.some(r=>r.id==='+id+')';
 const state=async(id,expected)=>assert.equal(await ev(has(id)),expected,'row '+id);
 await cmd('Page.enable');await cmd('Runtime.enable');
 await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 await cmd('Page.addScriptToEvaluateOnNewDocument',{source:fixture});
 await cmd('Page.addScriptToEvaluateOnNewDocument',{source:"(()=>{window.__journeyShots={};new MutationObserver(records=>{for(const r of records){const e=r.target;if(r.type!=='attributes'||r.attributeName!=='data-phase'||!e.classList?.contains('atlas-journey'))continue;const phase=e.dataset.phase;if(!['bird','line','city','reveal'].includes(phase)||window.__journeyShots[phase])continue;const c=e.querySelector('canvas');if(!c?.width)continue;const small=document.createElement('canvas');small.width=32;small.height=24;const ctx=small.getContext('2d');ctx.drawImage(c,0,0,32,24);let hash=2166136261;for(const v of ctx.getImageData(0,0,32,24).data)hash=Math.imul(hash^v,16777619);window.__journeyShots[phase]=hash>>>0}}).observe(document,{subtree:true,attributes:true,attributeFilter:['data-phase']})})()"});
 await cmd('Page.navigate',{url:'http://127.0.0.1:8765/site/?local=1'});
 await until(mainOpen+' && document.body.textContent.includes("ゲストモード｜このブラウザだけに保存")');
 assert.equal(await ev('document.getElementById("careerIntro").open'),true,'guest introduction shown');
 assert.equal(await ev('document.getElementById("atlasGuest").disabled'),false,'guest available only after scope is ready');
 await until('document.querySelector(".atlas-journey").dataset.phase==="done"');
 const shots=await ev('window.__journeyShots');
 for(const phase of ['bird','line','city','reveal'])assert(shots[phase],'rendered opening phase '+phase);
 assert(new Set(Object.values(shots)).size>=3,'distinct rendered opening frames');
 assert.equal(await ev('document.querySelector(".atlas-journey").hidden'),true,'opening clears itself');
 assert.equal(await ev('document.querySelector(".atlas-body").inert'),false,'home controls restored');
 console.log('Atlas opening: bird flight, route, city and reveal frames verified.');
 await until('document.querySelector(".atlas-water").dataset.state==="idle"');
 assert.equal(await ev('document.querySelectorAll(".atlas-ripple").length'),0,'no circle elements');
 assert.equal(await ev('document.getElementById("careerIntro").classList.contains("atlas-water-ready")'),true,'real scene texture is visible');
 // Read the actual WebGL framebuffer immediately after each draw, before the browser
 // discards it. Other decorative layers and screenshot encoding cannot affect this test.
 await ev(`(()=>{
  const proto=WebGLRenderingContext.prototype,draw=proto.drawArrays;
  window.__waterFrameHashes=[];window.__captureWater=true;
  const bytes=new Uint8Array(128*128*4);
  proto.drawArrays=function(...args){
   const result=draw.apply(this,args);
   if(window.__captureWater&&this.canvas.classList.contains('atlas-water')){
    const c=this.canvas,w=this.drawingBufferWidth,h=this.drawingBufferHeight;
    const x=Math.max(0,Math.min(w-128,Math.round(470*w/c.clientWidth)-64));
    const y=Math.max(0,Math.min(h-128,h-Math.round(220*h/c.clientHeight)-64));
    this.readPixels(x,y,128,128,this.RGBA,this.UNSIGNED_BYTE,bytes);
    let hash=2166136261;
    for(let i=0;i<bytes.length;i++)hash=Math.imul(hash^bytes[i],16777619);
    window.__waterFrameHashes.push(hash>>>0);
   }
   return result;
  };
  globalThis.AtlasWater.clear();
 })()`);
 assert.equal(await ev('window.__waterFrameHashes.length'),1,'baseline framebuffer captured');
 await ev('document.getElementById("careerIntro").dispatchEvent(new PointerEvent("pointermove",{pointerType:"mouse",clientX:430,clientY:220}))');
 assert.equal(await ev('document.querySelector(".atlas-water").dataset.state'),'refracting','pointer movement starts shader');
 await until('document.querySelector(".atlas-water").dataset.state==="idle"');
 const waterFrames=await ev('window.__captureWater=false;window.__waterFrameHashes.slice()');
 assert(waterFrames.length>=3,'multiple actual WebGL frames captured');
 assert(waterFrames.slice(1,-1).some(v=>v!==waterFrames[0]),'refraction changes rendered background pixels');
 assert.equal(waterFrames.at(-1),waterFrames[0],'natural wave completion restores identical background pixels');
 console.log('WebGL refraction verified: baseline, distorted and naturally restored framebuffer pixels.');
 await ev('document.getElementById("careerIntro").dispatchEvent(new PointerEvent("pointerdown",{pointerType:"touch",clientX:260,clientY:200}))');
 assert.equal(await ev('document.querySelector(".atlas-water").dataset.state'),'refracting','touch activates shader');
 await until('document.querySelector(".atlas-water").dataset.state==="idle"');
 await navigateAtlas('atlasStart','jobs','desktop jobs');
 assert(await ev("estimatedNet(28.6,'東京')>22 && estimatedNet(28.6,'東京')<24"),'2026 monthly take-home range');
 assert(await ev("salaryWithNet(seed.find(r=>r.id===305)).includes('現行保証なし')"),'Konami reference salary is not a confirmed salary');
 assert(await ev("!salaryWithNet(seed.find(r=>r.id===310)).includes('移住収支')"),'No relocation budget in salary cell');
 assert(await ev("salaryWithNet(seed.find(r=>r.id===311)).includes('29.6')"),'Crico net range shown');

 // Regression: new public jobs merge into an older locally saved profile,
 // remain visible under the verified filter, and retain personal records.
 const latestIds=Array.from({length:13},(_,i)=>336+i);
 for(const id of latestIds)await state(id,true);
 await state(9001,true);
 const search=await ev(`(()=>{const q=document.getElementById('q'),fresh=document.getElementById('onlyFresh');q.value='ディンプス';fresh.checked=true;render();const ids=matchingRows().map(r=>r.id),visible=document.querySelector('main').innerText.includes('ディンプス');document.getElementById('reset').click();return {ids,visible}})()`);
 assert(search.ids.includes(343)&&search.ids.includes(344)&&search.ids.includes(345),'newly verified Dimps rows are not hidden');
 assert(search.visible,'new jobs are rendered in the jobs view');
 console.log('New public jobs merged into older local profile; verified filter and visible table passed.');
 // The two reported stale snapshot sizes must gain every baseline ID without replacing personal data.
 const recovery=await ev(`(()=>{
  const original=copy(payload()), results=[];
  try{
   for(const n of [622,700]){
    const old=seed.slice(0,n).map(cleanRow),first=old[0].id,st=Object.fromEntries(old.map(r=>[r.id,cleanState({})]));
    st[first]=cleanState({rating:'△',decision:'候補',progress:'書類選考中',memo:'synthetic keep',appliedDate:'2026-12-01'});
    const expected=JSON.stringify(st[first]);restore({version:2,data:old,state:st,savedSearches:[{name:'test',filters:{}}],decisionHistory:[{id:first,name:old[0].name,before:'未判断',after:'候補'}]});mergeBaseline();
    results.push({input:n,count:data.length,allIds:seed.every(r=>data.some(x=>x.id===r.id&&x.name===r.name)),preserved:JSON.stringify(state[first])===expected,searches:savedSearches.length,history:decisionHistory.length});
   }
  }finally{restore(original);mergeBaseline();render()}
  return results
 })()`);
 for(const item of recovery){assert.equal(item.count,JSON.parse(fs.readFileSync("site/app.js","utf8").match(/const seed=(\[[^\n]+\]);/)[1]).length,'baseline recovery from '+item.input);assert(item.allIds&&item.preserved,'all official rows and personal state kept');assert.equal(item.searches,1);assert.equal(item.history,1)}
 const latestSearch=await ev(`(()=>{const q=document.getElementById('q'),results=[];for(const id of [722,728,729,726,674]){const item=seed.find(r=>r.id===id);q.value=item.name;render();const hit=matchingRows().some(r=>r.id===id),text=document.querySelector('main').innerText;results.push({id,hit,classified:id===726?text.includes('雇用判定：未分類'):id===674?text.includes('雇用判定：▲▲'):text.includes('生活判定：')})}document.getElementById('reset').click();return results})()`);
 for(const r of latestSearch)assert(r.hit&&r.classified,'latest search and classification '+r.id);
 console.log('622/700 synthetic snapshots restored to current baseline; IDs 722/728/729, mixed and excluded employment, personal decision and history verified.');


 assert.equal(await ev('document.getElementById("careerIntro").open'),false,'start opens existing account panel');
 assert.equal(await ev('Array.from(document.querySelectorAll("details")).find(d=>d.querySelector("summary")?.textContent.includes("アカウント・端末間同期")).open'),true);
 assert.equal(await ev('new URL(location.href).searchParams.get("view")'),'jobs');
 await cmd('Page.reload',{ignoreCache:true});
 await until(mainOpen+' && document.body.textContent.includes("ゲストモード｜このブラウザだけに保存")');
 assert.equal(await ev('document.getElementById("careerIntro").open'),false,'guest reload stays on jobs');
 assert.equal(await ev('document.getElementById("careerIntro").classList.contains("atlas-first-opening")'),false,'no opening on jobs reload');
 assert.equal(await ev('document.querySelector(".atlas-journey").hidden'),true,'no cinematic on jobs reload');
 assert.equal(await ev('document.getElementById("careerIntro").classList.contains("atlas-stage-active")'),false,'no stage on jobs reload');
 assert.equal(await ev('document.getElementById("careerIntro").classList.contains("atlas-water-ready")'),false,'no water on jobs');
 await navigateAtlas('atlasHome','home');
 assert.equal(await ev('document.getElementById("careerIntro").open'),true,'home button opens intro');
 assert.equal(await ev('document.getElementById("careerIntro").classList.contains("atlas-stage-active")'),true,'stage replay after returning home');
 assert.equal(await ev('new URL(location.href).searchParams.get("view")'),'home');
 await cmd('Page.reload',{ignoreCache:true});
 await until(mainOpen+' && document.body.textContent.includes("ゲストモード｜このブラウザだけに保存")');
 assert.equal(await ev('document.getElementById("careerIntro").open'),true,'explicit home survives reload');
 assert.equal(await ev('document.getElementById("careerIntro").classList.contains("atlas-first-opening")'),true,'explicit home reload plays opening');
 await ev('document.querySelector(".atlas-journey-skip").click()');
 assert.equal(await ev('document.querySelector(".atlas-journey").dataset.phase'),'skipped','skip reveals home');
 assert.equal(await ev('document.querySelector(".atlas-body").inert'),false,'skip restores home controls');
 await navigateAtlas('atlasGuest','jobs');
 assert.equal(await ev('document.getElementById("careerIntro").open'),false,'guest dismisses intro');
 assert.equal(await ev('new URL(location.href).searchParams.get("view")'),'jobs');
 await state(9001,true);await state(9002,false);
 assert.equal(await ev('payload().data.every(r=>Object.hasOwn(payload().state,r.id))'),true);
 // Deliberate guest UI edits stay in this browser's guest profile; no cloud write.
 await ev(`(()=>{const q=document.getElementById('q');q.value='アビリブ';render();const s=document.querySelector('select[aria-label="アビリブの評価を変更"]');s.value='△';s.dispatchEvent(new Event('change'));})()`);
 await ev(`(()=>{const row=Array.from(document.querySelectorAll('#tbody tr')).find(r=>r.querySelector('.name')?.textContent==='アビリブ');row.querySelector('.personal-edit-btn').click();const d=document.getElementById('dialogbody');d.querySelector('textarea').value='synthetic guest edit';d.querySelector('.primary').click()})()`);
 assert.equal(await ev('payload().state[1].rating'),'△');assert.equal(await ev('payload().state[1].memo'),'synthetic guest edit');
 assert.equal(await ev('window.__savedOwner||window.__savedB'),false);
 await cmd('Page.reload',{ignoreCache:true});await until(mainOpen+' && document.body.textContent.includes("ゲストモード｜このブラウザだけに保存")');
 assert.equal(await ev('payload().state[1].memo'),'synthetic guest edit');
 console.log('Guest UI rating and memo: reload retained on guest profile, no cloud write.');
 await ev('__switch("A")');await until(mainOpen+' && document.body.textContent.includes("管理者アカウント｜個別保存")');
 assert.equal(await ev('document.getElementById("careerIntro").open'),false,'account stays on jobs');assert.equal(await ev('payload().state[1].memo'),'');assert.equal(await ev('payload().state[1].rating'),'未記入');
 await navigateAtlas('atlasHome','home');
 assert.equal(await ev('document.getElementById("careerIntro").open'),true,'signed-in home opens');
 assert.equal(await ev('document.getElementById("atlasGuest").hidden'),true,'guest entry hidden while logged in');
 assert.equal(await ev('new URL(location.href).searchParams.get("view")'),'home');
 await navigateAtlas('atlasStart','jobs');
 assert.equal(await ev('document.getElementById("careerIntro").open'),false,'signed-in return to jobs');
 assert.equal(await ev('new URL(location.href).searchParams.get("view")'),'jobs');
 // Portrait viewport: the same transitions must remain functional on narrow screens.
 await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await navigateAtlas('atlasHome','home','portrait home');
 await navigateAtlas('atlasStart','jobs','portrait jobs');
 await cmd('Emulation.clearDeviceMetricsOverride');
 // Accessibility: reduced-motion navigation is immediate and never opens the curtain.
 await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await ev('document.getElementById("atlasHome").click()');assert.equal(await ev(introOpen),true);assert.equal(await ev(curtainOpen),false);
 await ev('document.getElementById("careerIntro").dispatchEvent(new PointerEvent("pointermove",{pointerType:"mouse",clientX:180,clientY:120}))');
 assert.equal(await ev('document.getElementById("careerIntro").classList.contains("atlas-water-ready")'),false,'reduced motion prevents refraction');
 assert.equal(await ev('getComputedStyle(document.querySelector(".atlas-opening")).display'),'none','reduced motion hides opening');
 assert.equal(await ev('getComputedStyle(document.querySelector(".atlas-stage")).display'),'none','reduced motion hides stage');
 assert.equal(await ev('getComputedStyle(document.querySelector(".atlas-journey")).display'),'none','reduced motion hides journey');
 await ev('document.getElementById("atlasStart").click()');assert.equal(await ev(introOpen),false);assert.equal(await ev(curtainOpen),false);
 await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 await state(9001,false);await state(9002,true);
 assert.equal(await ev('JSON.parse(localStorage.getItem(key)).state["9002"].memo'),'owner-only');
 await ev('Array.from(document.querySelectorAll("details")).find(d=>d.querySelector("summary")?.textContent.includes("アカウント・端末間同期")).open=true');
 await until('!'+btn('ログアウト')+'.disabled');
 await click('ログアウト');await until(mainOpen+' && document.body.textContent.includes("ゲストモード｜このブラウザだけに保存")');
 await state(9001,true);await state(9002,false);
 await ev('__switch("B")');await until(mainOpen+' && document.body.textContent.includes("招待アカウント｜個別保存")');
 await state(9001,false);await state(9002,false);
 assert.equal(await ev(btn('利用者を招待')+'.hidden'),true);
 await until('!'+btn('ゲストデータを引き継ぐ')+'.disabled');
 await click('ゲストデータを引き継ぐ');await until(has(9001));
 await state(9002,false);await until('!'+btn('この端末のデータをクラウドに保存')+'.disabled');
 await click('この端末のデータをクラウドに保存');await until('window.__savedB===true');
 assert.equal(await ev('window.__savedOwner===false'),true);
 await ev('__switch("A")');await until(mainOpen+' && document.body.textContent.includes("管理者アカウント｜個別保存")');await state(9002,true);await state(9001,false);
 await ev('__switch("B")');await until(mainOpen+' && document.body.textContent.includes("招待アカウント｜個別保存")');await state(9001,true);await state(9002,false);
 await ev('__switch(null)');await until(mainOpen+' && document.body.textContent.includes("ゲストモード｜このブラウザだけに保存")');await state(9001,true);await state(9002,false);
 console.log('Real browser guest / A / B isolation, legacy migration, explicit guest transfer, scoped save and logout passed.');
 ws.close();
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{chrome.kill();setTimeout(()=>{try{fs.rmSync(dir,{recursive:true,force:true})}catch{};process.exit(process.exitCode||0)},300)});

