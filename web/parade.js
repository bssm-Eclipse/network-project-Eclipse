import {painter,trackingOffset} from './scenery.js'

// The end views share the framing of the reveal and the epilogue.
export const yardStart=355, lampX=214, trapPoint=[278,71], gateX=77, passagePoint=[56,72]

// Runners file through the narrow opening, then fan out on the road.
export function gatePath(x,y){
 const d=Math.min(1,Math.abs(x-gateX)/20)
 return 65+(y-65)*d*d*(3-2*d)
}

export function parade(map,location){
 const world=document.createElement('div')
 world.className='parade'
 map.classList.add('tracking')
 map.style.backgroundImage='none'
 map.prepend(world)
 function layer(name,width,draw){
  const el=document.createElement(draw?'canvas':'div')
  el.className=name
  el.setAttribute('aria-hidden','true')
  if(draw){
   el.width=width;el.height=600
   el.style.width=width/9+'%'
   draw(el.getContext('2d'))
  }
  world.append(el)
  return el
 }
 const ridge=layer('ridge',1980,mountains)
 layer('track',3060,ground)
 layer('barracks')
 const dawn=layer('dawn')
 const opening=layer('opening')
 const beacon=layer('beacon')
 beacon.style.left=lampX+'%'
 const grass=layer('verge',2700,verge)
 let offset,section
 function track(x){
  const next=trackingOffset(x,300,56)
  if(next!==offset){
   offset=next
   world.style.transform='translate3d('+(-offset)+'%,0,0)'
   ridge.style.transform='translateX('+offset*.6/2.2+'%)'
   grass.style.transform='translateX('+((180-offset)*.24/3)+'%)'
  }
  const name=x>304?'생활관 뒤':x>245?'관람대':x>179?'비상등':x>112?'철책길':x>gateX?'옆문':'철문 밖'
  if(name!==section){
   section=name
   location.textContent='05　연병장　/　'+name
   map.dataset.yard=name
  }
  opening.classList.toggle('shut',x<=gateX-4)
  // Reveal the complete still frame before handing over to the epilogue.
  dawn.style.maskSize=(100+Math.max(0,gateX-x))+'% 100%'
 }
 return {world,track,beacon,get offset(){return offset}}
}

function mountains(c){
 const {box,shade,line,random,glow,grain}=painter(c,497)
 const w=c.canvas.width
 box(0,0,w,600,shade(0,240,'#14121f','#8c4957','#f29979','#393142'))
 glow(354,136,630,237,'#fff1ff68')
 for(let i=0;i<370;i++){
  box(random()*w,random()*145,random()*164,random()*5,'#28192c0d')
 }
 for(let k=0;k<3;k++){
  const color=['#393242','#292435','#171720'][k]
  let noise=0
  for(let x=0;x<w;x++){
   noise=noise*.96+random()*4-2
   const h=108+49*k+noise+Math.sin(x/122+k)*32+Math.sin(x/53+k)*17
   box(x,h,2,320,color)
   if(k===2&&random()<.36){
    const sy=h-12-random()*29
    for(let y=sy;y<h+5;y+=2){
     const r=(y-sy)*random()*.32
     box(x-r,y,2*r+1,3,color)
    }
   }
  }
  for(let i=0;i<50;i++)glow(random()*w,200+random()*65,180,38,'#b6a3bb0b')
 }
 for(const x of [668,1544]){
  for(const s of [-1,1])line(x,55,x+14*s,178,'#1d1b28',2)
  for(let j=0;j<7;j++)line(x-j*2,55+14*j,x+j*2,69+j*14,'#211f2a')
  glow(x,55,14,14,'#f42c29bc');box(x-1,54,3,3,'#ffac95')
 }
 grain(12)
}

