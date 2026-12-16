/* Private sync: deterministic comparison, independent of DOM/network. */
(function(root){
'use strict';
function canonical(v){
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 return JSON.stringify(v);
}
function comparable(v){return {version:v.version,data:v.data,state:v.state,savedSearches:v.savedSearches||[],decisionHistory:v.decisionHistory||[]}}
const MAX_BYTES=3000000;
function record(v){return v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype}
function byteLength(s){let n=0;for(const ch of s){const c=ch.codePointAt(0);n+=c<=0x7f?1:c<=0x7ff?2:c<=0xffff?3:4}return n}
function safeStructure(v){
 let nodes=0;
 function walk(x,depth){
  if(++nodes>350000||depth>24)throw Error('バックアップの構造が複雑すぎます');
  if(x===null||typeof x==='boolean')return;
  if(typeof x==='number'){if(!Number.isFinite(x))throw Error('不正な数値');return}
  if(typeof x==='string'){if(x.length>200000)throw Error('文字列が長すぎます');return}
  if(Array.isArray(x)){if(x.length>5000)throw Error('配列の上限を超えています');for(const y of x)walk(y,depth+1);return}
  if(!record(x))throw Error('不正なオブジェクト');
  for(const k of Object.keys(x)){if(k==='__proto__'||k==='constructor'||k==='prototype'||k.length>1000)throw Error('不正なキー');walk(x[k],depth+1)}
 }
 walk(v,0);
 if(byteLength(JSON.stringify(v))>MAX_BYTES)throw Error('バックアップが3MBを超えています');
}
function validate(v){
 safeStructure(v);
 if(!record(v)||v.version!==2||!Array.isArray(v.data)||!record(v.state))throw Error('バックアップ形式が不正です');
 const ids=new Set();
 for(const r of v.data){if(!record(r)||!Number.isSafeInteger(r.id)||r.id<1||typeof r.name!=='string'||!r.name.trim()||r.name.length>200||ids.has(r.id)||!Object.hasOwn(v.state,r.id)||!record(v.state[r.id]))throw Error('企業ID・判断データが不正です');ids.add(r.id)}
 if(Object.keys(v.state).length!==ids.size)throw Error('判断データの件数不一致');
 for(const [k,max] of [['savedSearches',100],['decisionHistory',50]])if(v[k]!==undefined&&(!Array.isArray(v[k])||v[k].length>max))throw Error('履歴形式が不正です');
 return v;
}
function validateImport(v){
 if(v?.version===2)return validate(v);
 safeStructure(v);
 if(!record(v)||v.version!==1||!record(v.notes)||Object.keys(v.notes).length>5000)throw Error('対応していないバックアップ形式です');
 for(const [k,x] of Object.entries(v.notes))if(!/^[1-9][0-9]{0,15}$/.test(k)||!record(x))throw Error('旧形式の判断データが不正です');
 return v;
}
function plan(meta,owner,hash,remote,hasLocal){
 if(!meta||meta.owner!==owner)return remote?(hasLocal?'choose':'pull'):'initialize';
 if(!remote)return 'choose';
 const dirty=hash!==meta.hash;
 if(Number(remote.revision)!==meta.revision)return dirty?'conflict':'pull';
 return dirty?'push':'same';
}
// Only reconcile an append-only public baseline update. Every shared row, personal state,
 // saved search and decision history must match exactly. Otherwise keep the conflict.
function canAppendBaseline(local,remote,baseline){
 const same=(a,b)=>canonical(a)===canonical(b);
 if(local.data.length<=remote.data.length||!same(local.savedSearches||[],remote.savedSearches||[])||!same(local.decisionHistory||[],remote.decisionHistory||[]))return false;
 const locals=new Map(local.data.map(r=>[r.id,r])), remotes=new Map(remote.data.map(r=>[r.id,r])), official=new Map(baseline.data.map(r=>[r.id,r]));
 for(const r of remote.data){if(!locals.has(r.id)||!same(locals.get(r.id),r)||!same(local.state[r.id],remote.state[r.id]))return false}
 for(const r of local.data){if(!remotes.has(r.id)&&(!official.has(r.id)||!same(official.get(r.id),r)||!same(local.state[r.id],baseline.state[r.id])))return false}
 return true;
}
function employmentPolicy(value){
 const s=String(value||''),nonemployee=/業務委託|パート|アルバイト|派遣|出来高/.test(s),employee=/正社員|契約社員/.test(s);
 return nonemployee?(employee?'未分類':'▲▲'):'';
}
function lifeGrade(notes){
 const matches=[...String(notes||'').matchAll(/生活(?:可能)?(?:判定)?\s*[:：]?\s*([ABCD](?:[〜～][ABCD])?)(?![A-Za-z])/g)];
 return matches.length?matches[matches.length-1][1]:'';
}
root.JobSyncCore={canonical,comparable,validate,validateImport,MAX_BYTES,plan,canAppendBaseline,employmentPolicy,lifeGrade};
})(typeof module==='object'&&module.exports?module.exports:globalThis);
