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
 return nonemployee?(employee?'未分類':'▲▲'):employee?'':'未分類';
}
function lifeGrade(notes){
 const matches=[...String(notes||'').matchAll(/生活(?:可能)?(?:判定)?\s*[:：]?\s*([ABCD](?:[〜～][ABCD])?)(?![A-Za-z])/g)];
 return matches.length?matches[matches.length-1][1]:'';
}

// Merge plan is pure: no storage or network. The two exact input snapshots are
// archived before applying any plan. Same-ID different-name rows are never dropped.
function mergeSnapshots(local,remote,baseline,neutral,preference='local'){
 validate(local);validate(remote);
 if(!['local','remote'].includes(preference))throw Error('invalid preference');
 const clone=v=>JSON.parse(JSON.stringify(v)),same=(a,b)=>canonical(a)===canonical(b);
 const base=new Map(baseline.map(r=>[r.id,r])),L=new Map(local.data.map(r=>[r.id,r])),R=new Map(remote.data.map(r=>[r.id,r]));
 const occupied=new Set([...base.keys(),...L.keys(),...R.keys()]);let next=Math.max(0,...occupied)+1;
 const rows=new Map(),states={},conflicts=[],remaps={local:{},remote:{}};
 const stats={baseline:base.size,localOnly:0,remoteOnly:0,rowDiff:0,stateDiff:0,collisions:0,discardedRows:0};
 const name=r=>r.name.normalize('NFKC').toLowerCase();
 const union=(a,b)=>{const seen=new Set();return [...a,...b].filter(x=>{const k=canonical(x);if(seen.has(k))return false;seen.add(k);return true})};
 const text=(a,b)=>!a?b||'':!b||a===b?a:a+'\n\n【クラウド側】\n'+b;
 function mergeState(a,b,id,label){
  if(!a)return clone(b||neutral);if(!b)return clone(a);
  const out={};for(const k of new Set([...Object.keys(neutral),...Object.keys(a),...Object.keys(b)])){
   const x=a[k]??neutral[k],y=b[k]??neutral[k];
   if(same(x,y)){if(x!==undefined)out[k]=clone(x);continue}
   conflicts.push({id,name:label,field:k,local:x??null,remote:y??null});
   if(k==='memo'||k==='reasonDetail')out[k]=text(x,y);
   else if(k==='reasons')out[k]=union(x||[],y||[]);
   else if(k==='highlights'){out[k]={};for(const field of new Set([...Object.keys(x||{}),...Object.keys(y||{})])){const marks=union(x?.[field]||[],y?.[field]||[]);if(marks.length>300)throw Error('マーカー上限超過：変更なし');out[k][field]=marks}}
   else {const selected=preference==='local'?x:y;if(selected!==undefined)out[k]=clone(selected)}
  }return out;
 }
 function add(row,st,side,old){let id=row.id;if(rows.has(id)){while(occupied.has(next))next++;id=next++;occupied.add(id);stats.collisions++;}if(side)remaps[side][old]=id;rows.set(id,{...clone(row),id});states[id]=clone(st||neutral);return id}
 for(const id of [...occupied]){
  const l=L.get(id),r=R.get(id),b=base.get(id);
  if(l&&!r)stats.localOnly++;if(r&&!l)stats.remoteOnly++;
  if(l&&r){if(!same(l,r))stats.rowDiff++;if(!same(local.state[id],remote.state[id]))stats.stateDiff++}
  if(b){
   const lm=l&&name(l)===name(b),rm=r&&name(r)===name(b);
   add(b,mergeState(lm?local.state[id]:null,rm?remote.state[id]:null,id,b.name));
   if(lm)remaps.local[id]=id;if(rm)remaps.remote[id]=id;
   if(l&&!lm){if(r&&!rm&&name(l)===name(r)){const n=add(preference==='local'?l:r,mergeState(local.state[id],remote.state[id],id,l.name),'local',id);remaps.remote[id]=n}else add(l,local.state[id],'local',id)}
   if(r&&!rm&&!(l&&!lm&&name(l)===name(r)))add(r,remote.state[id],'remote',id);
  }else if(l&&r&&name(l)===name(r)){const n=add(preference==='local'?l:r,mergeState(local.state[id],remote.state[id],id,l.name),'local',id);remaps.remote[id]=n}
  else {if(l)add(l,local.state[id],'local',id);if(r)add(r,remote.state[id],'remote',id)}
 }
 const searches=union(local.savedSearches||[],remote.savedSearches||[]);
 const histories=union(...['local','remote'].map(side=>(side==='local'?local:remote).decisionHistory?.map(h=>({...h,id:remaps[side][h.id]??h.id}))||[]));
 // Application limits are intentionally respected. Full originals remain in archives.
 const payload={version:2,data:[...rows.values()].sort((a,b)=>a.id-b.id),state:states,savedSearches:searches.slice(0,100),decisionHistory:histories.slice(-50)};
 stats.total=rows.size;stats.archivedSearches=Math.max(0,searches.length-100);stats.archivedHistory=Math.max(0,histories.length-50);
 validate(payload);return {payload,stats,conflicts};
}
function backupPair(local,remote){validate(local);validate(remote);return {local:JSON.stringify(local),remote:JSON.stringify(remote)}}
function estimateEmployeeNet(monthly,region='愛知'){const annual=monthly*12;const rate=({東京:.1469,大阪:.1483,愛知:.1473})[region]??.1473;const social=annual*rate;const deduction=annual<=220?74:annual<=360?annual*.3+8:annual<=660?annual*.2+44:annual<=850?annual*.1+110:195;const income=Math.max(0,annual-deduction);const taxable=Math.max(0,income-social-(income<=489?104:income<=655?67:62));const tax=(taxable<=195?taxable*.05:taxable<=330?taxable*.1-9.75:taxable<=695?taxable*.2-42.75:taxable<=900?taxable*.23-63.6:taxable<=1800?taxable*.33-153.6:taxable<=4000?taxable*.4-279.6:taxable*.45-479.6)*1.021;const residentDeduction=annual<=190?65:annual<=360?annual*.3+8:annual<=660?annual*.2+44:annual<=850?annual*.1+110:195;const resident=Math.max(0,annual-residentDeduction-social-43)*.1+.5;return Math.max(0,(annual-social-tax-resident)/12)}

