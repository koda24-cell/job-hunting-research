/* Career Atlas. All artwork is drawn locally on a bounded Canvas 2D surface. */
(function(){
'use strict';
const root=document.getElementById('careerIntro'),layer=root?.querySelector('.atlas-journey');
const canvas=layer?.querySelector('canvas'),skip=layer?.querySelector('button');
const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const DURATION=5000, REVEAL=4300, BIRD_END=1300, LINE_END=2100, CITY_START=1820;
const NEAR=.75, FAR=145, PIXEL_BUDGET=900000;
const MAX_FRAME_ADVANCE=120, MAX_STALL_CREDIT=3000;
let ctx,w,h,f,cx,cy,camera,eye,sky,skyArt,arrivalPlate,arrivalPoint,ground,routePoints,birdColor,budget,previousFrame,slowFrames,stallCredit;
let raf=0,begin=0,running=false,onComplete=null;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
function random(seed){
 let x=seed>>>0;
 return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296};
}
const rnd=random(20261210);

// Each block has its own footprint. The setbacks are individual solid volumes.
const buildings=[];
function building(row,x0,x1,z0,z1,y0,y1,style,windows=true){
 const panes=[[],[]], side=x0>0?x0:x1;
 if(windows){
  const floors=Math.floor((y1-y0)/1.55);
  const cols=Math.max(1,Math.floor((z1-z0)/(style===1?1.55:1.05)));
  for(let floor=0;floor<floors;floor++){
   const bottom=y0+(floor+.52)*1.55;
   for(let col=0;col<cols;col++){
    const light=rnd();
    if(light<.23)continue;
    const depth=(z1-z0)/cols;
    panes[Number(light>.84)].push([z0+(col+.19)*depth,z0+(col+.72)*depth,bottom,bottom+(style===1?.8:.56)]);
   }
  }
 }
 buildings.push({row,x0,x1,z0,z1,y0,y1,side,style,panes});
}
for(let row=0;row<2;row++){
 for(const sign of [-1,1]){
  let z=10+row*5+rnd()*4;
  while(z<243){
   const style=Math.floor(rnd()*4),depth=4.4+rnd()*6.3;
   const inner=row?18+rnd()*5:4.85+rnd()*2.1;
   const width=(style===1?4:6)+rnd()*4;
   const height=[6,16,11,4][style]+rnd()*[4,12,8,3][style]+row*7;
   const a=sign*inner,b=sign*(inner+width),x0=Math.min(a,b),x1=Math.max(a,b);
   building(row,x0,x1,z,z+depth,0,height,style);
   if(style===1||style===2){
    const setback=style===1?1.1:.45;
    const crown=height+(style===1?4.2:1.05);
    building(row,x0+setback,x1-setback,z+setback,z+depth-setback,height,crown,style,false);
    if(style===1)building(row,x0+1.7,x1-1.7,z+1.55,z+depth-1.55,crown,crown+2.2,style,false);
   }
   z+=depth+2.1+rnd()*3;
  }
 }
}
// Each ray encounters the inner row first. Within a row, paint back to front.
buildings.sort((a,b)=>b.row-a.row||b.z0-a.z0);
const palette=[
 [[42,61,64],[24,43,49],[79,99,97]],
 [[33,59,63],[18,40,50],[78,111,108]],
 [[59,68,65],[35,50,55],[106,114,98]],
 [[26,49,55],[19,36,46],[72,92,94]]
];
const haze=[85,117,114];
const colors=palette.map(faces=>faces.map(rgb=>Array.from({length:32},(_,i)=>
 'rgb('+rgb.map((v,k)=>Math.round(mix(v,haze[k],i/31))).join(',')+')'
)));
const glass=Array.from({length:32},(_,i)=>
 ['rgba(151,205,198,'+mix(.47,.05,i/31)+')','rgba(255,218,155,'+mix(.83,.08,i/31)+')']
);

function radial(c,x,y,r,stops){
 const gradient=c.createRadialGradient(x,y,0,x,y,r);
 for(const [at,color] of stops)gradient.addColorStop(at,color);
 return gradient;
}
function cubic(a,b,c,d,t){
 const u=1-t;
 return a*u*u*u+3*b*u*u*t+3*c*u*t*t+d*t*t*t;
}
function resize(){
 const r=root.getBoundingClientRect();
 w=Math.max(1,Math.round(r.width));h=Math.max(1,Math.round(r.height));
 cx=w*.5;cy=h*.49;
 f=Math.min(h*.86,w*1.33);
 const scale=Math.min(devicePixelRatio||1,1.2,1560/w,950/h,Math.sqrt(budget/(w*h)));
 canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
 ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
 arrivalPlate=null;arrivalPoint=null;
 prepareSky();

 ground=ctx.createLinearGradient(0,cy,0,h);
 ground.addColorStop(0,'#526e6e');ground.addColorStop(.27,'#233e48');ground.addColorStop(1,'#091c29');
 birdColor=ctx.createLinearGradient(-1,-.7,.38,.42);
 birdColor.addColorStop(0,'#879ea1');birdColor.addColorStop(.47,'#e4d6ad');birdColor.addColorStop(1,'#3e5159');
 routePoints=Array.from({length:173},(_,i)=>{
  const q=i/172;
  if(q<=.5){
   const u=q*2;
   return [w*cubic(-.19,.13,.67,1.25,u),h*cubic(.67,.69,.39,.24,u)];
  }
  const u=(q-.5)*2;
  return [w*cubic(1.25,1.48,.51,.5,u),h*cubic(.24,.18,.26,.49,u)];
 });
}
function prepareSky(){
 sky=document.createElement('canvas');
 sky.width=canvas.width;sky.height=canvas.height;
 const paint=sky.getContext('2d',{alpha:false});
 paint.scale(sky.width/w,sky.height/h);
 const dusk=paint.createLinearGradient(0,0,0,h);
 dusk.addColorStop(0,'#071722');dusk.addColorStop(.37,'#203c48');
 dusk.addColorStop(.59,'#516b68');dusk.addColorStop(1,'#0b2630');
 paint.fillStyle=dusk;paint.fillRect(0,0,w,h);
 paint.globalAlpha=.62;skyArt=globalThis.AtlasScene?.paintSky(paint,w,h);paint.globalAlpha=1;
 const glow=radial(paint,cx,cy,h*.69,[[0,'#e5c89480'],[.34,'#a3b6a747'],[1,'#738f8e00']]);
 paint.save();paint.translate(cx,cy);paint.scale(Math.max(1,w/h),.58);paint.translate(-cx,-cy);
 paint.fillStyle=glow;paint.fillRect(cx-h*.7,cy-h*.7,h*1.4,h*1.4);paint.restore();
 const grain=random(92);
 for(let i=0;i<36;i++){
  const y=h*(.22+grain()*.44),x=grain()*w,radius=w*(.09+grain()*.28);
  paint.save();paint.translate(x,y);paint.scale(1,.035+grain()*.035);
  paint.fillStyle=radial(paint,0,0,radius,[[0,i%3?'#a5bdb419':'#102e4057'],[1,'#859f9800']]);
  paint.fillRect(-radius,-radius,2*radius,2*radius);paint.restore();
 }
 const vignette=radial(paint,cx,cy,Math.hypot(cx,h*.56),[[.27,'#05121d00'],[1,'#050c1873']]);
 paint.fillStyle=vignette;paint.fillRect(0,0,w,h);

}
function prepareArrival(){
 if(arrivalPlate||!globalThis.AtlasScene?.loaded())return;
 const plate=document.createElement('canvas');plate.width=canvas.width;plate.height=canvas.height;
 const paint=plate.getContext('2d',{alpha:false});
 if(!paint)return;
 paint.scale(plate.width/w,plate.height/h);
 if(globalThis.AtlasScene.paint(paint,w,h))arrivalPlate=plate;
}
function flight(t){
 return t<BIRD_END?.5*(.7*t/BIRD_END+.3*(t/BIRD_END)**2):
 .5+.5*(1-(1-clamp((t-BIRD_END)/(LINE_END-BIRD_END)))**1.75);
}
function route(q,t){
 const tip=q*(routePoints.length-1);
 const first=Math.max(0,Math.floor(tip-50));
 const fade=1-smooth((t-LINE_END)/510);
 if(fade<=0)return;
 for(let band=0;band<5;band++){
  const start=Math.max(first,Math.floor(tip-(5-band)*10));
  const end=Math.floor(tip-(4-band)*10);
  if(end<=start)continue;
  ctx.beginPath();ctx.moveTo(...routePoints[start]);
  for(let i=start+1;i<=end;i++)ctx.lineTo(...routePoints[i]);
  ctx.globalAlpha=fade*(.16+band*.2)*smooth(q*13);
  ctx.strokeStyle='#b3aa7450';ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle='#f4deb1';ctx.lineWidth=1.05;ctx.stroke();
 }
 const index=Math.floor(tip),a=routePoints[index],b=routePoints[index+1]||a;
 const x=mix(a[0],b[0],tip-index),y=mix(a[1],b[1],tip-index);
 const radius=Math.max(10,Math.min(w,h)*.046);
 ctx.globalAlpha=fade*smooth(q*13);
 ctx.fillStyle=radial(ctx,x,y,radius,[[0,'#fff2c8'],[.13,'#eed49298'],[.42,'#c8b68028'],[1,'#dcc79c00']]);
 ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
 ctx.globalAlpha=1;
}

function wing(flap,far){
 const shoulder=flap*(far?.81:1);
 const wrist=flap*.48;
 ctx.save();
 ctx.rotate(shoulder);
 if(far)ctx.scale(.79,-.79);
 // The outer feathers trail the wrist, with overlapping tips and individual notches.
 const lift=wrist*.25;
 ctx.beginPath();ctx.moveTo(.06,.04);
 ctx.bezierCurveTo(.12,-.16,-.02,-.42,-.3,-.60);
 ctx.bezierCurveTo(-.48,-.74+lift,-.8,-.91+lift,-1.02,-.88+lift);
 ctx.quadraticCurveTo(-.94,-.8+lift,-.76,-.71+lift);
 ctx.quadraticCurveTo(-.96,-.78+lift,-.99,-.73+lift);
 ctx.quadraticCurveTo(-.88,-.65+lift,-.69,-.59+lift);
 ctx.quadraticCurveTo(-.91,-.64+lift,-.92,-.59+lift);
 ctx.quadraticCurveTo(-.78,-.51+lift,-.58,-.47+lift);
 ctx.quadraticCurveTo(-.77,-.51+lift,-.77,-.46+lift);
 ctx.bezierCurveTo(-.61,-.35,-.49,-.36,-.39,-.27);
 ctx.bezierCurveTo(-.25,-.19,-.22,-.06,-.18,.062);
 ctx.closePath();
 ctx.fillStyle=far?'#768c8b':birdColor;ctx.fill();
 ctx.strokeStyle=far?'#cbbd926e':'#fff0c8a3';ctx.lineWidth=.012;
 ctx.beginPath();ctx.moveTo(.018,-.025);
 ctx.quadraticCurveTo(.045,-.46,-.83,-.81+lift);ctx.stroke();
 ctx.restore();
}
function bird(t,q){
 const index=Math.floor(q*172),a=routePoints[index],b=routePoints[index+1];
 const x=mix(a[0],b[0],q*172-index),y=mix(a[1],b[1],q*172-index);
 const size=Math.min(w*.27,h*.23)*(1-.36*t/BIRD_END);
 if(x+size*1.25<0||x-size*1.25>w)return;
 const cycle=t*.0135, flap=Math.sin(cycle)*.52+Math.sin(cycle*2)*.10;
 ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0])+.09*Math.cos(cycle));ctx.scale(size,size);
 wing(Math.sin(cycle-.26)*.63+.14,true);
 ctx.fillStyle='#899d92';
 ctx.beginPath();ctx.moveTo(-.15,-.035);ctx.quadraticCurveTo(-.38,.02,-.62,.13);
 ctx.lineTo(-.55,.035);ctx.lineTo(-.65,-.056);ctx.quadraticCurveTo(-.4,-.065,-.15,-.076);ctx.closePath();ctx.fill();
 wing(flap,false);
 ctx.beginPath();ctx.moveTo(-.37,.045);
 ctx.bezierCurveTo(-.25,-.032,-.14,-.108,.06,-.11);
 ctx.bezierCurveTo(.17,-.102,.222,-.07,.28,-.116);
 ctx.bezierCurveTo(.35,-.17,.42,-.153,.467,-.094);
 ctx.lineTo(.56,-.072);ctx.quadraticCurveTo(.55,-.036,.49,-.04);
 ctx.bezierCurveTo(.397,-.05,.358,.008,.25,.047);
 ctx.bezierCurveTo(.11,.12,-.13,.101,-.37,.045);ctx.closePath();
 ctx.fillStyle='#d9cfad';ctx.fill();
 ctx.fillStyle='#5d655b';ctx.beginPath();ctx.arc(.415,-.108,.014,0,Math.PI*2);ctx.fill();
 ctx.restore();
}

