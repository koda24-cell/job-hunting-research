/* Optional account sync. No data leaves this browser until an account is authenticated and linked. */
(function(){
'use strict';
// Recovery emails can arrive at the main site instead of the reset page.
const recoveryParams=new URLSearchParams(location.hash.slice(1));
if(recoveryParams.get('type')==='recovery'&&(recoveryParams.has('access_token')||recoveryParams.has('error'))){
 const destination=new URL('./reset-password.html',location.href);
 destination.hash=location.hash;
 location.replace(destination.href);
 return;
}
const C=globalThis.JobSyncCore;if(!C)return;
const META='job-sync-v1-meta', RECOVERY='job-sync-v1-recovery';
let client=null, project='', owner='', busy=false, ready=false, paused=false, timer=null, knownRaw=null, observedSession='', remote=null;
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
const help=document.createElement('p');help.className='sub';help.style.color='var(--muted)';help.textContent='初回は元のPCでJSONを読み込み、クラウドに保存してください。別端末では同じアカウントでログインします。未同期の編集が衝突した場合は自動上書きしません。ログアウト後も端末内データは残るため共有PCでは利用しないでください。';panel.append(help);
const historyList=document.createElement('div');panel.append(historyList);
const archive=button('旧資料・退避バックアップ',()=>showArchive());
const storageEl=document.getElementById('storage');storageEl.after(panel);
function show(message){status.textContent=message;summary.textContent='アカウント・端末間同期｜'+message.slice(0,55);for(const b of [now,upload,pull,history,archive,logout])b.disabled=!owner||busy;recover.disabled=!readRaw(RECOVERY);login.disabled=!client||busy;form.hidden=!!owner||!client;form.style.display=form.hidden?'none':'flex';account.textContent=owner?'ログイン中（本人専用のクラウド領域）':''}
function readRaw(k){try{return localStorage.getItem(k)}catch(e){return null}}
function setRaw(k,v){localStorage.setItem(k,v)}
function getMeta(){try{return JSON.parse(readRaw(META)||'null')}catch(e){return null}}
function putMeta(rev,hash){setRaw(META,JSON.stringify({owner,revision:Number(rev),hash}));ready=true}
function current(){return C.validate(JSON.parse(JSON.stringify(payload())))}
async function digest(v){const raw=new TextEncoder().encode(C.canonical(C.comparable(v)));const bytes=await crypto.subtle.digest('SHA-256',raw);return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
function download(v,name){const u=URL.createObjectURL(new Blob([JSON.stringify(v,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function downloadRecovery(){const raw=readRaw(RECOVERY);if(raw)download(JSON.parse(raw),'企業判断ノート_復元前バックアップ.json')}
function backupLocal(v){setRaw(RECOVERY,JSON.stringify(v))}
knownRaw=readRaw(key);
const originalPersist=persist;
persist=function(){
 if(readRaw(key)!==knownRaw){paused=true;show('別タブの保存を検知。バックアップを出力してから再読み込みしてください。');return false}
 const ok=originalPersist();if(ok){knownRaw=readRaw(key);if(owner&&ready&&!paused){clearTimeout(timer);timer=setTimeout(()=>run('auto'),1800)}}return ok;
};
window.addEventListener('storage',e=>{if(e.key===key&&e.newValue!==knownRaw){paused=true;show('別タブで変更されました。同期を停止しました。再読み込みしてください。')}});
function checkOwner(expected){if(!owner||owner!==expected)throw Error('ログイン状態が変わりました')}
async function getRemote(){const {data,error}=await client.from('job_sync_current').select('revision,updated_at').maybeSingle();if(error)throw error;if(!data){const verified=await client.auth.getUser();if(verified.error||!verified.data?.user)throw Error('認証の有効期限が切れています。ログインし直してください。');}return data}
async function getPayload(rev){const {data,error}=await client.from('job_sync_current').select('revision,payload,updated_at').eq('revision',rev).maybeSingle();if(error)throw error;if(!data)throw Error('クラウドが更新されました。再度同期してください。');C.validate(data.payload);return data}
async function applyRemote(info,local,localHash,expected){
 const row=await getPayload(info.revision);checkOwner(expected);
 const beforeRaw=knownRaw;
 if(await digest(current())!==localHash||readRaw(key)!==beforeRaw||knownRaw!==beforeRaw)throw Error('通信中に端末が編集されました。再度確認してください。');
 // No async boundary from comparison through local restore. Keep a recovery copy first.
 backupLocal(local);
 try{restore(row.payload);mergeBaseline();if(!originalPersist())throw Error('端末に保存できません');knownRaw=readRaw(key)}
 catch(e){restore(local);mergeBaseline();throw e}
 const applied=current(),hash=await digest(applied);checkOwner(expected);putMeta(row.revision,hash);paused=false;render();if(await digest(current())!==hash){clearTimeout(timer);timer=setTimeout(()=>run('auto'),1800)}show('同期済み・クラウド復元 '+new Date(row.updated_at).toLocaleString('ja-JP'));
}
async function saveRemote(info,local,hash,expected){
 checkOwner(expected);const revision=info?Number(info.revision):0;
 const {data,error}=await client.rpc('job_sync_save',{p_expected:revision,p_payload:local});
 if(error)throw error;checkOwner(expected);
 if(data===null||data===false){paused=true;show('競合：クラウドが先に更新されました。上書きしていません。');return}
 putMeta(Number(data),hash);paused=false;show('同期済み '+new Date().toLocaleString('ja-JP'));
 if(await digest(current())!==hash){clearTimeout(timer);timer=setTimeout(()=>run('auto'),1800)}
}
async function run(mode){
 if(!client||!owner||busy)return;
 if(mode==='auto'&&paused)return;
 busy=true;show('同期状況を確認中…');const expected=owner;
 try{
  const local=current(),hash=await digest(local),meta=getMeta();remote=await getRemote();checkOwner(expected);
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
   case 'choose':ready=false;show('初回接続：端末とクラウドのどちらを使用するか選択してください');panel.open=true;break;
   case 'conflict':paused=true;show('競合：両方に変更があります。バックアップ後、保存先を選択してください');panel.open=true;break;
   case 'pull':await applyRemote(remote,local,hash,expected);break;
   case 'push':await saveRemote(remote,local,hash,expected);break;
   case 'same':ready=true;show('同期済み '+new Date(remote.updated_at).toLocaleString('ja-JP'));break;
  }
 }catch(e){show(String(e.message||'').includes('save rate limit')?'保存間隔の制限により自動再試行します（端末内保存済み）':'同期できません（端末内保存は維持）：'+String(e.message||'通信エラー').slice(0,150))}
 finally{busy=false;show(status.textContent)}
}
async function showHistory(){
 if(!owner||busy)return;historyList.replaceChildren();const expected=owner;
 try{const {data,error}=await client.from('job_sync_history').select('revision,updated_at').order('revision',{ascending:false}).limit(20);if(error)throw error;checkOwner(expected);
  const p=document.createElement('p');p.textContent='過去のクラウド保存（最大20件）。JSONをダウンロードして既存の「読み込み」から復元できます。';historyList.append(p);
  for(const row of data){const b=document.createElement('button');b.type='button';b.textContent='履歴 '+row.revision+'｜'+new Date(row.updated_at).toLocaleString('ja-JP');b.onclick=async()=>{try{checkOwner(expected);const {data,error}=await client.from('job_sync_history').select('payload').eq('revision',row.revision).single();if(error)throw error;checkOwner(expected);download(C.validate(data.payload),'企業判断ノート_履歴'+row.revision+'.json')}catch(e){show('履歴取得失敗')}};historyList.append(b)}
  if(!data.length)historyList.append(document.createTextNode('まだ履歴はありません。'));
 }catch(e){show('履歴を取得できません')}
}
async function showArchive(){
 if(!owner||busy)return;historyList.replaceChildren();const expected=owner;
 try{
  const {data,error}=await client.from('job_sync_archive').select('name,archived_at').order('name');
  if(error)throw error;checkOwner(expected);
  const p=document.createElement('p');p.textContent='非公開領域に退避した旧資料です。現在の判断データには反映されません。';historyList.append(p);
  for(const row of data){const b=document.createElement('button');b.type='button';b.textContent=row.name;b.onclick=async()=>{
   try{checkOwner(expected);const {data,error}=await client.from('job_sync_archive').select('content').eq('name',row.name).single();if(error)throw error;checkOwner(expected);
    const u=URL.createObjectURL(new Blob([data.content],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download=row.name.split('/').pop().replace(/[^a-zA-Z0-9._-]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)
   }catch(e){show('旧資料の取得に失敗しました')}
  };historyList.append(b)}
 }catch(e){show('旧資料を取得できません')}
}
function setSession(session){
 const next=session?.user?.id||'';if(next===observedSession)return;observedSession=next;clearTimeout(timer);owner=next?project+'|'+next:'';ready=false;paused=false;remote=null;historyList.replaceChildren();
 if(owner){show('ログイン済み・同期確認');setTimeout(()=>run('auto'),0)}
 else show('未ログイン・端末内保存');
}
async function signOut(){if(!client||busy)return;try{const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;setSession(null)}catch(e){show('ログアウトできませんでした')}}
form.onsubmit=async e=>{e.preventDefault();if(!client||busy)return;busy=true;show('ログイン中…');try{const {data,error}=await client.auth.signInWithPassword({email:email.value.trim(),password:pass.value});pass.value='';if(error)throw error;setSession(data.session)}catch(e){pass.value='';show('ログインできません。メール・パスワード・接続設定を確認してください。')}finally{busy=false;show(status.textContent);if(owner)setTimeout(()=>run('auto'),0)}};
function validConfig(c){return c&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.url)&&typeof c.publishableKey==='string'&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.publishableKey)}
async function start(){
 try{const response=await fetch('./sync-config.json',{cache:'no-store'});if(!response.ok)throw Error('設定ファイルを取得できません');const cfg=await response.json();
  if(!validConfig(cfg)){show('未設定・端末内保存（クラウド初期設定が必要）');return}
  project=cfg.url;await new Promise((resolve,reject)=>{const script=document.createElement('script');script.integrity='sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';script.crossOrigin='anonymous';script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';script.onload=resolve;script.onerror=reject;document.head.append(script)});
  client=globalThis.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  client.auth.onAuthStateChange((_event,session)=>setTimeout(()=>setSession(session),0));
  const {data,error}=await client.auth.getSession();if(error)throw error;show('未ログイン・端末内保存');setSession(data.session);
  setInterval(()=>{if(!document.hidden)run('auto')},30000);
  window.addEventListener('online',()=>run('auto'));window.addEventListener('focus',()=>run('auto'));
 }catch(e){show('クラウド接続を開始できません。端末内保存を継続します。')}
}
show('設定確認中・端末内保存');start();
})();
