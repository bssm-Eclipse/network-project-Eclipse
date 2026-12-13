// One continuous tracking shot. World units are percentages of a single view.
// From left to right: dorm B, lockers, glass walkway, then the original sink.
const wingWidth=200
export const hallStart=wingWidth+64, hallStop=22, doorX=13

export function corridor(map,location,arrived=false){
 const world=document.createElement('div')
 world.className='corridor'
 map.style.backgroundImage='none'
 map.classList.add('tracking')
 map.prepend(world)
 const scenery=document.createElement('canvas')
 scenery.className='west-wing'
 scenery.width=2000
 scenery.height=360
 scenery.setAttribute('aria-hidden','true')
 drawWing(scenery.getContext('2d'))
 const outside=document.createElement('canvas')
 outside.className='outside'
 outside.width=1220
 outside.height=220
 outside.setAttribute('aria-hidden','true')
 drawNight(outside.getContext('2d'))
 const origin=document.createElement('div')
 origin.className='east-wing'
 const light=document.createElement('div')
 light.className='door-glow'
 const foreground=document.createElement('div')
 foreground.className='near-pipes'
 // Both opaque wings have to cover the moving skyline at the join.
 world.append(outside,origin,scenery,light,foreground)
 let offset,section
 function track(x){
  // Ease into both camera stops. Keep space behind the runner for the pursuer.
  const left=Math.min(wingWidth,Math.max(0,x-52))
  const edge=Math.min(left,wingWidth-left)
  const eased=edge<12?edge*edge*(24-edge)/144:edge
  const next=left<wingWidth/2?eased:wingWidth-eased
  if(next!==offset){
   offset=next
   world.style.transform='translate3d('+(-offset)+'%,0,0)'
   outside.style.transform='translateX('+((offset-140)*.35/1.22)+'%)'
   foreground.style.transform='translateX('+((128-offset)*.12)+'%)'
  }
  const name=x>200?'세면장 앞':x>92?'연결 통로':x>42?'사물함 앞':'생활관 B 앞'
  if(section!==name){
   section=name
   location.textContent='02　복도　/　'+name
   map.dataset.hall=name
  }
  light.classList.toggle('open',arrived||x<50)
 }
 track(arrived?hallStop:hallStart)
 return {world,track,get offset(){return offset}}
}

// Static scenery is painted once per scene. Only the camera and light layers move.
function painter(c,seed){
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 function box(x,y,w,h,color){
  c.fillStyle=color;c.fillRect(Math.floor(x),Math.floor(y),Math.ceil(w),Math.ceil(h))
 }
 function line(x,y,x2,y2,color,width=1){
  c.strokeStyle=color;c.lineWidth=width
  c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()
 }
 function shade(y,h,...colors){
  const g=c.createLinearGradient(0,y,0,y+h)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
 }
 function glow(x,y,w,h,color){
  c.save();c.translate(x,y);c.scale(w,h)
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
  box(-1,-1,2,2,g);c.restore()
 }
 function grain(amount){
  const {width,height}=c.canvas
  const pixels=c.getImageData(0,0,width,height),data=pixels.data
  for(let i=0;i<data.length;i+=4){
   const n=(random()-.5)*amount
   data[i]+=n;data[i+1]+=n;data[i+2]+=n
  }
  c.putImageData(pixels,0,0)
 }
 return {random,box,line,shade,glow,grain}
}

