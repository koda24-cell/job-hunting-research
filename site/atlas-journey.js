/* Career Atlas: original bird / route / city opening. No remote assets, no auth or storage access. */
(function(){
'use strict';
const root=document.getElementById('careerIntro'),layer=root?.querySelector('.atlas-journey'),canvas=layer?.querySelector('canvas'),skip=layer?.querySelector('button');
const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const DURATION=5000, REVEAL=4250, BIRD_END=1320, LINE_END=2180;
let ctx,w=0,h=0,raf=0,begin=0,running=false,onComplete=null,revealing=false,scene=[],sky=null,scale=1;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
const ease=t=>1-Math.pow(1-clamp(t),3);
function random(seed){let x=seed>>>0;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}}
const rnd=random(20261210);
// Fixed city geometry. Building rows are staggered, with different rooflines and window layouts.
for(let i=0;i<22;i++)for(const side of [-1,1]){
 const z=9+i*7.2+rnd()*1.6,inner=4.2+rnd()*1.2,depth=3.6+rnd()*2.8,wide=3.5+rnd()*4.3,height=6+rnd()*12;
 const accent=rnd()>.7;scene.push({side,z,inner,depth,wide,height,accent,roof:rnd(),seed:Math.floor(rnd()*1000)});
 if(i%3===0)scene.push({side,z:z+1.1,inner:inner+wide+1.7,depth:depth+1,wide:4+rnd()*4,height:height+5+rnd()*8,accent:false,roof:rnd(),seed:i*7});
}
scene.sort((a,b)=>b.z-a.z);
function resize(){
 const r=root.getBoundingClientRect();w=Math.max(1,Math.round(r.width));h=Math.max(1,Math.round(r.height));
 scale=Math.min(window.devicePixelRatio||1,1.2,1440/w,900/h,Math.sqrt(900000/(w*h)));
 canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
 sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#07141c');sky.addColorStop(.53,'#294548');sky.addColorStop(1,'#0d222b');
}
function polygon(points,fill,stroke){
 if(points.some(p=>!p||!Number.isFinite(p[0])||!Number.isFinite(p[1])))return;
 ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();
 if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.6;ctx.stroke()}
}
function baseSky(){
 ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
 const glow=ctx.createRadialGradient(w*.5,h*.47,0,w*.5,h*.47,Math.max(w,h)*.48);
 glow.addColorStop(0,'#d8cda52c');glow.addColorStop(.38,'#7cb8ab0c');glow.addColorStop(1,'#07141c00');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
}
function bird(t){
 const p=clamp(t/BIRD_END),x=mix(-w*.10,w*1.16,p),y=h*(.63-.40*p+.035*Math.sin(p*Math.PI*2));
 const s=Math.min(w,h)*(.155-.027*p),flap=Math.sin(p*Math.PI*5.4),lift=flap*.42;
 ctx.save();ctx.translate(x,y);ctx.rotate(-.24-.10*Math.sin(p*Math.PI));ctx.scale(s,s);
 // Curved silhouette: two articulated wings, body, head and forked tail.
 ctx.fillStyle='#e6ddbd';ctx.beginPath();
 ctx.moveTo(.46,-.025);ctx.bezierCurveTo(.30,-.11,.16,-.10,.035,-.05);
 ctx.bezierCurveTo(-.12,-.29-lift,-.39,-.57-lift,-.94,-.35-lift);
 ctx.bezierCurveTo(-.67,-.28-lift,-.48,-.05,-.31,.035);
 ctx.bezierCurveTo(-.53,.18,-.80,.28+lift*.5,-.88,.57+lift*.6);
 ctx.bezierCurveTo(-.42,.38+lift*.55,-.19,.22,-.03,.085);
 ctx.bezierCurveTo(-.15,.19,-.37,.21,-.52,.26);
 ctx.lineTo(-.33,.08);ctx.lineTo(-.55,.035);
 ctx.bezierCurveTo(-.25,.015,-.12,-.02,.10,-.055);
 ctx.bezierCurveTo(.21,-.095,.32,-.10,.39,-.055);ctx.lineTo(.52,-.025);ctx.closePath();ctx.fill();
 ctx.strokeStyle='#fff6d8b0';ctx.lineWidth=.009;ctx.beginPath();ctx.moveTo(-.29,.035);ctx.quadraticCurveTo(-.46,-.19-lift,-.78,-.32-lift);ctx.stroke();ctx.restore();
}
function route(t){
 const p=smooth((t-BIRD_END)/(LINE_END-BIRD_END)),points=[[0,h*.78],[w*.18,h*.74],[w*.37,h*.62],[w*.5,h*.48]];
 ctx.lineWidth=Math.max(1,Math.min(w,h)*.002);ctx.strokeStyle='#e4d4a9';ctx.beginPath();ctx.moveTo(...points[0]);let left=p*3,tip=points[0];
 for(let i=0;i<3;i++){const q=clamp(left-i);if(q<=0)break;tip=[mix(points[i][0],points[i+1][0],q),mix(points[i][1],points[i+1][1],q)];ctx.lineTo(...tip);if(q<1)break}
 ctx.stroke();ctx.fillStyle='#f5e8c2';ctx.beginPath();ctx.arc(tip[0],tip[1],Math.max(1.4,h*.003),0,Math.PI*2);ctx.fill();
 const glow=ctx.createRadialGradient(...tip,0,...tip,Math.max(12,h*.045));glow.addColorStop(0,'#f7e8b54f');glow.addColorStop(1,'#f7e8b500');ctx.fillStyle=glow;ctx.fillRect(tip[0]-h*.06,tip[1]-h*.06,h*.12,h*.12);
}
function city(t){
 const p=clamp((t-1990)/(REVEAL-1990)),progress=p*.82+.18*smooth(p);
 const camera=progress*137,eye=2.7+.38*Math.sin(p*Math.PI),f=h*.94,cx=w*.5,cy=h*.48;
 function project(x,y,z){const d=z-camera;if(d<=.65)return null;return [cx+x*f/d,cy-(y-eye)*f/d]}
 const enter=smooth((t-1990)/430);
 ctx.save();ctx.globalAlpha=enter;
 // Perspective ground and vanishing-point road. No independent animated DOM nodes.
 polygon([[0,h],[w,h],[w*.51,cy],[w*.49,cy]],'#0b1c24');
 for(const side of [-1,1]){
  ctx.strokeStyle='#c2c2a864';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx,cy);
  const q=project(side*3.9,0,camera+3);ctx.lineTo(q[0],q[1]);ctx.stroke();
 }
 for(let i=0;i<30;i++){
  const z=Math.floor(camera/5)*5+5*i+5,near=project(0,.012,z),far=project(0,.012,z+2.3);
  if(!near||!far)continue;ctx.strokeStyle='#e0d3a8a0';ctx.lineWidth=clamp(f/(z-camera)*.018,.45,2.2);ctx.beginPath();ctx.moveTo(...near);ctx.lineTo(...far);ctx.stroke();
 }
 for(const b of scene){
  const d=b.z-camera;if(d<.85||d>155)continue;
  const ix=b.side*b.inner,ox=b.side*(b.inner+b.wide),z=b.z,zz=z+b.depth,H=b.height;
  const a=project(ix,0,z),aa=project(ix,H,z),c=project(ix,0,zz),cc=project(ix,H,zz),o=project(ox,0,z),oo=project(ox,H,z);
  if(!a||!aa||!c||!cc||!o||!oo)continue;
  if(Math.min(a[0],o[0],c[0])>w+10||Math.max(a[0],o[0],c[0])<-10)continue;
  const fog=clamp(d/140),base=Math.round(mix(17,38,fog)),front='rgb('+base+','+(base+15)+','+(base+20)+')',wall='rgb('+(base+5)+','+(base+22)+','+(base+24)+')';
  polygon([a,o,oo,aa],front,'#67817c66');polygon([a,c,cc,aa],wall,'#91aba07a');
  if(b.roof>.48){
   const top=H+Math.min(1.7,H*.13),r1=project(ix,top,z+b.depth*.22),r2=project(ox,top,z+b.depth*.22);
   polygon([aa,oo,r2,r1],'#283f43','#9eb2a266');
   if(b.roof>.82){const mast=project((ix+ox)*.5,top+2,z+b.depth*.22),bottom=project((ix+ox)*.5,top,z+b.depth*.22);if(mast&&bottom){ctx.strokeStyle='#b3beb077';ctx.beginPath();ctx.moveTo(...bottom);ctx.lineTo(...mast);ctx.stroke()}}
  }
  // Window strips in perspective; no expensive shadows, filters or individual objects.
  if(d<78){
   const floors=Math.min(10,Math.floor(H/1.35)),cols=Math.min(4,Math.max(2,Math.floor(b.depth/1.25)));
   ctx.beginPath();
   for(let j=1;j<floors;j++)for(let k=0;k<cols;k++){
    if((j*17+k*13+b.seed)%7>3)continue;
    const y=j*H/floors,z0=z+(k+.18)*b.depth/cols,z1=z+(k+.67)*b.depth/cols,y1=y+.36;
    const ps=[project(ix,y,z0),project(ix,y,z1),project(ix,y1,z1),project(ix,y1,z0)];if(ps.some(v=>!v))continue;
    ctx.moveTo(...ps[0]);for(let q=1;q<4;q++)ctx.lineTo(...ps[q]);ctx.closePath();
   }
   ctx.fillStyle=b.accent?'#d8c69580':'#86b9ac58';ctx.fill();
  }
 }
 ctx.restore();
 // Destination light stays subtle, then expands into the actual home.
 const light=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(20,h*(.075+.42*smooth((p-.7)/.3))));
 light.addColorStop(0,'#e9e3c2b3');light.addColorStop(.21,'#b9d9c454');light.addColorStop(1,'#e9e3c200');ctx.globalAlpha=enter;ctx.fillStyle=light;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;
}
function setUnderlying(disabled){
 for(const el of root.querySelectorAll('.atlas-top,.atlas-body,.atlas-bottom'))el.inert=disabled;
}
function finish(reason,notify=true){
 if(!running)return;
 running=false;if(raf){cancelAnimationFrame(raf);raf=0}
 layer.hidden=true;layer.dataset.phase=reason;canvas.style.opacity='1';
 root.classList.remove('atlas-journey-active','atlas-journey-reveal','atlas-first-opening');
 setUnderlying(false);const cb=onComplete;onComplete=null;revealing=false;
 if(notify&&root.open){root.querySelector('#atlasStart')?.focus({preventScroll:true});cb?.()}
}
function frame(now){
 raf=0;if(!running)return;
 if(!root.open){finish('stopped',false);return}
 const t=Math.max(0,now-begin);
 if(t>=DURATION){finish('done');return}
 try{
  baseSky();let phase;
  if(t<BIRD_END){phase='bird';bird(t)}
  else if(t<LINE_END){phase='line';if(t>=1990)city(t);route(t)}
  else{phase=t<REVEAL?'city':'reveal';city(t)}
  if(t>=REVEAL){
   if(!revealing){revealing=true;root.classList.remove('atlas-first-opening');root.classList.add('atlas-journey-reveal')}
   canvas.style.opacity=String(1-smooth((t-REVEAL)/(DURATION-REVEAL)));
  }
  if(layer.dataset.phase!==phase)layer.dataset.phase=phase;
  raf=requestAnimationFrame(frame);
 }catch(_){finish('fallback')}
}
function start(callback){
 if(running||!root?.open||!layer||!canvas||!skip||motion?.matches||document.hidden)return false;
 try{
  ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return false;
  resize();running=true;revealing=false;onComplete=callback;
  root.classList.add('atlas-journey-active');setUnderlying(true);layer.hidden=false;canvas.style.opacity='1';
  baseSky();bird(0);layer.dataset.phase='bird';begin=performance.now();
  skip.focus({preventScroll:true});raf=requestAnimationFrame(frame);return true;
 }catch(_){if(running)finish('fallback',false);return false}
}
function stop(){finish('stopped',false)}
skip?.addEventListener('click',()=>finish('skipped'));
root?.addEventListener('close',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)finish('skipped')});
motion?.addEventListener?.('change',()=>{if(motion.matches)finish('skipped')});
window.addEventListener('resize',()=>{if(running){try{resize()}catch(_){finish('fallback')}}},{passive:true});
globalThis.AtlasJourney={start,stop,isRunning:()=>running,skip:()=>finish('skipped')};
})();
