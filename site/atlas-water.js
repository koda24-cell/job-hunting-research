/* Localized refraction of the existing decorative background, not drawn ripple rings. */
(function(){
'use strict';
const root=document.getElementById('careerIntro'),canvas=root?.querySelector('.atlas-water'),map=root?.querySelector('.atlas-map');
const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const MAX=6,DURATION=920;
const waves=new Float32Array(MAX*4),gpuWaves=new Float32Array(MAX*4);
let gl,program,texture,buffer,uniforms,scene,raf=0,resizeRaf=0,generation=0,initialized=false,ready=false,lastTime=-Infinity,lastX=0,lastY=0,next=0,width=0,height=0,started=false,unavailable=false;
let mapImage=null;
const vertex='attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.,1.);}';
const fragment=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_scene;
uniform vec2 u_pixels;
uniform vec2 u_size;
uniform vec4 u_wave[6];
void main(){
 vec2 uv=vec2(gl_FragCoord.x/u_pixels.x,1.-gl_FragCoord.y/u_pixels.y);
 vec2 p=uv*u_size;
 vec2 displacement=vec2(0.);
 for(int i=0;i<6;i++){
  vec4 w=u_wave[i];float t=w.z;
  if(w.w>0.&&t>=0.&&t<1.){
   vec2 delta=p-w.xy;float d=length(delta);
   float radius=18.+t*245.;
   float q=d-radius;
   if(abs(q)>65.)continue;
   float band=exp(-q*q/1150.);
   float life=smoothstep(0.,.09,t)*(1.-smoothstep(.40,1.,t));
   float refraction=sin(q*.105)*band*life*w.w;
   displacement+=delta/max(d,1.)*refraction;
  }
 }
 displacement=clamp(displacement,vec2(-22.),vec2(22.));
 gl_FragColor=texture2D(u_scene,clamp(uv+displacement/u_size,vec2(0.),vec2(1.)));
}`;
function shader(type,source){
 const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error('Shader unavailable')}
 return s;
}
function initialize(){
 if(initialized)return true;
 if(!canvas||unavailable)return false;
 try{
  gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
  if(!gl)throw Error('WebGL unavailable');
  const vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment);
  program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Shader link failed');
  gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(program,'a_pos');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  uniforms={pixels:gl.getUniformLocation(program,'u_pixels'),size:gl.getUniformLocation(program,'u_size'),wave:gl.getUniformLocation(program,'u_wave[0]')};
  gl.uniform1i(gl.getUniformLocation(program,'u_scene'),0);
  scene=document.createElement('canvas');initialized=true;return true;
 }catch(_){unavailable=true;canvas.dataset.state='unavailable';return false}
}
function loadMap(){
 if(mapImage)return Promise.resolve(mapImage);
 if(!map)return Promise.resolve(null);
 return new Promise(resolve=>{
  const clone=map.cloneNode(true);clone.setAttribute('xmlns','http://www.w3.org/2000/svg');clone.setAttribute('width','600');clone.setAttribute('height','600');
  const originals=map.querySelectorAll('*');
  clone.querySelectorAll('*').forEach((el,i)=>{
   const style=getComputedStyle(originals[i]);
   for(const name of ['fill','stroke','stroke-opacity','fill-opacity','stroke-width','font-size','font-family','letter-spacing'])el.style.setProperty(name,style.getPropertyValue(name));
  });
  const img=new Image();img.onload=()=>{mapImage=img;resolve(img)};img.onerror=()=>resolve(null);
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(clone));
 });
}
function render(now){
 if(!ready||!gl||gl.isContextLost())return;
 for(let i=0;i<MAX;i++){const j=i*4;gpuWaves[j]=waves[j];gpuWaves[j+1]=waves[j+1];gpuWaves[j+2]=Math.max(0,Math.min(1,(now-waves[j+2])/DURATION));gpuWaves[j+3]=waves[j+3]}
 gl.useProgram(program);gl.uniform4fv(uniforms.wave,gpuWaves);
 gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}
function clear(){
 waves.fill(0);lastTime=-Infinity;if(raf){cancelAnimationFrame(raf);raf=0}
 if(ready&&root?.open&&!document.hidden)render(0);
 if(canvas&&ready)canvas.dataset.state='idle';
}
function stop(){
 started=false;generation++;clear();ready=false;
 if(resizeRaf){cancelAnimationFrame(resizeRaf);resizeRaf=0}
 root?.classList.remove('atlas-water-ready');
 if(canvas&&!unavailable)canvas.dataset.state='stopped';
}
function allowed(){return !!root?.open&&!document.hidden&&!motion?.matches&&!document.documentElement.classList.contains('atlas-moving')&&!root.classList.contains('atlas-journey-active')}
async function rebuild(){
 if(!started||!allowed()||!initialize())return;
 const seq=++generation;
 const [img]=await Promise.all([loadMap(),globalThis.AtlasScene?.ready()]);
 if(seq!==generation||!started||!allowed()||!img)return;
 const rect=root.getBoundingClientRect(),w=Math.round(rect.width),h=Math.round(rect.height);
 if(w<1||h<1)return;
 const scale=Math.min(window.devicePixelRatio||1,1.25,1600/w,1000/h,Math.sqrt(1200000/(w*h)));
 const pw=Math.max(1,Math.round(w*scale)),ph=Math.max(1,Math.round(h*scale));
 try{
  clear();ready=false;
  width=w;height=h;canvas.width=pw;canvas.height=ph;scene.width=pw;scene.height=ph;
  const ctx=scene.getContext('2d');ctx.setTransform(pw/w,0,0,ph/h,0,0);
  // Match the original CSS background and grid. The actual SVG map is rasterized into the same scene texture.
  ctx.fillStyle='#0b171f';ctx.fillRect(0,0,w,h);
  ctx.save();ctx.translate(w*.78,h*.34);ctx.scale(w*.92,h*.9);
  const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'#315451');g.addColorStop(.27,'#183537');g.addColorStop(.51,'#10262e');g.addColorStop(.85,'#0b171f');g.addColorStop(1,'#0b171f');ctx.fillStyle=g;ctx.fillRect(-2,-2,4,4);ctx.restore();
  globalThis.AtlasScene?.paint(ctx,w,h);
  ctx.lineWidth=1;
  for(let x=0;x<w;x+=52){ctx.strokeStyle='rgba(160,196,204,'+(.043*x/w)+')';ctx.beginPath();ctx.moveTo(x+.5,0);ctx.lineTo(x+.5,h);ctx.stroke()}
  const fade=ctx.createLinearGradient(0,0,w,0);fade.addColorStop(0,'rgba(160,196,204,0)');fade.addColorStop(1,'rgba(160,196,204,.043)');ctx.strokeStyle=fade;
  for(let y=0;y<h;y+=52){ctx.beginPath();ctx.moveTo(0,y+.5);ctx.lineTo(w,y+.5);ctx.stroke()}
  const parent=map.parentElement.getBoundingClientRect(),style=getComputedStyle(map),mw=map.clientWidth,mh=map.clientHeight;
  const mx=parent.right-rect.left-(parseFloat(style.right)||0)-mw,my=parent.top-rect.top+(parent.height-mh)/2;
  ctx.globalAlpha=w<=600?.32:.6;ctx.drawImage(img,mx,my,mw,mh);ctx.globalAlpha=1;
  gl.viewport(0,0,pw,ph);gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,scene);
  gl.uniform2f(uniforms.pixels,pw,ph);gl.uniform2f(uniforms.size,w,h);
  if(gl.getError()!==gl.NO_ERROR)throw Error('Texture upload failed');
  ready=true;render(0);root.classList.add('atlas-water-ready');canvas.dataset.state='idle';
 }catch(_){ready=false;root.classList.remove('atlas-water-ready');canvas.dataset.state='unavailable';unavailable=true}
}
function scheduleBuild(){
 if(resizeRaf)cancelAnimationFrame(resizeRaf);
 resizeRaf=requestAnimationFrame(()=>{resizeRaf=0;rebuild()});
}
function start(){
 if(!allowed()||unavailable)return;
 if(!started){started=true;scheduleBuild()}
}
function frame(now){
 raf=0;
 if(!ready||!allowed()){clear();return}
 let active=false;
 for(let i=0;i<MAX;i++){const j=i*4;if(waves[j+3]&&now-waves[j+2]<DURATION)active=true;else waves[j+3]=0}
 render(now);
 canvas.dataset.state=active?'refracting':'idle';
 if(active)raf=requestAnimationFrame(frame);
}
function emit(e,pressed=false){
 if(!allowed())return;
 start();if(!ready||(!pressed&&e.pointerType==='touch'))return;
 const now=performance.now(),rect=root.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>width||y>height)return;
 if(now-lastTime<(pressed?40:90))return;
 if(!pressed&&Math.hypot(x-lastX,y-lastY)<19&&now-lastTime<220)return;
 const j=(next++%MAX)*4;waves[j]=x;waves[j+1]=y;waves[j+2]=now;waves[j+3]=pressed?19:13;
 lastTime=now;lastX=x;lastY=y;canvas.dataset.state='refracting';if(!raf)raf=requestAnimationFrame(frame);
}
if(root&&canvas&&map){
 root.addEventListener('pointermove',e=>emit(e),{passive:true});root.addEventListener('pointerdown',e=>emit(e,true),{passive:true});
 root.addEventListener('close',()=>{if(!root.open)stop()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else start()});
 motion?.addEventListener?.('change',()=>{if(motion.matches)stop();else start()});
 window.addEventListener('resize',()=>{if(started)scheduleBuild()},{passive:true});
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stop();initialized=false;canvas.dataset.state='unavailable'});
 canvas.addEventListener('webglcontextrestored',()=>{unavailable=false;initialized=false;start()});
}
globalThis.AtlasWater={start,stop,clear};
})();
