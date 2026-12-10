(async function(){
'use strict';
const $=id=>document.getElementById(id), msg=t=>{$('status').textContent=t};
const params=new URLSearchParams(location.hash.slice(1));
const isRecovery=params.get('type')==='recovery';
const access=params.get('access_token'),refresh=params.get('refresh_token');
const error=params.has('error')||new URLSearchParams(location.search).has('error');
if(location.hash||location.search)history.replaceState(null,'',location.pathname);
const redirect=new URL('./reset-password.html',location.href).href;
let client;
try{
 const res=await fetch('./sync-config.json',{cache:'no-store'});if(!res.ok)throw Error('config');
 const cfg=await res.json();if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cfg.url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(cfg.publishableKey))throw Error('config');
 await new Promise((resolve,reject)=>{const el=document.createElement('script');el.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0';el.onload=resolve;el.onerror=reject;document.head.append(el)});
 client=globalThis.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'}});
 if(isRecovery&&access&&refresh){
  const r=await client.auth.setSession({access_token:access,refresh_token:refresh});
  if(r.error||!r.data.session)throw Error('recovery');
  $('change').hidden=false;msg('新しいパスワードを設定してください。');
 }else{
  $('request').hidden=false;msg(error||isRecovery?'リンクが無効または期限切れです。再設定メールを送り直してください。':'登録したメールアドレスへ再設定用リンクを送ります。');
 }
}catch(e){msg('再設定ページを開始できませんでした。再読み込みしてから、新しい再設定メールを発行してください。');return}
$('request').onsubmit=async e=>{
 e.preventDefault();$('send').disabled=true;
 try{const {error}=await client.auth.resetPasswordForEmail($('email').value.trim(),{redirectTo:redirect});
 if(error)throw error;msg('送信要求を受け付けました。登録済みメールの受信箱・迷惑メールを確認してください。');
 }catch(e){msg(e?.status===429||e?.code==='over_email_send_rate_limit'?'メール送信回数の制限に達しました。時間をおいてから1回だけ再送してください。すでに届いた有効な再設定メールは使用できます。':'送信できませんでした。メールアドレス、送信制限、管理画面のURL設定を確認してください。')}
 finally{$('send').disabled=false}
};
$('change').onsubmit=async e=>{
 e.preventDefault();const password=$('password').value;
 if(password!==$('confirm').value||password.length<12){msg('12文字以上の同じパスワードを2回入力してください。');return}
 $('save').disabled=true;
 try{const {error}=await client.auth.updateUser({password});if(error)throw error;
 $('password').value='';$('confirm').value='';$('change').hidden=true;
 await client.auth.signOut({scope:'global'}).catch(()=>{});
 msg('パスワードを変更しました。就活サイトへ戻り、新しいパスワードでログインしてください。');
 }catch(e){msg('変更できませんでした。別の強いパスワードを試すか、新しい再設定メールを発行してください。')}
 finally{$('save').disabled=false}
};
})();