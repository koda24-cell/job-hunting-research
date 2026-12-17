/* Optional account sync. No data leaves this browser until an account is authenticated and linked. */
(function(){
'use strict';
// Recovery emails can arrive at the main site instead of the reset page.
const recoveryParams=new URLSearchParams(location.hash.slice(1));
if(['recovery','invite'].includes(recoveryParams.get('type'))&&(recoveryParams.has('access_token')||recoveryParams.has('error'))){
 const destination=new URL('./reset-password.html',location.href);
 destination.hash=location.hash;
 location.replace(destination.href);
 return;
}
const C=globalThis.JobSyncCore;if(!C)return;
let META=profileStore.keys(activeProfile).meta, RECOVERY=profileStore.keys(activeProfile).recovery;
let client=null, project='', owner='', busy=false, ready=false, paused=false, timer=null, knownRaw=null, observedSession=null, remote=null, switching=true, role='', subject='', sessionGeneration=0;
const status=document.createElement('p'), account=document.createElement('p'), panel=document.createElement('details');
panel.style.cssText='margin:10px 0;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--ink);color-scheme:light';
const summary=document.createElement('summary');summary.textContent='アカウント・端末間同期';panel.append(summary);
status.setAttribute('role','status');status.textContent='同期設定を確認中…';account.className='sub';account.style.color='var(--muted)';panel.append(status,account);
const form=document.createElement('form');form.style.cssText='display:flex;gap:8px;flex-wrap:wrap;align-items:center';
const email=document.createElement('input'), pass=document.createElement('input'), login=document.createElement('button');
email.type='email';email.placeholder='メールアドレス';email.autocomplete='username';email.required=true;email.setAttribute('aria-label','メールアドレス');
pass.type='password';pass.placeholder='パスワード';pass.autocomplete='current-password';pass.required=true;pass.setAttribute('aria-label','パスワード');
for(const field of [email,pass]){field.style.color='var(--ink)';field.style.backgroundColor='#fff';field.style.caretColor='var(--ink)';field.style.colorScheme='light';field.style.setProperty('-webkit-text-fill-color','var(--ink)');}
login.type='submit';login.textContent='ログイン';form.append(email,pass,login);form.hidden=true;panel.append(form);
const resetLink=document.createElement('a');resetLink.href='./reset-password.html';resetLink.textContent='パスワード変更・再設定';resetLink.style.cssText='display:inline-block;margin:8px 0;color:#2359a6;text-decoration:underline';panel.append(resetLink);
const buttons=document.createElement('div');buttons.className='actions';panel.append(buttons);
function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;buttons.append(b);return b}
const now=button('今すぐ同期',()=>run('auto')), upload=button('この端末のデータをクラウドに保存',()=>run('upload')), pull=button('クラウドから復元',()=>run('pull')), history=button('クラウド履歴',()=>showHistory()), recover=button('端末の復元前バックアップ',()=>downloadRecovery()), logout=button('ログアウト',()=>signOut());
const diagnose=button('同期差分を確認（読み取り専用）',()=>diagnoseSync());
const safeMerge=button('安全に統合',()=>previewMerge()), mergeArchives=button('統合前JSONバックアップ',()=>listMergeArchives());
safeMerge.hidden=true;
const mergePanel=document.createElement('div');panel.append(mergePanel);
const privacyBanner=document.createElement('div');privacyBanner.setAttribute('role','status');privacyBanner.style.cssText='padding:10px 14px;font-weight:700;border:1px solid #d4a94f;border-radius:6px;margin:8px 0;background:#fff3d6;color:#633f04';document.getElementById('storage').after(privacyBanner);
const shareLink=document.createElement('a');shareLink.href='./share.html';shareLink.textContent='共有求人を閲覧（編集不可）';shareLink.style.cssText='display:block;color:white;text-decoration:underline;margin-top:8px';document.getElementById('storage').after(shareLink);
const privacyTag=document.createElement('span');privacyTag.style.cssText='font-weight:700;color:#865509;font-size:12px';document.getElementById('markerToolbar').append(privacyTag);
let guestNoticeAt=0;
const help=document.createElement('p');help.className='sub';help.style.color='var(--muted)';help.textContent='ログインなしでもゲストとして利用できます。招待アカウントは個別のデータ領域に保存します。ゲストからの引継ぎは明示操作のみ。ログアウトするとゲストに戻ります。ブラウザ保存は暗号化・同一OS利用者からの隔離ではないため、共有PCでは別ブラウザプロファイルを使ってください。';panel.append(help);
const historyList=document.createElement('div');panel.append(historyList);
const archive=button('旧資料・退避バックアップ',()=>showArchive());
const invite=button('利用者を招待',()=>inviteUser()), transfer=button('ゲストデータを引き継ぐ',()=>transferGuest()), legacy=button('旧端末データを確認',()=>restoreUnboundLegacy()), legacyRecovery=button('旧版の復元前バックアップ',()=>exportLegacyRecovery());
const storageEl=document.getElementById('storage');storageEl.after(panel);
// Presentation only: the route is not an authorization flag. The existing profile gate remains authoritative.
const intro=document.getElementById('careerIntro'),introStart=document.getElementById('atlasStart'),introGuest=document.getElementById('atlasGuest'),introStatus=document.getElementById('atlasStatus'),introHome=document.getElementById('atlasHome');
let atlasView=new URL(location.href).searchParams.get('view');
if(!['home','jobs'].includes(atlasView))atlasView=null;
function rememberAtlasView(view){
 atlasView=view;const url=new URL(location.href);url.searchParams.set('view',view);
 try{window.history.replaceState(window.history.state,'',url.href)}catch(_){}
}
const atlasCurtain=document.getElementById('atlasCurtain'),atlasSheet=atlasCurtain?.querySelector('.atlas-sheet'),atlasTransitionLabel=document.getElementById('atlasTransitionLabel');
let atlasMoving=false;

// Home effects are isolated from account and data logic.
function clearAtlasRipples(){globalThis.AtlasWater?.stop()}
function clearAtlasStage(){intro?.classList.remove('atlas-stage-active')}
function playAtlasStage(){if(intro?.open&&!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)intro.classList.add('atlas-stage-active')}
intro?.addEventListener('close',()=>{if(!intro.open){intro.classList.remove('atlas-first-opening','atlas-cinematic-home');clearAtlasStage()}});
function enterAtlasJobs(openAccount=false,focus=true){
 rememberAtlasView('jobs');globalThis.AtlasJourney?.stop();clearAtlasRipples();clearAtlasStage();intro.classList.remove('atlas-first-opening');if(intro.open)intro.close();
 if(openAccount&&!owner){panel.open=true;if(focus)focusAtlasJobs(true)}
 else if(focus)introHome.focus({preventScroll:true});
}
function focusAtlasJobs(openAccount){
 if(openAccount&&!owner){summary.scrollIntoView({block:'nearest'});if(!form.hidden&&!login.disabled)email.focus();else summary.focus()}
 else introHome.focus({preventScroll:true});
}
function openAtlasHome(){
 rememberAtlasView('home');if(!intro.open)intro.showModal();globalThis.AtlasWater?.start();
}
// Allow the covered destination to commit layout before revealing it. Background tabs cannot strand navigation.
function atlasPaint(){return new Promise(resolve=>{
 let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);resolve()};
 const timer=setTimeout(finish,150);requestAnimationFrame(()=>requestAnimationFrame(finish));
})}
function atlasPhase(phase){
 return new Promise(resolve=>{
  let finished=false,timer;
  function finish(){if(finished)return;finished=true;clearTimeout(timer);atlasSheet.removeEventListener('animationend',onEnd);resolve()}
  function onEnd(e){if(e.target===atlasSheet&&e.animationName.startsWith(phase==='cover'?'atlas-cover':'atlas-uncover'))finish()}
  atlasSheet.addEventListener('animationend',onEnd);
  timer=setTimeout(finish,850);
  atlasCurtain.dataset.phase=phase;
 });
}
async function transitionAtlas(view,openAccount=false){
 if(atlasMoving||switching)return;
 const apply=()=>view==='home'?openAtlasHome():enterAtlasJobs(openAccount,false);
 const focus=()=>view==='home'?introStart.focus({preventScroll:true}):focusAtlasJobs(openAccount);
 if(!atlasCurtain||!atlasSheet||!atlasTransitionLabel||typeof atlasCurtain.showModal!=='function'||!window.matchMedia||window.matchMedia('(prefers-reduced-motion: reduce)').matches||document.hidden){apply();focus();return}
 atlasMoving=true;
 clearAtlasRipples();
 document.documentElement.classList.add('atlas-moving');
 try{
  atlasCurtain.dataset.direction=view;
  atlasTransitionLabel.textContent=view==='home'?'01 / YOUR NEXT CHAPTER':'02 / YOUR WORKSPACE';
  atlasCurtain.showModal();await atlasPhase('cover');
  atlasCurtain.dataset.phase='hold';
  if(view==='home'){
   // Re-stack the curtain above the newly opened native dialog in one task, before repaint.
   atlasCurtain.close();apply();atlasCurtain.showModal();
  }else apply();
  await atlasPaint();
  await atlasPhase('reveal');
 }catch(_){apply()}
 finally{
  if(atlasCurtain.open)atlasCurtain.close();
  delete atlasCurtain.dataset.phase;delete atlasCurtain.dataset.direction;
  document.documentElement.classList.remove('atlas-moving');
  atlasMoving=false;if(intro.open){globalThis.AtlasWater?.start();playAtlasStage()}focus();
 }
}
if(intro&&introStart&&introGuest&&introStatus&&introHome&&typeof intro.showModal==='function'){
 introHome.hidden=false;introHome.addEventListener('click',()=>transitionAtlas('home'));
 introStart.addEventListener('click',()=>{if(!switching)transitionAtlas('jobs',true)});
 introGuest.addEventListener('click',()=>{if(switching||owner)return;transitionAtlas('jobs')});
 intro.addEventListener('cancel',e=>{e.preventDefault();if(globalThis.AtlasJourney?.isRunning()){globalThis.AtlasJourney.skip();return}if(!switching)transitionAtlas('jobs')});
 atlasCurtain?.addEventListener('cancel',e=>e.preventDefault());
 if(atlasView!=='jobs'){
  intro.classList.add('atlas-first-opening');intro.showModal();
  if(!globalThis.AtlasJourney?.start(()=>{
   globalThis.AtlasWater?.start();
   playAtlasStage();
  })){
   intro.classList.remove('atlas-first-opening');
   intro.classList.add('atlas-cinematic-home');
   globalThis.AtlasWater?.start();
  }
 }
}
function updateIntro(){
 if(!intro||!introGuest||!introStatus||!introStart||!introHome)return;
 introGuest.disabled=switching||!!owner;
 introGuest.hidden=!!owner;
 introStart.disabled=switching;
 introStart.textContent=owner?'求人ページへ →':'はじめる →';
 introStatus.textContent=switching?status.textContent:owner?'ログイン済み・そのまま求人ページへ進めます。':client?'招待アカウントまたはゲストで利用できます。':'ゲストで利用できます。クラウド接続は同期設定からご確認ください。';
 // Only the initial, unspecified route auto-skips for a verified account.
 // Explicit home visits must stay open even when synchronization status changes.
 if(owner&&!switching&&!atlasMoving&&atlasView===null&&intro.open)enterAtlasJobs();
}
function show(message){privacyBanner.textContent=owner?(role==='admin'?'管理者ログイン済み：':'個人アカウント：')+'評価・メモ・編集は本人の保存領域だけに反映されます。共通求人は変更されません。':'未ログインのため、分類・メモは共有データへ反映されません。自分の端末内だけに保存されます。';privacyBanner.style.background=owner?'#e4f2eb':'#fff3d6';privacyTag.textContent=owner?(role==='admin'?'管理者｜本人保存':'ログイン済み｜本人保存'):'未ログイン｜端末内のみ';privacyTag.style.color=owner?'#216448':'#865509';status.textContent=message;summary.textContent='アカウント・端末間同期｜'+message.slice(0,55);
 for(const b of [now,upload,pull,history,archive,logout,diagnose,safeMerge,mergeArchives])b.disabled=!owner||busy||switching;
 safeMerge.hidden=!owner||!paused;mergeArchives.hidden=!owner;
 archive.hidden=role!=='admin';invite.hidden=role!=='admin';invite.disabled=busy||switching;
 transfer.hidden=!owner;transfer.disabled=!owner||busy||switching||!!knownRaw;
 legacy.hidden=!!owner||switching||!!readRaw('job-sync-v1-meta')||!readRaw('job-judgment-v2');legacy.disabled=busy||!!knownRaw;
 recover.disabled=switching||!readRaw(RECOVERY);
 legacyRecovery.hidden=role!=='admin'||!legacyRecoveryAvailable();legacyRecovery.disabled=busy||switching;
 login.disabled=!client||busy||switching;form.hidden=!!owner||!client||switching;form.style.display=form.hidden?'none':'flex';
 account.textContent=owner?(role==='admin'?'管理者アカウント':'招待アカウント')+'｜個別保存':'ゲストモード｜このブラウザだけに保存';
 updateIntro();
}
function readRaw(k){try{return localStorage.getItem(k)}catch(e){return null}}
function setRaw(k,v){localStorage.setItem(k,v)}
function getMeta(){try{return JSON.parse(readRaw(META)||'null')}catch(e){return null}}
function putMeta(rev,hash){setRaw(META,JSON.stringify({owner,revision:Number(rev),hash}));ready=true}
function catalogRows(){return seed.map(cleanRow)}
function compactCloud(v){return C.compactCatalog(v,catalogRows(),cleanState({}))}
function expandCloud(v){return C.expandCatalog(v,catalogRows(),cleanState({}))}
function current(){return C.validate(JSON.parse(JSON.stringify(payload())))}
async function digest(v){const raw=new TextEncoder().encode(C.canonical(C.comparable(v)));const bytes=await crypto.subtle.digest('SHA-256',raw);return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
function download(v,name){const u=URL.createObjectURL(new Blob([JSON.stringify(v,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function legacyRecoveryAvailable(){try{return !!owner&&JSON.parse(readRaw('job-sync-v1-meta')||'null')?.owner===owner&&!!readRaw('job-sync-v1-recovery')}catch(e){return false}}
function exportLegacyRecovery(){if(role!=='admin'||switching||!legacyRecoveryAvailable())return;try{if(confirm('旧版の復元前バックアップを出力します。現在のデータは変更しません。'))download(C.validate(JSON.parse(readRaw('job-sync-v1-recovery'))),'企業判断ノート_旧版復元前バックアップ.json')}catch(e){show('旧版バックアップを読み込めません。元の記録は保持しています。')}}
function downloadRecovery(){const raw=readRaw(RECOVERY);if(raw)download(JSON.parse(raw),'企業判断ノート_復元前バックアップ.json')}
function backupLocal(v){setRaw(RECOVERY,JSON.stringify(v))}
knownRaw=readRaw(key);
const originalPersist=persist;
persist=function(){
 if(switching||profileLocked)return false;
 if(readRaw(key)!==knownRaw){paused=true;show('別タブの保存を検知。バックアップを出力してから再読み込みしてください。');return false}
 const ok=originalPersist();if(ok){if(!owner&&Date.now()-guestNoticeAt>1500){guestNoticeAt=Date.now();privacyBanner.textContent='端末内に保存しました。共有求人や他の利用者には反映されません。';const notice=document.createElement('div');notice.textContent='自分の端末だけに保存しました';notice.setAttribute('role','status');notice.style.cssText='position:fixed;right:16px;bottom:76px;z-index:1000;background:#fff3d6;color:#633f04;padding:12px;border:1px solid #d4a94f;border-radius:8px;pointer-events:none';document.body.append(notice);setTimeout(()=>notice.remove(),2800)}knownRaw=readRaw(key);if(owner&&ready&&!paused){clearTimeout(timer);timer=setTimeout(()=>run('auto'),1800)}}return ok;
};
window.addEventListener('storage',e=>{if(e.key===key&&e.newValue!==knownRaw){paused=true;show('別タブで変更されました。同期を停止しました。再読み込みしてください。')}});
function context(){return {owner,id:subject,generation:sessionGeneration}}
function checkOwner(expected){if(switching||!owner||owner!==expected.owner||subject!==expected.id||sessionGeneration!==expected.generation)throw Error('ログイン状態が変わりました')}
async function getRemote(expected){checkOwner(expected);const {data,error}=await client.from('job_sync_current').select('revision,updated_at').eq('user_id',expected.id).maybeSingle();if(error)throw error;if(!data){const verified=await client.auth.getUser();if(verified.error||!verified.data?.user)throw Error('認証の有効期限が切れています。ログインし直してください。');}return data}
async function getPayload(rev,expected){checkOwner(expected);const {data,error}=await client.from('job_sync_current').select('revision,payload,updated_at').eq('user_id',expected.id).eq('revision',rev).maybeSingle();if(error)throw error;if(!data)throw Error('クラウドが更新されました。再度同期してください。');C.validate(data.payload);return {...data,payload:expandCloud(data.payload)}}
async function applyRemote(info,local,localHash,expected){
 const row=await getPayload(info.revision,expected);const remoteHash=await digest(row.payload);checkOwner(expected);
 const beforeRaw=knownRaw;
 const afterHash=await digest(current());checkOwner(expected);
 if(afterHash!==localHash||readRaw(key)!==beforeRaw||knownRaw!==beforeRaw)throw Error('通信中に端末が編集されました。再度確認してください。');
 // No async boundary from comparison through local restore. Keep a recovery copy first.
 backupLocal(local);
 try{restore(row.payload);mergeBaseline();if(!originalPersist())throw Error('端末に保存できません');knownRaw=readRaw(key)}
 catch(e){restore(local);mergeBaseline();throw e}
 const applied=current(),hash=await digest(applied);checkOwner(expected);putMeta(row.revision,remoteHash);paused=false;render();if(hash!==remoteHash||await digest(current())!==hash){clearTimeout(timer);timer=setTimeout(()=>run('auto'),1800)}show('同期済み・クラウド復元 '+new Date(row.updated_at).toLocaleString('ja-JP'));
}
async function saveRemote(info,local,hash,expected){
 checkOwner(expected);if(await digest(current())!==hash||readRaw(key)!==knownRaw)throw Error('通信中に端末が編集されました。再度確認してください。');checkOwner(expected);const revision=info?Number(info.revision):0;
 const {data,error}=await client.rpc('job_sync_save_scoped',{p_owner:expected.id,p_expected:revision,p_payload:compactCloud(local)});
 if(error)throw error;checkOwner(expected);
 if(data===null||data===false){paused=true;show('競合：クラウドが先に更新されました。上書きしていません。');return}
 putMeta(Number(data),hash);paused=false;show('同期済み '+new Date().toLocaleString('ja-JP'));
 if(await digest(current())!==hash){clearTimeout(timer);timer=setTimeout(()=>run('auto'),1800)}
}
async function run(mode){
 if(!client||!owner||busy||switching)return;
 busy=true;show('同期状況を確認中…');const expected=context();
 try{
  const {data:access,error:accessError}=await client.rpc('job_sync_access',{p_owner:expected.id});checkOwner(expected);if(accessError)throw accessError;
  if(!['admin','member'].includes(access)){observedSession=null;await setSession(null);try{await client.auth.signOut({scope:'local'})}catch(_){}return}
  if(mode==='auto'&&paused){show('競合：安全な統合待ち。本人データは保持');return}
  const local=current(),hash=await digest(local),meta=getMeta();remote=await getRemote(expected);checkOwner(expected);
  if(readRaw(key)!==knownRaw)throw Error('別タブの変更を検知。再読み込みしてください。');
  if(mode==='upload'){
   if(!confirm('現在の端末の '+local.data.length+' 件をクラウドへ保存しますか？ 既存クラウドデータは履歴に残ります。別アカウントのデータでないことを確認してください。')){show('保存を中止しました');return}
   await saveRemote(remote,local,hash,expected);return;
  }
  if(mode==='pull'){
   if(!remote){show('クラウドに保存データがありません');return}
   if(!confirm('クラウドのデータで現在の端末を復元しますか？ 変更前のデータを端末にバックアップします。')){show('復元を中止しました');return}
   await applyRemote(remote,local,hash,expected);return;
  }
  switch(C.plan(meta,owner,hash,remote,!!knownRaw)){
   case 'initialize':ready=false;show('初回登録待ち：元のPCのデータをクラウドに保存してください');panel.open=true;break;
   case 'choose':ready=false;paused=!!remote;show('初回接続：両方のデータがある場合は安全に統合できます');panel.open=true;break;
   case 'conflict':{
    const row=await getPayload(remote.revision,expected);checkOwner(expected);
    const baseline={data:seed.map(cleanRow),state:Object.fromEntries(seed.map(r=>[r.id,cleanState({})]))};
    if(C.canAppendBaseline(local,row.payload,baseline)){await saveRemote(remote,local,hash,expected);break;}
    paused=true;show('競合：両方に変更があります。個人判断を保持するため自動上書きしません。同期差分を確認してください');panel.open=true;break;
   }
   case 'pull':await applyRemote(remote,local,hash,expected);break;
   case 'push':await saveRemote(remote,local,hash,expected);break;
   case 'same':ready=true;show('同期済み '+new Date(remote.updated_at).toLocaleString('ja-JP'));break;
  }
 }catch(e){show(String(e.message||'').includes('save rate limit')?'保存間隔の制限により自動再試行します（端末内保存済み）':'同期できません（端末内保存は維持）：'+String(e.message||'通信エラー').slice(0,150))}
 finally{busy=false;show(status.textContent);if(owner&&expected.generation!==sessionGeneration)setTimeout(()=>run('auto'),0)}
}

function archivePrefix(){return key+':merge:'}
function listMergeArchives(){
 if(!owner||switching)return;
 mergePanel.replaceChildren();
 const prefix=archivePrefix(),expected=context();
 const names=Object.keys(localStorage).filter(k=>k.startsWith(prefix)&&/:local$|:cloud$/.test(k)).sort().reverse();
 for(const k of names){const b=document.createElement('button');b.type='button';b.textContent=k.slice(prefix.length).replace(':local',' 端末').replace(':cloud',' クラウド')+' JSON';b.onclick=()=>{checkOwner(expected);const v=C.validate(JSON.parse(localStorage.getItem(k)));download(v,'統合前_'+k.slice(prefix.length).replaceAll(':','-')+'.json')};mergePanel.append(b)}
 if(!names.length)mergePanel.textContent='統合前バックアップはまだありません';
}
async function previewMerge(){
 if(!owner||busy||switching)return;busy=true;const expected=context();
 try{
  const local=current(),hash=await digest(local),info=await getRemote(expected);checkOwner(expected);
  if(!info)throw Error('クラウド保存なし');
  const row=await getPayload(info.revision,expected);checkOwner(expected);
  const baseline=seed.map(cleanRow),neutral=cleanState({});
  const plan=C.mergeSnapshots(local,row.payload,baseline,neutral);
  mergePanel.replaceChildren();const p=document.createElement('p');const n=plan.stats;
  p.textContent='公開原本 '+n.baseline+'件保持／端末のみ '+n.localOnly+'件保持／クラウドのみ '+n.remoteOnly+'件保持／求人差 '+n.rowDiff+'件（原本優先）／判断差 '+n.stateDiff+'件（項目差 '+plan.conflicts.length+'）／統合後 '+n.total+'件／破棄予定求人 0件／ID衝突移動 '+n.collisions+'件。両方の元データは独立JSON保存。選ばれなかった判断はバックアップに残ります。履歴上限超過 '+n.archivedHistory+'件、検索上限超過 '+n.archivedSearches+'件はバックアップ保全。';mergePanel.append(p);
  const explain=document.createElement('p');explain.textContent='メモ・理由詳細・見送り理由・マーカーは両方を統合。その他の競合項目は下記で選んだ側を採用します。求人情報の旧値もバックアップに残ります。';mergePanel.append(explain);
  const select=document.createElement('select');select.setAttribute('aria-label','競合する本人判断の優先側');for(const [v,t] of [['local','端末側の判断を優先'],['remote','クラウド側の判断を優先']]){const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o)}mergePanel.append(select);
  const details=document.createElement('details'),title=document.createElement('summary');title.textContent='判断の項目別比較（'+plan.conflicts.length+'項目）';details.append(title);
  for(const c of plan.conflicts){const item=document.createElement('p');item.style.whiteSpace='pre-wrap';item.textContent=c.name+' #'+c.id+' / '+c.field+'\n端末: '+JSON.stringify(c.local)+'\nクラウド: '+JSON.stringify(c.remote);details.append(item)}mergePanel.append(details);
  const apply=document.createElement('button');apply.type='button';apply.textContent='両方をバックアップして統合・同期';apply.onclick=()=>commitMerge(expected,local,hash,row,select.value);mergePanel.append(apply);
  paused=true;show('安全な統合プレビュー：まだ変更していません');
 }catch(e){show('統合プレビュー失敗（変更なし）：'+String(e.message||e).slice(0,150))}
 finally{busy=false;show(status.textContent)}
}
async function commitMerge(expected,local,hash,row,preference){
 if(busy||switching)return;busy=true;paused=true;
 try{
  checkOwner(expected);if(await digest(current())!==hash||readRaw(key)!==knownRaw)throw Error('端末変更あり。再プレビューしてください');
  const info=await getRemote(expected);checkOwner(expected);if(!info||Number(info.revision)!==Number(row.revision))throw Error('クラウド変更あり。再プレビューしてください');
  const plan=C.mergeSnapshots(local,row.payload,seed.map(cleanRow),cleanState({}),preference);
  if(!confirm('統合後 '+plan.stats.total+'件、破棄予定求人0件。両方の元判断をバックアップし、競合項目は'+(preference==='local'?'端末':'クラウド')+'優先で同期しますか？'))return;
  const pair=C.backupPair(local,row.payload),prefix=archivePrefix()+new Date().toISOString().replaceAll(':','-')+'-'+crypto.randomUUID();
  // Fail closed on quota: both independent copies must round-trip before any mutation.
  setRaw(prefix+':local',pair.local);setRaw(prefix+':cloud',pair.remote);
  if(readRaw(prefix+':local')!==pair.local||readRaw(prefix+':cloud')!==pair.remote)throw Error('バックアップ検証失敗');
  checkOwner(expected);if(await digest(current())!==hash||readRaw(key)!==knownRaw)throw Error('端末変更あり。バックアップのみ保存しました');
  // Verify that the actual app normalization cannot silently truncate active merged values.
  let merged;
  try{restore(plan.payload);mergeBaseline();merged=current()}finally{restore(local);mergeBaseline()}
  if(C.canonical(C.comparable(merged))!==C.canonical(C.comparable(plan.payload)))throw Error('統合結果がアプリ上限または正規化に抵触。元データは保存済み');
  const mergedHash=await digest(merged);checkOwner(expected);
  if(await digest(current())!==hash||readRaw(key)!==knownRaw)throw Error('端末変更あり。再プレビューしてください');
  // Persist local first, but keep original metadata and pause until compare-and-swap succeeds.
  restore(merged);if(!originalPersist()){restore(local);mergeBaseline();throw Error('端末への統合保存失敗。元データはバックアップ済み')}
  knownRaw=readRaw(key);render();
  const {data:revision,error}=await client.rpc('job_sync_save_scoped',{p_owner:expected.id,p_expected:Number(row.revision),p_payload:compactCloud(merged)});
  if(error)throw error;checkOwner(expected);
  if(revision===null||revision===false)throw Error('クラウドが先に更新。端末統合済み、両バックアップ保持。再プレビューしてください');
  putMeta(Number(revision),mergedHash);paused=false;mergePanel.replaceChildren();
  show('同期済み・安全に統合 '+merged.data.length+'件（両方のJSON保存済み）');
  if(await digest(current())!==mergedHash){clearTimeout(timer);timer=setTimeout(()=>run('auto'),1800)}
 }catch(e){if(expected.generation===sessionGeneration)show('統合停止：'+String(e.message||e).slice(0,150)+'。クラウドの無条件上書きはしていません')}
 finally{busy=false;show(status.textContent)}
}

// Read-only comparison. Never save, restore, merge, or change sync metadata.
async function diagnoseSync(){
 if(!client||!owner||busy||switching)return;
 busy=true;show('同期差分を読み取り中…');const expected=context();
 try{
  const local=current(),localHash=await digest(local),meta=getMeta();
  const info=await getRemote(expected);checkOwner(expected);
  const base=new Map(seed.map(r=>[r.id,r.name]));
  const counts=(p)=>{const rows=new Map(p.data.map(r=>[r.id,r]));let missing=0,collision=0;for(const [id,name] of base){const r=rows.get(id);if(!r)missing++;else if(r.name!==name)collision++}return {total:p.data.length,missing,collision}};
  const l=counts(local);let message='公開求人原本 '+seed.length+'件／端末 '+l.total+'件（原本ID未収録 '+l.missing+'、同ID別名 '+l.collision+'）';
  if(info){
   const row=await getPayload(info.revision,expected);checkOwner(expected);
   const c=counts(row.payload),cloudRows=new Map(row.payload.data.map(r=>[r.id,r]));
   let localOnly=0,cloudOnly=0,rowDiff=0,stateDiff=0;
   const localRows=new Map(local.data.map(r=>[r.id,r]));
   for(const [id,r] of localRows){const q=cloudRows.get(id);if(!q)localOnly++;else {if(C.canonical(r)!==C.canonical(q))rowDiff++;if(C.canonical(local.state[id])!==C.canonical(row.payload.state[id]))stateDiff++}}
   for(const id of cloudRows.keys())if(!localRows.has(id))cloudOnly++;
   message+='／クラウド '+c.total+'件（原本ID未収録 '+c.missing+'、同ID別名 '+c.collision+'）／端末のみ '+localOnly+'、クラウドのみ '+cloudOnly+'、共通IDの求人差 '+rowDiff+'、判断差 '+stateDiff+'／端末ハッシュ変更 '+(meta?String(localHash!==meta.hash):'不明')+'／クラウド改訂 '+row.revision+'・端末基準 '+(meta?.revision??'不明');
  }else message+='／クラウド保存なし';
  checkOwner(expected);
  historyList.replaceChildren();const p=document.createElement('p');p.textContent=message+'。読み取り専用：保存・復元・競合解消は行っていません。';historyList.append(p);
  show('差分診断完了（変更なし）');
 }catch(e){show('差分診断失敗（変更なし）')}
 finally{busy=false;show(status.textContent)}
}
async function showHistory(){
 if(!owner||busy)return;historyList.replaceChildren();const expected=context();
 try{const {data,error}=await client.from('job_sync_history').select('revision,updated_at').eq('user_id',expected.id).order('revision',{ascending:false}).limit(20);if(error)throw error;checkOwner(expected);
  const p=document.createElement('p');p.textContent='過去のクラウド保存（最大20件）。JSONをダウンロードして既存の「読み込み」から復元できます。';historyList.append(p);
  for(const row of data){const b=document.createElement('button');b.type='button';b.textContent='履歴 '+row.revision+'｜'+new Date(row.updated_at).toLocaleString('ja-JP');b.onclick=async()=>{try{checkOwner(expected);const {data,error}=await client.from('job_sync_history').select('payload').eq('user_id',expected.id).eq('revision',row.revision).single();if(error)throw error;checkOwner(expected);download(expandCloud(C.validate(data.payload)),'企業判断ノート_履歴'+row.revision+'.json')}catch(e){show('履歴取得失敗')}};historyList.append(b)}
  if(!data.length)historyList.append(document.createTextNode('まだ履歴はありません。'));
 }catch(e){show('履歴を取得できません')}
}
async function showArchive(){
 if(role!=='admin'||!owner||busy||switching)return;historyList.replaceChildren();const expected=context();
 try{
  const {data,error}=await client.from('job_sync_archive').select('name,archived_at').eq('user_id',expected.id).order('name');
  if(error)throw error;checkOwner(expected);
  const p=document.createElement('p');p.textContent='非公開領域に退避した旧資料です。現在の判断データには反映されません。';historyList.append(p);
  for(const row of data){const b=document.createElement('button');b.type='button';b.textContent=row.name;b.onclick=async()=>{
   try{checkOwner(expected);const {data,error}=await client.from('job_sync_archive').select('content').eq('user_id',expected.id).eq('name',row.name).single();if(error)throw error;checkOwner(expected);
    const u=URL.createObjectURL(new Blob([data.content],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download=row.name.split('/').pop().replace(/[^a-zA-Z0-9._-]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)
   }catch(e){show('旧資料の取得に失敗しました')}
  };historyList.append(b)}
 }catch(e){show('旧資料を取得できません')}
}
function openScope(scope){
 activateProfile(scope);const k=profileStore.keys(scope);META=k.meta;RECOVERY=k.recovery;knownRaw=readRaw(key);switching=false;
}
function openGuest(message){
 if(!new URL(location.href).searchParams.has('local')){location.replace('./share.html');return}
 owner='';subject='';role='';ready=false;paused=false;remote=null;
 try{openScope(profileStore.guest);show(message||'未ログイン・端末内保存');}
 catch(e){switching=true;lockProfile();show('端末データの読み込みに失敗しました。元データは保持しています。')}
}
async function setSession(session){
 const next=session?.user?.id||'';
 if(next===observedSession)return;
 observedSession=next;const generation=++sessionGeneration;
 clearTimeout(timer);switching=true;owner='';subject='';role='';ready=false;paused=false;remote=null;historyList.replaceChildren();mergePanel.replaceChildren();lockProfile();
 if(!next){openGuest('未ログイン・端末内保存');localProgressLink();return}
 show('アカウントの権限を確認しています…');
 try{
  const verified=await client.auth.getUser();if(generation!==sessionGeneration)return;
  if(verified.error||verified.data?.user?.id!==next)throw Error('invalid session');
  const {data:access,error}=await client.rpc('job_sync_access',{p_owner:next});if(generation!==sessionGeneration)return;
  if(error||!['admin','member'].includes(access))throw Error('not invited');
  const scope=profileStore.account(project,next);
  profileStore.migrate(scope,C.validate);
  openScope(scope);subject=next;owner=project+'|'+next;role=access;
  show('ログイン済み・同期確認');localProgressLink();setTimeout(()=>run('auto'),0);
 }catch(e){
  if(generation!==sessionGeneration)return;
  // Fail closed: never open the account profile on a missing/invalid authorization response.
  openGuest('招待または認証の確認ができません。ゲストとして利用できます。再ログインしてください。');
  try{await client.auth.signOut({scope:'local'})}catch(_){}
  if(generation===sessionGeneration)observedSession=null;
 }
}
async function inviteUser(){
 if(role!=='admin'||!owner||busy||switching)return;
 const raw=prompt('招待するメールアドレスを入力してください。登録と招待メールの送信を行います。');
 if(!raw?.trim())return;const e=raw.trim().toLowerCase();
 if(e.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)){show('メールアドレスの形式を確認してください。');return}
 if(!confirm('このアドレスを招待対象に追加し、招待メールを送信しますか？ 本人確認後もあなたのデータにはアクセスできません。'))return;
 const expected=context();busy=true;show('招待登録・メール送信を確認中…');
 try{
  checkOwner(expected);const {data,error}=await client.functions.invoke('job-invite',{body:{email:e,owner:expected.id}});checkOwner(expected);
  let code=data?.code;
  if(error&&typeof error.context?.json==='function'){try{code=(await error.context.json())?.code}catch{}}
  checkOwner(expected);
  const messages={
   mail_accepted:'招待メールの送信要求が受理されました。相手に受信とパスワード設定を確認してください。',
   already_member:'このアドレスは登録済みの利用者です。招待メールは送信していません。',
   already_registered:'招待対象に追加しました。確認済みのアカウントでログインしてください。招待メールは送信していません。',
   smtp_restricted:'招待対象に追加しましたが、メール送信先の制限で送信できませんでした。SupabaseのSMTP設定を確認してください。',
   mail_rate_limited:'招待対象に追加しましたが、メール送信制限に達しました。時間をおいて再試行してください。',
   mail_failed:'招待対象に追加しましたが、メールの送信に失敗しました。メール設定・宛先を確認してください。',
   mail_already_registered:'招待対象に追加しましたが、認証側で既存アカウントが検出されました。管理画面で状態を確認してください。',
   rate_limited:'招待の送信間隔・回数制限に達しました。時間をおいて再試行してください。',
   capacity:'招待枠の上限（最大10アカウント）に達しました。',
   admin_required:'管理者権限を確認できません。ログインし直してください。',
   unauthorized:'ログイン状態を確認できません。ログインし直してください。',
   invalid_input:'メールアドレスの形式を確認してください。'
  };
  show(Object.hasOwn(messages,code)?messages[code]:'招待結果を確認できません。自動再送はしていません。少し時間をおいて管理者が確認してください。');
 }catch(e){if(expected.generation===sessionGeneration)show('招待の結果を確認できません。自動再送はしていません。')}
 finally{busy=false;show(status.textContent);if(owner&&expected.generation!==sessionGeneration)setTimeout(()=>run('auto'),0)}
}
async function transferGuest(){
 if(!owner||busy||switching||knownRaw)return;
 const expected=context();busy=true;show('引継ぎ先を確認中…');
 try{
  const guest=profileStore.guestSnapshot(C.validate);if(!guest){show('引き継ぐゲストデータがありません');return}
  const existing=await getRemote(expected);checkOwner(expected);
  if(existing||knownRaw||readRaw(key)!==null){show('既存のアカウントデータがあるため自動引継ぎしません。JSONバックアップで確認してください。');return}
  if(!confirm('このブラウザのゲストデータを今のアカウントにコピーしますか？ ゲスト側は変更しません。'))return;
  checkOwner(expected);if(readRaw(key)!==null)throw Error('profile changed');
  const before=current();try{restore(guest);mergeBaseline();if(!originalPersist())throw Error('save failed');knownRaw=readRaw(key)}catch(e){restore(before);mergeBaseline();throw e}
  render();show('ゲストデータをコピーしました。「この端末のデータをクラウドに保存」で登録してください。');
 }catch(e){if(expected.generation===sessionGeneration)show('引継ぎできませんでした。元のデータは保持されています。')}
 finally{busy=false;show(status.textContent)}
}
function restoreUnboundLegacy(){
 if(owner||switching||busy||knownRaw)return;
 try{
  const v=profileStore.unboundLegacy(C.validate);if(!v)return;
  if(!confirm('旧版の端末データをゲスト領域にコピーします。このブラウザの以前の利用者のデータであることを確認してください。元ファイルは保持します。'))return;
  const before=current();try{restore(v);mergeBaseline();if(!persist())throw Error('save failed')}catch(e){restore(before);mergeBaseline();throw e}render();show('旧端末データをゲストにコピーしました。');
 }catch(e){show('旧端末データを読み込めません。元データは保持しています。')}
}
async function signOut(){if(!client||busy||switching)return;
 if(!confirm('ログアウトしてゲストモードに戻りますか？ アカウントの端末内データは保持します。'))return;
 lockProfile();switching=true;show('ログアウト中…');
 try{const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;await setSession(null)}
 catch(e){observedSession=null;const r=await client.auth.getSession();await setSession(r.data?.session||null);show('ログアウトできませんでした。認証状態を再確認してください。')}
}
form.onsubmit=async e=>{e.preventDefault();if(!client||busy||switching)return;busy=true;lockProfile();switching=true;show('ログイン中…');
 try{const {data,error}=await client.auth.signInWithPassword({email:email.value.trim(),password:pass.value});pass.value='';if(error)throw error;await setSession(data.session)}
 catch(e){pass.value='';observedSession=null;await setSession(null);show('ログインできません。メール・パスワード・接続設定を確認してください。')}
 finally{busy=false;show(status.textContent);if(owner)setTimeout(()=>run('auto'),0)}
};
function validConfig(c){return c&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.url)&&typeof c.publishableKey==='string'&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.publishableKey)}
async function start(){
 try{const response=await fetch('./sync-config.json',{cache:'no-store'});if(!response.ok)throw Error('設定ファイルを取得できません');const cfg=await response.json();
  if(!validConfig(cfg)){openGuest('未設定・端末内保存（クラウド初期設定が必要）');return}
  project=cfg.url;await new Promise((resolve,reject)=>{const script=document.createElement('script');script.integrity='sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';script.crossOrigin='anonymous';script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';script.onload=resolve;script.onerror=reject;document.head.append(script)});
  client=globalThis.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  client.auth.onAuthStateChange((_event,session)=>setTimeout(()=>setSession(session),0));
  const {data,error}=await client.auth.getSession();if(error)throw error;await setSession(data.session);
  setInterval(()=>{if(!document.hidden)run('auto')},30000);
  window.addEventListener('online',()=>run('auto'));window.addEventListener('focus',()=>run('auto'));
 }catch(e){openGuest('クラウド接続を開始できません。ゲストモードで利用できます。')}
}
show('設定確認中・端末内保存');start();
})();

