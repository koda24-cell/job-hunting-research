// Publish only the explicitly allowed common job fields, never account snapshots or sourceNotes.
const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('site/app.js','utf8'),seed=JSON.parse(app.match(/const seed=(\[[^\n]+\]);/)[1]);
const fields=['id','name','job','address','salary','benefits','hours','requirements','work','employment','monthly','days','tags','regions','verified'];
const personal=/樹神|壮一郎|本人の苦手|本人の過去|本人の希望|本人の卒業|本人が希望|本人は|本人の制作経験|個人ゲーム開発|就活サイト構築|トヨタ生産技術系派遣経験|本人のSNS|本人のイラスト|応募済み|ポートフォリオ提出済み/;
const safe=v=>typeof v==='string'?v.split(/(?<=。)|\n/).filter(s=>!personal.test(s)).join(''):v;
const urls=r=>[...new Set((r.notes||'').match(/https:\/\/[^\s<>「」]+/g)||[])].filter(raw=>{try{const u=new URL(raw);return !u.username&&!u.password&&!u.hash&&!/google.*drive|gmail|supabase|chatgpt|github|notion|dropbox/i.test(u.hostname)&&![...u.searchParams.keys()].some(k=>/token|email|session|auth|password|account|candidate/i.test(k))}catch{return false}}).slice(0,8);
// Recruitment status is shared job metadata, not a personal application state.
const recruitment=r=>['closed','deadline'].includes(r.recruitmentStatus)&&/^\d{4}-\d{2}-\d{2}$/.test(r.statusCheckedAt||'')?{recruitmentStatus:r.recruitmentStatus,statusCheckedAt:r.statusCheckedAt,statusNote:safe(typeof r.statusNote==='string'?r.statusNote:'')}:{};
const rows=seed.map(r=>({...Object.fromEntries(fields.map(k=>[k,safe(r[k])])),sources:urls(r),...recruitment(r)}));
assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
assert(rows.every(r=>r.name&&r.job));
const raw=JSON.stringify(rows)+'\n';
if(process.argv.includes('--check'))assert.equal(fs.readFileSync('site/shared-jobs.json','utf8'),raw,'Regenerate shared catalog after modifying app.js');
else fs.writeFileSync('site/shared-jobs.json',raw);
console.log('Shared catalog:',rows.length,'rows,',Buffer.byteLength(raw),'bytes; no notes, state, sourceNotes or account data.');
