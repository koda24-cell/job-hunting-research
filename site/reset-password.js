(async function(){
'use strict';
const $=id=>document.getElementById(id), msg=t=>{$('status').textContent=t};
const params=new URLSearchParams(location.hash.slice(1));
const isInvite=params.get('type')==='invite';
const isRecovery=isInvite||params.get('type')==='recovery';
const access=params.get('access_token'),refresh=params.get('refresh_token');
const error=params.has('error')||new URLSearchParams(location.search).has('error');
if(location.hash||location.search)history.replaceState(null,'',location.pathname);
const redirect=new URL('./reset-password.html',location.href).href;
let client;
try{
 const res=await fetch('./sync-config.json',{cache:'no-store'});if(!res.ok)throw Error('config');
 const cfg=await res.json();if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cfg.url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(cfg.publishableKey))throw Error('config');
 await new Promise((resolve,reject)=>{const el=document.createElement('script');el.integrity='sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';el.crossOrigin='anonymous';el.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';el.onload=resolve;el.onerror=reject;document.head.append(el)});
 client=globalThis.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,flowType:'implicit'}});
 if(!error&&isRecovery&&access&&refresh){
  const r=await client.auth.setSession({access_token:access,refresh_token:refresh});
  if(r.error||!r.data.session)throw Error('recovery');
  $('change').hidden=false;msg(isInvite?'招待を受け取りました。新しいパスワードを設定してください。':'新しいパスワードを設定してください。');
 }else{
  const current=await client.auth.getUser();
  if(!error&&!isRecovery&&current.data?.user&&!current.error){
   $('change').hidden=false;msg('ログイン済みのアカウントのパスワードを変更できます。');
  }else{
   $('request').hidden=false;$('otp').hidden=false;msg(error||isRecovery?(isInvite?'招待リンクが無効または期限切れです。管理者に再招待を依頼してください。':'リンクが無効または期限切れです。再設定メールを送り直してください。'):'登録したメールアドレスへ再設定用メールを送ります。認証コードがある場合は下に入力してください。');
  }
 }
}catch(e){msg('再設定ページを開始できませんでした。再読み込みしてから、新しい再設定メールを発行してください。');return}
$('request').onsubmit=async e=>{
 e.preventDefault();$('send').disabled=true;
 try{const {error}=await client.auth.resetPasswordForEmail($('email').value.trim(),{redirectTo:redirect});
 if(error)throw error;$('otp-email').value=$('email').value.trim();$('otp').hidden=false;msg('送信要求を受け付けました。メールの認証コードを入力するか、リンクを開いてください。');
 }catch(e){msg(e?.status===429||e?.code==='over_email_send_rate_limit'?'メール送信回数の制限に達しました。時間をおいてから1回だけ再送してください。すでに届いた有効な再設定メールは使用できます。':'送信できませんでした。メールアドレス、送信制限、管理画面のURL設定を確認してください。')}
 finally{$('send').disabled=false}
};
$('otp').onsubmit=async e=>{
 e.preventDefault();$('verify-code').disabled=true;
 try{
  const {data,error}=await client.auth.verifyOtp({email:$('otp-email').value.trim(),token:$('otp-code').value.trim(),type:'recovery'});
  $('otp-code').value='';
  if(error||!data.session)throw Error('invalid');
  $('request').hidden=true;$('otp').hidden=true;$('change').hidden=false;msg('認証成功。新しいパスワードを設定してください。');
 }catch(e){msg('認証コードが無効か期限切れです。新しいメールのコードを確認してください。')}
 finally{$('verify-code').disabled=false}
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