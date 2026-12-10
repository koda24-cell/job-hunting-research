/* One composition for the modal backdrop, the opening, and the refracted texture. */
(function(){
'use strict';
const image=document.querySelector('#careerIntro .atlas-city-image');
const sky=document.querySelector('#careerIntro .atlas-sky-image');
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
const paintSky=(ctx,width,height)=>cover(ctx,sky,width,height);
const skyLoaded=()=>!!sky?.naturalWidth;
globalThis.AtlasScene={paint,ready,loaded,paintSky,skyLoaded,arrivalPoint};
})();