function X(x,z){return cx+x*f/z}
function Y(y,z){return cy+(eye-y)*f/z}
function quad(ax,ay,bx,by,cx,cy,dx,dy){
 ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.lineTo(cx,cy);ctx.lineTo(dx,dy);ctx.closePath();
}
function flat(x0,x1,y,near,far,fill){
 ctx.beginPath();
 quad(X(x0,near),Y(y,near),X(x1,near),Y(y,near),X(x1,far),Y(y,far),X(x0,far),Y(y,far));
 ctx.fillStyle=fill;ctx.fill();
}
function city(t){
 const p=clamp((t-LINE_END)/(REVEAL-LINE_END));
 // Tilt towards the light in the arrival plate so the two avenues share a vanishing point.
 if(t>3080&&!arrivalPoint)arrivalPoint=globalThis.AtlasScene?.arrivalPoint(w,h);
 if(arrivalPoint){
  const alignment=smooth((t-3080)/1230);
  cx=mix(w*.5,arrivalPoint[0],alignment);
  cy=mix(h*.49,arrivalPoint[1],alignment);
 }
 camera=2+128*(.70*p+.30*smooth(p));eye=mix(13.8,4.4,smooth(p*1.3));
 const enter=smooth((t-CITY_START)/470);
 ctx.globalAlpha=enter;
 ctx.fillStyle=ground;ctx.fillRect(0,cy,w,h-cy);
 flat(-4.55,4.55,0,NEAR,FAR,'#102631');
 flat(-1.55,1.55,.008,NEAR,FAR,'#28414869');
 flat(-.33,.33,.012,NEAR,FAR,'#c8be8d12');
 for(let i=0;i<7;i++){
  const z=22+i*11-camera%11;
  const drift=Math.sin(i*2.8)*1.8;
  flat(drift-.12,drift+.12,.019,z,z+4.6,i%2?'#c1aa7460':'#8cb9b449');
 }
 for(const sign of [-1,1]){
  const edge=sign*4.55,outer=sign*7.4;
  flat(edge,outer,.19,NEAR,FAR,'#365058');
  flat(edge,edge+sign*.07,.195,NEAR,FAR,'#9da48994');
  flat(sign*3.76,sign*3.82,.015,NEAR,FAR,'#71928e85');
 }
 for(let z=6-camera%6;z<72;z+=6){
  flat(-.045,.045,.018,Math.max(NEAR,z),z+1.65,'#c4b58a99');
 }
 for(const b of buildings){
  const far=b.z1-camera,d=b.z0-camera;
  if(far<=NEAR||d>FAR)continue;
  const near=Math.max(NEAR,d);
  const xa=X(b.side,far);
  if(xa<-1||xa>w+1)continue;
  const fog=Math.round(clamp(near/FAR)*31);
  const [front,side,top]=colors[b.style];
  const n=X(b.side,near),g=Y(b.y0,near),r=Y(b.y1,near),fg=Y(b.y0,far),fr=Y(b.y1,far);
  if(d>=NEAR){
   const x1=X(b.x0,near),x2=X(b.x1,near);
   ctx.fillStyle=front[fog];ctx.fillRect(x1,r,x2-x1,g-r);
   if(d<67&&b.style===1){
    const width=x2-x1;
    ctx.fillStyle='#c5ac7424';
    ctx.fillRect(x1+width*.14,r,width*.035,g-r);
    ctx.fillRect(x1+width*.81,r,width*.035,g-r);
    if(b.y0>0){ctx.fillStyle='#efbe7880';ctx.fillRect(x1+width*.17,r,width*.66,Math.min(2,(g-r)*.18))}
   }
   if(d<48&&b.y0===0){
    ctx.fillStyle=glass[fog][0];
    const stride=(x2-x1)/5;
    const storey=(g-r)/Math.max(3,Math.round(b.y1/1.6));
    for(let y=g-storey*1.25;y>r+storey*.3;y-=storey){
     ctx.fillRect(x1+stride*.52,y,stride*.39,storey*.34);
     ctx.fillRect(x2-stride*.98,y,stride*.42,storey*.34);
    }
   }
  }
  ctx.beginPath();quad(n,g,xa,fg,xa,fr,n,r);ctx.fillStyle=side[fog];ctx.fill();
  if(near<71&&b.y0===0){
   const band=b.y1-(b.style===1?1.4:.42);
   ctx.beginPath();
   quad(n,Y(band,near),xa,Y(band,far),xa,Y(band+.17,far),n,Y(band+.17,near));
   ctx.fillStyle=b.style===1?'#d7b87956':'#99b6ad4a';ctx.fill();
  }
  if(b.y1<eye)flat(b.x0,b.x1,b.y1,near,far,top[fog]);
  if(near<(budget===PIXEL_BUDGET?76:49)){
   for(let group=0;group<2;group++){
    ctx.beginPath();
    for(const [z0,z1,y0,y1] of b.panes[group]){
     const farPane=z1-camera;
     if(farPane<=NEAR)continue;
     const nearPane=Math.max(NEAR,z0-camera),l=X(b.side,nearPane),r=X(b.side,farPane);
     if(Math.max(l,r)<0||Math.min(l,r)>w)continue;
     quad(l,Y(y0,nearPane),r,Y(y0,farPane),r,Y(y1,farPane),l,Y(y1,nearPane));
    }
    ctx.fillStyle=glass[fog][group];ctx.fill();
   }
  }
 }
 const arrival=smooth((t-3970)/680),radius=Math.max(16,h*(.14+.38*arrival));
 ctx.fillStyle=radial(ctx,cx,cy,radius,[[0,'#fff1cbbf'],[.08,'#eddbac91'],[.34,'#a4c1af45'],[1,'#abc6b100']]);
 ctx.fillRect(cx-radius,cy-radius,2*radius,2*radius);
 ctx.globalAlpha=1;
}
function setUnderlying(disabled){
 for(const el of root.querySelectorAll('.atlas-top,.atlas-body,.atlas-bottom'))el.inert=disabled;
}
function finish(reason,notify=true){
 if(!running)return;
 running=false;if(raf){cancelAnimationFrame(raf);raf=0}
 layer.hidden=true;layer.dataset.phase=reason;layer.style.opacity='1';sky=null;arrivalPlate=null;arrivalPoint=null;routePoints=null;
 root.classList.remove('atlas-journey-active','atlas-first-opening');
 setUnderlying(false);const cb=onComplete;onComplete=null;
 if(notify&&root.open){root.querySelector('#atlasStart')?.focus({preventScroll:true});cb?.()}
}
function frame(now){
 raf=0;if(!running)return;
 if(!root.open){finish('stopped',false);return}
 const interval=now-previousFrame;
 // Absorb a bounded amount of main-thread stalls so a cold start cannot jump
 // straight past a shot. Normal frames still follow the rAF clock.
 stallCredit=Math.min(MAX_STALL_CREDIT,stallCredit+Math.max(0,interval-MAX_FRAME_ADVANCE));
 const t=Math.max(0,now-begin-stallCredit);
 if(t>=DURATION){finish('done');return}
 try{
  // Reallocate the canvas once, after sustained misses. A single startup stall
  // or a resumed tab does not dictate the quality of the remaining sequence.
  if(t<REVEAL&&budget===PIXEL_BUDGET){
   slowFrames=interval>25?slowFrames+1:Math.max(0,slowFrames-1);
   if(slowFrames>=6){
    budget=600000;
    if(canvas.width*canvas.height>budget)resize();
   }
  }
  previousFrame=now;
  if(t<450&&!skyArt&&globalThis.AtlasScene?.skyLoaded())prepareSky();
  ctx.drawImage(sky,0,0,w,h);
  const phase=t<BIRD_END?'bird':t<LINE_END?'line':t<REVEAL?'city':'reveal';
  const q=flight(t);
  if(t>=CITY_START)city(t);
  route(q,t);
  if(t<BIRD_END)bird(t,q);
  if(t>=3880){
   prepareArrival();
   if(arrivalPlate){
    ctx.globalAlpha=smooth((t-3880)/830);
    ctx.drawImage(arrivalPlate,0,0,w,h);
    ctx.globalAlpha=1;
   }
  }
  if(t>=REVEAL){
   if(layer.dataset.phase!=='reveal')root.classList.remove('atlas-first-opening');
   layer.style.opacity=String(1-smooth((t-REVEAL)/(DURATION-REVEAL)));
  }
  if(layer.dataset.phase!==phase)layer.dataset.phase=phase;
  raf=requestAnimationFrame(frame);
 }catch(_){finish('fallback')}
}
function start(callback){
 if(running||!root?.open||!layer||!canvas||!skip||motion?.matches||document.hidden)return false;
 try{
  ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return false;
  budget=PIXEL_BUDGET;slowFrames=0;stallCredit=0;resize();running=true;onComplete=callback;
  root.classList.add('atlas-journey-active','atlas-cinematic-home');setUnderlying(true);layer.hidden=false;layer.style.opacity='1';
  ctx.drawImage(sky,0,0,w,h);bird(0,0);layer.dataset.phase='bird';begin=performance.now();previousFrame=begin;
  skip.focus({preventScroll:true});raf=requestAnimationFrame(frame);return true;
 }catch(_){if(running)finish('fallback',false);return false}
}
function stop(){finish('stopped',false)}
skip?.addEventListener('click',()=>finish('skipped'));
root?.addEventListener('close',()=>{stop();root.classList.remove('atlas-cinematic-home')});
document.addEventListener('visibilitychange',()=>{if(document.hidden)finish('skipped')});
motion?.addEventListener?.('change',()=>{if(motion.matches)finish('skipped')});
window.addEventListener('resize',()=>{if(running){try{resize()}catch(_){finish('fallback')}}},{passive:true});
globalThis.AtlasJourney={start,stop,isRunning:()=>running,skip:()=>finish('skipped')};
})();
