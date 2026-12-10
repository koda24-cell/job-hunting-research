/* Private sync: deterministic comparison, independent of DOM/network. */
(function(root){
'use strict';
function canonical(v){
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 return JSON.stringify(v);
}
function comparable(v){return {version:v.version,data:v.data,state:v.state,savedSearches:v.savedSearches||[],decisionHistory:v.decisionHistory||[]}}
function validate(v){
 if(!v||v.version!==2||!Array.isArray(v.data)||v.data.length>5000||!v.state||typeof v.state!=='object'||Array.isArray(v.state))throw Error('バックアップ形式が不正です');
 const ids=new Set();
 for(const r of v.data){if(!Number.isInteger(r.id)||r.id<1||typeof r.name!=='string'||!r.name.trim()||ids.has(r.id)||!v.state[r.id]||typeof v.state[r.id]!=='object'||Array.isArray(v.state[r.id]))throw Error('企業ID・判断データが不正です');ids.add(r.id)}
 if(Object.keys(v.state).length!==ids.size)throw Error('判断データの件数不一致');
 return v;
}
function plan(meta,owner,hash,remote,hasLocal){
 if(!meta||meta.owner!==owner)return remote?(hasLocal?'choose':'pull'):'initialize';
 if(!remote)return 'choose';
 const dirty=hash!==meta.hash;
 if(Number(remote.revision)!==meta.revision)return dirty?'conflict':'pull';
 return dirty?'push':'same';
}
root.JobSyncCore={canonical,comparable,validate,plan};
})(typeof module==='object'&&module.exports?module.exports:globalThis);
