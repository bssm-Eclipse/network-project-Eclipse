// Draw the parade ground once at low resolution. Rain runs independently on top.
export function night(parent){
 const canvas=document.createElement('canvas')
 canvas.width=640;canvas.height=360
 canvas.setAttribute('aria-hidden','true')
 parent.append(canvas)
 const ctx=canvas.getContext('2d')
 let seed=1049
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 function rect(x,y,w,h,c){
  ctx.fillStyle=c;ctx.fillRect(Math.floor(x),Math.floor(y),Math.ceil(w),Math.ceil(h))
 }
 function line(x,y,a,b,c){
  const n=Math.max(Math.abs(a-x),Math.abs(b-y),1)
  for(let i=0;i<=n;i++)rect(x+(a-x)*i/n,y+(b-y)*i/n,1,1,c)
 }
 function glow(x,y,r,c){
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,c);g.addColorStop(1,c.slice(0,7)+'00')
  rect(x-r,y-r,r*2,r*2,g)
 }
 const sky=ctx.createLinearGradient(0,0,0,240)
 ;['#0f101a','#432331','#9f3a33','#f07448'].forEach((c,i)=>sky.addColorStop(i/3,c))
 rect(0,0,640,244,sky)
 glow(452,94,170,'#ff482b88')
 for(let i=0;i<2400;i++){
  const a=random()*Math.PI*2,r=42+Math.pow(random(),6)*33
  const x=Math.cos(a),y=Math.sin(a)
  line(452+x*40,94+y*40,452+x*r,94+y*r,'#ff956713')
 }
 for(let i=0;i<5;i++)glow(452,94,50+i*6,'#ff683d99')
 for(let y=-44;y<=44;y++){
  const w=Math.sqrt(44*44-y*y)
  rect(452-w,94+y,2*w,1,y>18?'#ffdb90':'#fb6337')
 }
 for(let y=-43;y<=43;y++){
  const w=Math.sqrt(43*43-y*y)
  rect(453-w,92+y,2*w,1,'#170f19')
 }
 glow(434,134,14,'#ffad57df')
 for(let i=0;i<105;i++){
  const x=random()*700,y=14+random()*155
  for(let j=0;j<13;j++)rect(x-random()*85,y+random()*4,random()*90,random()*2,'#210f1d18')
 }
 for(let n=0;n<3;n++){
  let h=0
  for(let i=0;i<640;i++){
   h=h*.93+random()*3-1.5
   const y=165+18*n+Math.sin(i*.043+n)*7+Math.sin(i*.021-n)*12+h
   rect(i,y-random()*5,1,100,['#5b2c35','#38212b','#201923'][n])
  }
 }
 const ink='#0c0c13'
 function pine(x,y,h){
  rect(x-1,y-h,2,h,ink)
  for(let i=0;i<h*.88;i++){
   const w=(3+i*.21)*random()
   line(x,y-h+i,x+w,y-h+i+w*.5,ink)
   line(x,y-h+i,x-w,y-h+i+w*.5,ink)
  }
 }
 for(let i=0;i<27;i++)pine(250+i*7,235,31+random()*49)
 for(let i=0;i<13;i++)pine(582+i*6,236,60+random()*92)
 rect(0,230,640,130,'#19151e')
 for(let i=0;i<6400;i++){
  const x=random()*640,y=random()*124
  rect(x,230+y,1+random()*19,1,random()<.5?'#04081339':'#92606919')
  if(Math.abs(x-451)<random()*(14+y*.42))rect(x,230+y,random()*11,1,'#f0593429')
 }
 // Radio mast and its guy wires
 line(535,101,498,199,ink);line(535,101,578,196,ink)
 for(let i=0;i<10;i++){
  const y=97+i*9
  line(535-i*.62,y,535+i*.62,y+9,ink)
  line(535+i*.62,y,535-i*.62,y+9,ink)
  rect(535-i*.62,y,1,10,ink);rect(535+i*.62,y,1,10,ink)
 }
 rect(535,88,1,13,ink);glow(535,88,8,'#ff2515aa');rect(534,87,2,2,'#ff9054')
 function barrack(x,y,w){
  rect(x,y,w,57,'#18121a')
  for(let j=0;j<18;j++)rect(x,y+j*3,w,1,'#24171d')
  for(let i=0;i<w;i++){
   const dy=Math.min(18,i*.64,(w-i)*.64)
   rect(x+i,y+1-dy,1,dy+3,ink)
   if(i%4===0)line(x+i,y+1-dy,x+i-3,y,'#251b22')
  }
  rect(x-3,y,w+6,4,ink)
  for(let i=9;i<w-17;i+=26){
   rect(x+i-1,y+12,18,19,ink)
   for(let j=0;j<3;j++)for(let k=0;k<2;k++)
    rect(x+i+5*j,y+14+7*k,4,6,random()<.16?'#63322b':'#27232a')
   rect(x+i-2,y+31,20,2,ink)
  }
  rect(x,y+39,w,16,ink);rect(x+36,y+16,19,39,ink)
  rect(x+36,y+15,17,2,'#e47349');glow(x+45,y+16,25,'#ff472969')
 }
 barrack(491,182,181);barrack(117,192,257)
 for(let i=0;i<15;i++)rect(374+i*8,211,2,22,ink)
 for(let j=0;j<3;j++)rect(373,213+6*j,118,1,ink)
 for(let i=0;i<180;i++)rect(random()*640,230+random()*9,random()*10,2,ink)
 for(const [x,y] of [[344,99],[599,69]]){
  rect(x,y,4,155,ink)
  for(let i=0;i<2;i++){
   rect(x-10,y+6+i*10,25,2,ink)
   for(let j=0;j<3;j++)rect(x-8+j*9,y+3+i*10,2,4,ink)
  }
 }
 for(let i=0;i<3;i++)for(let x=0;x<640;x++){
  const t=(x-344)/255
  const y=x<344?104-(344-x)*.27:104-30*t+Math.sin(Math.PI*t)*(42+i*4)
  rect(x,y+6*i,1,1,ink)
 }
 // A solitary sentry and a reflection that bends toward the viewer.
 const figure=['    ###   ','   #####  ','   #####  ','    ###   ','  ####### ',' #########',' #########',' # ##### #',' # ##### #',' # ##### #',' # ##### #',' # ##### #','   #####  ','   ## ##  ','   ## ##  ','   ## ##  ','   ## ##  ','   ## ##  ','  ### ### ']
 figure.forEach((row,i)=>[...row].forEach((p,j)=>{
  if(p==='#'){
   rect(443+j*2,222+i*2,2,2,'#080910')
   rect(443+j*2-(19-i)*1.8,260+(18-i)*5,3,5,'#090910bb')
  }
 }))
 for(let i=0;i<11000;i++)rect(random()*640,random()*360,1,1,random()<.5?'#ffe7ae0d':'#01010e16')
 for(let i=0;i<90;i++){
  const drop=document.createElement('i')
  drop.style.cssText='left:'+random()*105+'%;animation-delay:-'+random()+'s;animation-duration:'+( .55+random()*.67)+'s'
  parent.append(drop)
 }
}