function drawNight(c){
 const {random,box,line,shade,glow,grain}=painter(c,126)
 box(0,0,1220,220,shade(0,220,'#110f1b','#5d2631','#e2623d','#371922'))
 glow(619,86,175,135,'#fe632966')
 glow(619,86,63,63,'#ff7134ff')
 function disc(x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
 }
 disc(619,86,38,'#ffe0a3');disc(619,84,37,'#1e111c')
 for(let i=0;i<220;i++){
  const x=random()*1220,y=random()*119
  box(x,y,random()*110,1+random()*4,'#30152525')
 }
 for(let x=0;x<1220;x++){
  const y=132+12*Math.sin(x*.018)+9*Math.sin(x*.031)-random()*9
  box(x,y,1,220-y,'#371929')
 }
 for(let x=0;x<1220;x+=111){
  const y=134+random()*38
  box(x,y,114,89,'#140f18')
  box(x-3,y-3,119,4,'#130d16')
  box(x+11,y-13,18,14,'#140f18')
  for(let i=0;i<5;i++)for(let j=0;j<3;j++)
   box(x+9+i*20,y+6+j*16,11,7,random()<.13?'#df7748':'#291e29')
 }
 for(const x of [229,701,1010]){
  box(x,64,6,160,'#110e16');box(x-17,75,39,3,'#110e16')
  for(let i=0;i<2;i++){
   c.beginPath();c.moveTo(x-320,49+i*9);c.quadraticCurveTo(x-148,141+i*13,x,73+i*7)
   c.quadraticCurveTo(x+166,111+i*14,x+309,72+i*5);c.strokeStyle='#160f18';c.stroke()
  }
 }
 for(let i=0;i<1400;i++){
  const x=random()*1220,y=random()*220
  line(x,y,x-3,y+random()*14,'#ffede522')
 }
 grain(12)
}