// v2-compatible sparse snapshots: only exact, neutral public rows may be omitted.
// Old clients can import the ordinary data/state pair and restore missing public rows.
// Preserve ordering in current clients; private rows, edited rows and all non-neutral states stay intact.
function compactCatalog(snapshot,baseline,neutral){
 validate(snapshot);
 const originals=new Map(baseline.map(r=>[r.id,r])),same=(a,b)=>canonical(a)===canonical(b),data=[],state={},omitted=[];
 const referenced=new Set((snapshot.decisionHistory||[]).map(x=>x.id));
 for(const r of snapshot.data){
  if(!referenced.has(r.id)&&originals.has(r.id)&&same(r,originals.get(r.id))&&same(snapshot.state[r.id],neutral)){omitted.push(r.id);continue}
  data.push(r);state[r.id]=snapshot.state[r.id];
 }
 if(!omitted.length)return snapshot;
 const out={...snapshot,data,state,catalogOmitted:omitted,catalogOrder:snapshot.data.map(r=>r.id)};
 return validate(out);
}
function expandCatalog(snapshot,baseline,neutral){
 validate(snapshot);if(snapshot.catalogOmitted===undefined)return snapshot;
 const ids=new Set(snapshot.data.map(r=>r.id)),missing=snapshot.catalogOmitted,order=snapshot.catalogOrder;
 if(!Array.isArray(missing)||!Array.isArray(order)||missing.some(id=>!Number.isSafeInteger(id)||id<1||ids.has(id))||new Set(missing).size!==missing.length||new Set(order).size!==order.length||order.length!==ids.size+missing.length||order.some(id=>!ids.has(id)&&!missing.includes(id)))throw Error('共通求人参照が不正です');
 const catalog=new Map(baseline.map(r=>[r.id,r])),rows=new Map(snapshot.data.map(r=>[r.id,r])),state={...snapshot.state};
 for(const id of missing)if(catalog.has(id)){rows.set(id,catalog.get(id));state[id]=JSON.parse(JSON.stringify(neutral))}
 const out={...snapshot,data:order.filter(id=>rows.has(id)).map(id=>rows.get(id)),state};delete out.catalogOmitted;delete out.catalogOrder;
 return validate(out);
}

root.JobSyncCore={estimateEmployeeNet,compactCatalog,expandCatalog,canonical,comparable,validate,validateImport,MAX_BYTES,plan,canAppendBaseline,employmentPolicy,lifeGrade,mergeSnapshots,backupPair};
})(typeof module==='object'&&module.exports?module.exports:globalThis);

