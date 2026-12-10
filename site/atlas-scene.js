/* One composition for the modal backdrop, the opening, and the refracted texture. */
(function(){
'use strict';
const image=document.querySelector('#careerIntro .atlas-city-image');
const sky=document.querySelector('#careerIntro .atlas-sky-image');
const street=document.querySelector('#careerIntro .atlas-street-image');
function loaded(){return !!image?.naturalWidth}
function ready(){return image?.decode().catch(()=>{})}
function cover(ctx,image,width,height,x=.5){
 if(!image?.naturalWidth)return false;
 const scale=Math.max(width/image.naturalWidth,height/image.naturalHeight);
 const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
 ctx.drawImage(image,(width-w)*x,(height-h)/2,w,h);
 return true;
}
function cityCrop(width,height){return width<height?.58:.5}
function arrivalPoint(width,height){
 if(!loaded())return null;
 const scale=Math.max(width/image.naturalWidth,height/image.naturalHeight);
 const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
 // Location of the lit avenue in the source illustration.
 return [(width-w)*cityCrop(width,height)+w*.516,(height-h)*.5+h*.644];
}
function paint(ctx,width,height){
 if(!cover(ctx,image,width,height,cityCrop(width,height)))return false;
 const shade=ctx.createLinearGradient(0,0,width,0);
 shade.addColorStop(0,'rgba(4,13,23,.94)');
 shade.addColorStop(.28,'rgba(6,17,28,.79)');
 shade.addColorStop(.56,'rgba(6,17,28,.28)');
 shade.addColorStop(1,'rgba(6,17,28,.16)');
 ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);
 const falloff=ctx.createLinearGradient(0,0,0,height);
 falloff.addColorStop(0,'rgba(7,16,29,.48)');
 falloff.addColorStop(.42,'rgba(7,16,29,0)');
 falloff.addColorStop(.67,'rgba(7,16,29,0)');
 falloff.addColorStop(1,'rgba(5,13,24,.88)');
 ctx.fillStyle=falloff;ctx.fillRect(0,0,width,height);
 return true;
}
const streetLoaded=()=>!!street?.naturalWidth;
function paintStreet(ctx,width,height,travel,t){
 const iw=street.naturalWidth,ih=street.naturalHeight;
 const scale=Math.max(width/iw,height/ih)*(1.07+.76*travel);
 const size=iw*scale;
 const drift=Math.sin(travel*Math.PI*1.6)*height*.028;
 // Vary the expansion with distance from the avenue's horizon. Near pavement
 // and upper facades move faster while the distant light stays almost fixed.
 const bands=36,sourceHeight=ih/bands;
 const horizon=.553;
 const streetHorizon=height*(.49+.092*travel**4);
 const top=streetHorizon-ih*scale*horizon;
 for(let i=0;i<bands;i++){
  const y=top+i*sourceHeight*scale;
  const bandHeight=sourceHeight*scale;
  if(y>height||y+bandHeight<0)continue;
  const depth=Math.abs((i+.5)/bands-horizon);
  const span=size*(1+travel*.16*depth);
  const ripple=i>bands*.7?Math.sin(t*.007+i*.8)*travel*1.45:0;
  const x=(width-span)*.5+drift*(.65+depth*1.15)+ripple;
  ctx.drawImage(street,0,i*sourceHeight,iw,sourceHeight,x,y,span,bandHeight+.25);
 }
 return streetHorizon;
}
const paintSky=(ctx,width,height)=>cover(ctx,sky,width,height);
const skyLoaded=()=>!!sky?.naturalWidth;
globalThis.AtlasScene={paint,ready,loaded,paintSky,skyLoaded,arrivalPoint,streetLoaded,paintStreet};
})();
