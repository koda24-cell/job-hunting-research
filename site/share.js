'use strict';
/* Shared view has no auth client, storage API, editing or network writes. */
(async()=>{
 const $=id=>document.getElementById(id), C=globalThis.JobSyncCore;
 const start=performance.now(),res=await fetch('./shared-jobs.json',{cache:'no-cache'});if(!res.ok)throw Error('求人情報を取得できません');
 const raw=await res.json();
 const fields=['id','name','job','address','salary','benefits','hours','requirements','work','employment','monthly','days','tags','regions','verified','sources','recruitmentStatus','statusCheckedAt','statusNote'];
 const rows=raw.map(r=>Object.fromEntries(fields.map(k=>[k,r[k]])));
 const norm=s=>String(s??'').normalize('NFKC').toLowerCase();
 const indexes=rows.map(r=>({r,text:norm(fields.map(k=>r[k]).join(' ')),policy:C.employmentPolicy(r.employment)}));
 const el=(name,value)=>{const e=document.createElement(name);e.textContent=value??'';return e};
 for(const region of [...new Set(rows.flatMap(r=>r.regions||[]))].sort()){const o=el('option',region);o.value=region;$('region').append(o)}
 let page=0;const size=30;
 function grade(r){const region=$('budget').value==='auto'?(r.regions?.includes('東京')?'東京':r.regions?.some(x=>['名古屋','刈谷','安城','岡崎','西尾','豊田','小牧','愛知'].includes(x))?'愛知':null):$('budget').value;
  if(!region)return '地域別予算未設定（東京・愛知を選択可）';
  if(!r.monthly||C.employmentPolicy(r.employment))return 'D（給与不明または非社員・混在のため社員手取り比較対象外）';
  const net=C.estimateEmployeeNet(r.monthly,region),budget=region==='東京'?22.5:16,delta=net-budget,g=delta>=5.5?'A':delta>=2.5?'B':delta>=-3?'C':'D';
  return region+'手取り下限概算 '+net.toFixed(1)+'万円／生活判定 '+g+'（月予算 '+budget+'万円）';
 }
 function render(){const t=performance.now(),q=norm($('q').value).trim().split(/\s+/).filter(Boolean),p=$('policy').value,reg=$('region').value;
  const filtered=indexes.filter(x=>q.every(v=>x.text.includes(v))&&(!reg||x.r.regions?.includes(reg))&&(!p||(p==='employee'?!x.policy:x.policy===p))&&!($('hideClosed')?.checked&&x.r.recruitmentStatus));
  if($('sort').value==='salary')filtered.sort((a,b)=>(b.r.monthly??-1)-(a.r.monthly??-1));
  page=Math.min(page,Math.max(0,Math.ceil(filtered.length/size)-1));const body=$('rows');body.replaceChildren();
  for(const {r,policy} of filtered.slice(page*size,(page+1)*size)){const tr=el('tr');if(r.recruitmentStatus){tr.className='recruitment-closed';tr.title=(r.statusNote||'')+(r.statusCheckedAt?'（確認日 '+r.statusCheckedAt+'）':'')}for(const parts of [[r.name,(r.recruitmentStatus?(r.recruitmentStatus==='deadline'?'【掲載期限経過】':'【募集終了】'):'')+r.job,'ID '+r.id],[r.salary,grade(r)],[r.address,r.employment,policy?'雇用判定 '+policy:''],[r.hours,r.requirements],[r.work,r.benefits,r.verified]]){const td=el('td');for(let i=0;i<parts.length;i++)if(parts[i])td.append(el(i===0&&tr.children.length===0?'b':'p',parts[i]));tr.append(td)}for(const url of r.sources||[]){try{const u=new URL(url);if(u.protocol!=='https:')continue;const a=el('a','求人情報の出典');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';tr.lastElementChild.append(el('p',''),a)}catch{}}body.append(tr)}
  $('count').textContent='公開求人原本 '+rows.length+'件 ／ 該当 '+filtered.length+'件 ／ 表示 '+(filtered.length?page*size+1:0)+'–'+Math.min(filtered.length,(page+1)*size)+'件';
  $('page').textContent=(page+1)+' / '+Math.max(1,Math.ceil(filtered.length/size));$('prev').disabled=page===0;$('next').disabled=(page+1)*size>=filtered.length;
  performance.measure('share-filter',{start:t,end:performance.now()});
 }
 for(const id of ['q','region','policy','budget','sort','hideClosed'])$(id).addEventListener(id==='q'?'input':'change',()=>{page=0;render()});
 $('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()};render();performance.measure('share-initial',{start,end:performance.now()});
})().catch(e=>{document.getElementById('error').textContent='読み込み失敗：'+String(e.message||e);});