function drawWing(c){
 const {random,box,line,shade,glow,grain}=painter(c,601)
 // Local y=0 is the ceiling trim. The floor meets the original hall at y=204.
 box(0,0,2000,360,shade(0,360,'#0c0a0e','#292022','#0b090b'))
 box(0,9,2000,195,shade(9,195,'#201c20','#605454','#4b4140'))
 box(0,152,2000,53,shade(152,52,'#353635','#212321'))
 for(let i=0;i<580;i++){
  const x=random()*2000,y=random()*200
  glow(x,y,random()*61,random()*26,'#180e1425')
  box(x,y,random()*3,random()*39,'#19131822')
 }
 for(let i=0;i<27;i++){
  let x=random()*2000,y=10+random()*100
  for(let j=0;j<11;j++){
   const end=x+random()*17-12,h=random()*9
   line(x,y+1,end,y+h+1,'#c0a08e50')
   line(x,y,end,y+h,'#1a1619')
   x=end;y+=h
  }
 }
 box(0,195,2000,10,'#110d10');box(0,196,2000,2,'#4b4240')
 box(0,205,2000,73,shade(205,73,'#151517','#353334','#252326'))
 for(let y=205;y<278;y+=18){
  box(0,y,2000,1,'#0e0c1066')
  box(0,y+1,2000,1,'#f3bda00c')
  for(let x=0;x<2000;x+=32){
   box(x,y,1,18,'#0d0a0d61')
   box(x+1,y+1,31,17,random()<.5?'#bdb9aa07':'#05020812')
  }
 }
 for(const y of [4,276]){
  box(0,y,2000,12,shade(y,12,'#857263','#443936','#241d1e','#0f0c0e'))
  for(let x=0;x<2000;x+=135)box(x,y,2,10,'#100c0d')
 }
 box(0,288,2000,72,shade(288,72,'#191518','#322522','#181418','#0c0a0d'))
 for(let x=0;x<2000;x+=136)box(x,288,1,67,'#09070b88')
 function column(x){
  box(x-5,9,33,203,'#09080b70')
  box(x,10,24,198,shade(10,198,'#272328','#524c4a','#383636'))
  box(x,11,2,197,'#796458');box(x+19,11,5,197,'#201a1d')
  box(x-3,8,30,11,'#252024');box(x-2,200,28,11,'#241e1e');box(x-2,200,28,2,'#675448')
 }
 function lamp(x,y,color){
  box(x-40,y-6,80,15,'#0b0a0a')
  box(x-39,y-5,78,10,'#554c42')
  box(x-35,y-3,70,7,color)
  for(let i=-30;i<=30;i+=30)box(x+i,y-5,2,12,'#251920')
  glow(x,y,125,78,color+'58');glow(x,y,47,17,color+'b2')
  glow(x,226,105,44,color+'26')
 }
 function text(value,x,y,size,color){
  c.fillStyle=color;c.font='bold '+size+'px sans-serif';c.fillText(value,x,y)
 }
 function dormDoor(x){
  box(x-8,27,122,182,'#100d10')
  box(x-6,29,118,179,'#433938')
  box(x,34,106,172,shade(34,172,'#43251b','#ae6334','#ffe1a0'))
  const dx=x+36
  box(dx,37,100,171,'#0f0d0d')
  box(dx+2,39,95,166,shade(39,166,'#353131','#453f36','#1e1b1e'))
  box(dx+28,56,44,69,'#121214');box(dx+31,59,38,63,'#956238')
  for(let i=0;i<6;i++)box(dx+31+i*7,59,1,63,'#17181d75')
  box(dx+9,126,8,20,'#161416');box(dx+10,129,22,4,'#8c775b')
  glow(x+12,128,132,163,'#ffae542e')
  c.fillStyle=shade(205,71,'#ffb34a7a','#ffb56908')
  c.beginPath();c.moveTo(x,205);c.lineTo(x+36,205);c.lineTo(x+122,276);c.lineTo(x-5,276);c.fill()
 }
 dormDoor(116)
 box(70,42,36,34,'#141c1c');text('B',78,67,24,'#dfcb94')
 lamp(153,21,'#ffcc76')
 glow(160,134,310,270,'#ffba541c')
 // Steel lockers, labels and a red alarm recessed into the wall.
 for(let i=0;i<8;i++){
  const x=385+i*50
  box(x-3,48,56,169,'#151215')
  box(x,50,49,157,shade(50,157,'#454743','#383938','#222528'))
  box(x+1,51,46,1,'#8e8070');box(x+3,53,1,151,'#686151')
  for(let j=0;j<5;j++)box(x+10,64+5*j,29,2,'#141416')
  box(x+32,120,8,17,'#171619');box(x+33,121,4,9,'#897468')
  box(x+13,97,22,9,'#b0a285')
  text(String(28-i),x+18,105,8,'#242122')
  for(let j=0;j<12;j++)box(x+random()*46,57+random()*143,random()*6,2,'#1c111244')
 }
 box(539,49,43,160,'#0f0c10');box(540,132,41,4,'#403531')
 box(518,46,25,165,'#48403b');box(541,46,3,166,'#181619')
 box(302,61,46,77,'#211618');box(305,64,40,71,'#772721')
 box(320,74,11,11,'#ff5120');box(311,110,26,16,'#351618')
 box(322,15,4,46,'#141014');lamp(588,26,'#ff472e')
 glow(552,130,300,203,'#e7261748');glow(530,226,210,40,'#f636222d')
 text('←  B',810,135,31,'#c5b899')
 // Cut out the glass so the skyline moves separately behind the frames.
 for(let i=0;i<6;i++){
  const x=950+i*145
  box(x-6,20,154,157,'#110f15')
  c.clearRect(x,26,138,143)
  box(x,26,138,143,shade(26,143,'#0a0b1899','#617f9212','#0e0f1b77'))
  box(x,65,138,6,'#15131b');box(x,65,138,1,'#563431')
  box(x+67,26,5,143,'#15131b')
  box(x-5,26,2,140,'#614443')
  for(let j=0;j<74;j++)box(x+random()*137,26+random()*122,1,random()*21,'#deb5a227')
  box(x-7,170,154,7,'#362929');box(x-7,170,154,1,'#98705a')
  const reflection=shade(205,70,'#d4522820','#ee794240','#e6562e09')
  box(x,206,66,69,reflection);box(x+73,206,65,69,reflection)
  for(let j=0;j<47;j++)box(x+random()*113,209+random()*63,random()*26,1,'#ff925026')
 }
 for(const x of [912,1823,1984,337])column(x)
 box(1847,83,136,7,'#191619');box(1847,83,136,1,'#6a5849')
 for(const x of [1902,1923,1942]){
  box(x,13,11,196,'#161417');box(x+1,13,6,192,'#383434');box(x+2,13,2,192,'#655650')
  for(const y of [45,138,188])box(x-2,y,15,6,'#211d1d')
 }
 grain(15)
}