function ground(c){
 const {box,shade,glow,line,random,grain}=painter(c,2882)
 const w=c.canvas.width,lamp=lampX*9
 box(0,236,w,364,shade(236,364,'#201c25','#4d363b','#583e43','#261f28'))
 for(let i=0;i<46000;i++){
  const x=random()*w,y=235+random()*365
  box(x,y,1+random()**4*25,1+random()*3,random()<.5?'#100a1628':'#c18e821c')
 }
 // Painted lanes bend away from the service road.
 for(let k=0;k<4;k++){
  const y=303+k*64
  for(let x=1350-k*48;x<2920;x+=3){
   const dy=Math.max(0,1670-x)**2*.00077
   if(random()>.06)box(x,y+dy,4,random()*3+1,'#c5ad905f')
  }
 }
 for(const x of [1440,1960,2480]){
  line(x,303,x-69,497,'#c2a4876b',3)
  for(let k=0;k<3;k++){
   c.font='italic bold 27px serif';c.fillStyle='#dbc6a572'
   c.fillText(k+1,x-4-k*23,343+k*64)
  }
 }
 // Floodlight gantries, covered spectator stand.
 for(const x of [1180,1668,2588,2830]){
  for(const s of [-1,1]){
   line(x+4*s,86,x+11*s,247,'#151219',4)
   line(x+4*s,86,x+11*s,247,'#655152')
  }
  for(let i=0;i<16;i++)line(x-6-i*.32,90+10*i,x+6+i*.32,90+10*i,'#231e29',2)
  box(x-31,54,62,37,'#130f17')
  for(let i=0;i<8;i++){
   const a=x-27+i%4*14,b=57+Math.floor(i/4)*16
   box(a,b,12,14,'#443438')
   box(a+2,b+2,8,9,x===2588?'#eac4ad':'#736062')
  }
  if(x===2588)glow(x,72,118,109,'#ffb8a48a')
 }
 for(let i=0;i<6;i++){
  box(2200-i*8,181+i*12,506+i*16,13,i%2?'#362831':'#241e26')
  box(2200-i*8,180+i*12,506+i*16,2,'#6f5251')
 }
 for(let x=2200;x<2740;x+=98){
  box(x,121,7,125,'#14121b');box(x,121,1,125,'#987168')
  line(x,154,x-26,128,'#14121b',5);line(x,154,x+26,128,'#14121b',5)
 }
 box(2160,104,575,26,shade(104,26,'#362833','#130f15'))
 box(2160,104,575,3,'#82514a')
 for(let x=2164;x<2732;x+=10)box(x,107,2,14,'#0b0a103f')
 box(2150,247,605,24,'#211b23')
 for(let x=2165;x<2750;x+=48){
  box(x,217,3,30,'#16131a');box(x,217,48,2,'#785353')
 }
 for(let i=0;i<3;i++){
  box(2230+190*i,143,60,30,'#3b222d')
  c.font='bold 20px monospace';c.fillStyle='#d5b39d';c.fillText('0'+(3-i),2247+190*i,165)
 }
 // Chain-link, concertina brackets and lamps along the perimeter.
 c.save()
 c.beginPath();c.rect(720,150,925,133);c.clip()
 box(720,150,925,133,'#120e17a8')
 for(let x=570;x<1810;x+=14){
  for(const dir of [-1,1])line(x,150,x+dir*107,283,'#79686877')
 }
 c.restore()
 for(let y of [133,142,150,264])box(720,y,925,2,'#171420')
 for(let x=720;x<=1650;x+=77){
  box(x,142,8,146,'#14111a');box(x,142,2,146,'#755757')
  line(x+3,144,x+13,124,'#17151c',6)
  box(x,266,77,21,shade(266,21,'#48383e','#231d25'))
 }
 for(const x of [950,1410]){
  box(x,116,5,177,'#15111c');box(x,116,34,4,'#19141c')
  box(x+20,120,18,4,'#fff3ba')
  glow(x+30,123,54,44,'#ffac5caa')
  glow(x+30,268,123,119,'#f39a472c')
 }
 // A sentry box beside the side gate.
 box(935,155,182,154,'#1c1a24')
 box(947,166,161,138,shade(166,138,'#231f28','#64403f','#39282d'))
 for(let y=240;y<304;y+=7)box(947,y,161,1,'#28202a')
 box(920,143,214,16,'#16121a');box(920,142,214,3,'#835150')
 for(let i=0;i<4;i++){
  box(952+38*i,176,34,58,'#19141a')
  box(955+38*i,179,28,51,shade(179,51,'#3b2631','#b46544','#392635'))
 }
 box(947,200,160,4,'#241921');glow(1018,203,152,107,'#e466321e')
 // Beacon and its reflection in the wet lane.
 box(lamp-4,124,9,207,'#151119')
 box(lamp-3,124,2,207,'#947361')
 box(lamp-37,95,74,39,'#18141c')
 for(const x of [lamp-31,lamp+3]){
  box(x,100,28,27,'#7c4741');box(x+3,103,22,20,'#f4aa6c')
  for(let y=104;y<124;y+=6)box(x,y,28,2,'#822f2744')
 }
 glow(lamp,112,98,78,'#ff703ea8')
 for(let i=0;i<78;i++){
  const dx=random()*w,y=295+random()*273,r=16+random()*60
  for(let j=0;j<12;j++)box(dx+random()*r,y+random()*10,random()*r,1+random()*3,'#18142238')
 }
 for(let i=0;i<300;i++)box(lamp-56+random()*99,337+random()*220,random()*21,2,'#fa95432b')
 for(const x of [1210,1570,1864,2800]){
  box(x,249,74,30,'#201d22');box(x+3,251,68,26,'#383634')
  c.font='bold 19px sans-serif';c.fillStyle='#f5ddad';c.fillText('←',x+8,270)
  c.font='bold 14px sans-serif';c.fillText('출구',x+34,269)
 }
 grain(21)
}

function verge(c){
 const {box,line,random,grain}=painter(c,3791)
 for(let x=0;x<2700;x++){
  const y=573+Math.sin(x/105)*25+random()*6
  box(x,y,2,69,'#100d14')
  for(let k=0;k<3;k++)line(x,y+6,x+random()*44-22,y-random()*42,k?'#17131b':'#392730',2)
 }
 for(const x of [286,755,1449,2130]){
  box(x,484,18,110,'#110e15');box(x+2,485,2,68,'#5b3d39')
  box(x,496,18,9,'#ba774c')
  for(let i=0;i<175;i++)box(x+i,519+Math.sin(i/175*Math.PI)*31,3,4,'#18121b')
  box(x+175,488,16,110,'#110e15')
 }
 grain(12)
}
