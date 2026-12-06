import {effect, setChaseProximity, setMood} from './audio.js'

const $=s=>document.querySelector(s), map=$('#map'), modal=$('dialog')
let run, busy=false, player, targets, pos, bounds
const modes={screen:'화면 입력',sensor:'센서판'}
const characters=['주인공','태성','민재','도윤']
const directions={down:0,left:1,right:2,up:3}
const hints={
 clock:'시계가 10시 30분에 멈췄다. 짧은 바늘은 왼쪽 위, 긴 바늘은 아래를 향한다.',
 desk:'손전등 아래 쪽지. “빛이 사라지면 길도 사라진다. 바늘 끝 두 곳과 두 바늘이 만나는 축을 가려라.”',
 left:'왼쪽에서 비추니 선반 위 공구의 그림자가 왼쪽 위에서 중앙까지 드리운다.',
 right:'오른쪽에서 비추니 상자의 그림자가 중앙에서 오른쪽 아래까지 이어진다. 뚜껑에는 ‘두 그림자를 겹쳐라’.',
 roster:'오늘의 호출 번호. 정문 1 / 생활관 2 / 연병장 7.',
 radio:'“…생활관에서 먼저… 다음은 연병장… 정문은 마지막이다. 그 순서로 호출하면 받겠다.”',
 film:'정비 필름. 어두운 칸은 윗줄 왼쪽과 가운데, 가운데 줄 가운데, 아랫줄 왼쪽이다.',
 mirror:'장치 덮개의 메모. “잠금장치는 거울에 비친 필름을 읽는다. 위아래는 그대로 두고 좌우를 바꿀 것.”'
}
function node(parent, tag, text='', cls=''){
 const n=document.createElement(tag)
 n.textContent=text;n.className=cls;parent.append(n);return n
}
function button(parent,label,fn){
 const b=node(parent,'button',label)
 b.onclick=async()=>{
  if(busy)return
  busy=true
  try{await fn()}catch(e){alert(e.message)}finally{busy=false}
 }
 return b
}
async function api(action,value,name){
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action,value,name,id:run?.id||localStorage.run,rev:run?.rev})})
 const data=await res.json()
 if(!res.ok)throw Error(data)
 return data
}
async function go(a='next',v,n){
 run=await api(a,v,n)
 localStorage.run=run.id
 modal.close();render()
}
function panel(title){
 keys.clear()
 modal.replaceChildren()
 modal.className=''
 node(modal,'h2',title).id='panel-title'
 if(!modal.open)modal.showModal()
}
function closeButton(){button(modal,'닫기',()=>modal.close())}
function say(name,text,...actions){
 $('article').hidden=false
 const portrait=$('#portrait')
 const character=characters.indexOf(name.split(' · ')[0])
 portrait.hidden=character<0
 portrait.style.backgroundPositionX=character*100/3+'%'
 $('#who').textContent=name;$('#line').textContent=text
 $('nav').replaceChildren()
 for(const [label,fn] of actions)button($('nav'),label,fn)
}
function scene(file,name){
 keys.clear()
 destination=null
 chase=null
 nextStep=0
 delete map.dataset.moving
 map.dataset.scene=file
 map.replaceChildren();player=null;targets=[]
 map.classList.remove('title-map','pursuit','caught','blackout')
 map.style.backgroundImage='url(assets/'+file+'.png)'
 $('#location').textContent=name
}
function format(ms){
 return Math.floor(ms/60000)+'분 '+((ms%60000)/1000).toFixed(2)+'초'
}
function newGame(){
 panel('새 게임')
 modal.className='start-dialog'
 const form=node(modal,'form','','start-form')
 node(form,'p','설정에서 센서판을 보정한 뒤 시작하세요.')
 const label=node(form,'label','별명')
 label.htmlFor='nickname'
 const name=node(form,'input')
 name.id='nickname'
 name.placeholder='기록에 표시할 별명'
 name.maxLength=12
 const feedback=node(form,'p','','form-feedback')
 feedback.setAttribute('role','alert')
 const actions=node(form,'div','','start-actions')
 const start=node(actions,'button','게임 시작','primary')
 start.type='submit'
 button(actions,'닫기',()=>modal.close()).type='button'
 form.onsubmit=async event=>{
  event.preventDefault()
  if(busy)return
  busy=true
  start.disabled=true
  try{await go('new','sensor',name.value)}
  catch(error){feedback.textContent=error.message}
  finally{busy=false;start.disabled=false}
 }
 name.focus()
}
async function settings(){
 panel('설정')
 const options=node(modal,'div','','settings-grid')
 for(const [label,key] of [['배경음','musicMuted'],['효과음','mute']]){
  const row=node(options,'label',label)
  const check=node(row,'input')
  check.type='checkbox'
  check.checked=localStorage[key]!=='1'
  check.onchange=()=>{
   localStorage[key]=check.checked?'0':'1'
   setMood('quiet')
  }
 }
 const section=node(modal,'section','','calibration')
 node(section,'h3','센서판 보정')
 const status=node(section,'p')
 status.setAttribute('aria-live','polite')
 const buttons=node(section,'div','','calibration-actions')
 let state
 const bright=button(buttons,'1. 밝은 상태 측정',()=>measure('calibration-bright'))
 const dark=button(buttons,'2. 어두운 상태 측정',()=>measure('calibration-dark'))
 function describe(){
  dark.disabled=!state?.pending
  status.textContent=state?.pending?'9칸을 모두 가리고 어두운 상태를 측정하세요.'
   :state?.ready?'보정값을 저장했습니다. 다시 보정하려면 9칸을 모두 드러내세요.'
   :'조명을 켜고 9칸을 모두 드러낸 상태에서 측정하세요.'
 }
 async function measure(action){
  try{
   state=await api(action)
   describe()
  }catch(error){status.textContent=error.message}
 }
 bright.disabled=true
 dark.disabled=true
 closeButton()
 try{state=await api('calibration');describe()}
 catch(error){status.textContent=error.message}
 finally{bright.disabled=false}
}
setInterval(()=>$('time').textContent=run?format(run.ms??Date.now()-run.start*1000):'',100)
async function rank(mode='sensor'){
 const rows=await api('rank',mode)
 panel('탈출 기록 · '+modes[mode])
 for(const [key,label] of Object.entries(modes))button(modal,key==='screen'?'이전 화면 입력 기록':label,()=>rank(key))
 const list=node(modal,'ol')
 for(const [name,ms] of rows)node(list,'li',name+'　'+format(ms))
 if(!rows.length)node(modal,'p','아직 탈출한 사람이 없습니다.')
 closeButton()
}
function menu(){
 run=null;setMood('quiet');scene('yard','마지막 빛')
 map.classList.add('title-map')
 $('article').hidden=true
 const cover=node(map,'div','','cover')
 node(cover,'div','','moon');node(cover,'h1','ECLIPSE');node(cover,'small','마지막 빛')
 button(cover,'새 게임',newGame)
 button(cover,'이어하기',()=>go('load')).disabled=!localStorage.run
 button(cover,'탈출 기록',()=>rank())
 button(cover,'설정',settings)
}
$('#home').onclick=()=>{if(!busy)menu()}
function at(n,x,y){n.style.left=x+'%';n.style.top=y+'%'}
const keys=new Set()
const movement={ArrowLeft:[-1,0],a:[-1,0],ArrowRight:[1,0],d:[1,0],
 ArrowUp:[0,-1],w:[0,-1],ArrowDown:[0,1],s:[0,1]}
let destination, lastFrame=0, chase, nextStep=0
function clampPosition(x,y){
 return [Math.max(bounds[0],Math.min(x,bounds[1])),Math.max(bounds[2],Math.min(y,bounds[3]))]
}
function walk(x,y){
 pos=clampPosition(x,y)
 at(player,...pos)
 if(player.shadow)at(player.shadow,pos[0],pos[1]-1)
}
function face(sprite,direction){
 const row=directions[direction]*100/3+'%'
 sprite.style.setProperty('--sprite-y',row)
 sprite.shadow?.style.setProperty('--sprite-y',row)
}
function characterSprite(name,x,y,direction='down'){
 const sprite=node(map,'div','','sprite')
 sprite.setAttribute('role','img')
 sprite.setAttribute('aria-label',name)
 sprite.style.setProperty('--sprite-x',characters.indexOf(name)*100/3+'%')
 face(sprite,direction)
 at(sprite,x,y)
 return sprite
}
function castShadow(sprite){
 const shadow=node(map,'div','','cast-shadow')
 shadow.setAttribute('aria-hidden','true')
 for(const axis of ['x','y'])shadow.style.setProperty('--sprite-'+axis,sprite.style.getPropertyValue('--sprite-'+axis))
 return shadow
}
function soldier(x,y,limits){
 bounds=limits
 player=characterSprite('주인공',x,y)
 player.classList.add('hero')
 for(const part of ['body','foot-left','foot-right'])node(player,'span','','walk-'+part)
 if(map.dataset.scene==='hall'){
  player.shadow=castShadow(player)
  player.shadow.classList.add('hall-shadow')
 }
 walk(x,y)
}
function mark(x,y,label,fn,tx=x,ty=bounds[2]){
 const point=clampPosition(tx,ty)
 const interact=async()=>{
  if(busy)return
  busy=true
  try{await fn()}catch(error){alert(error.message)}finally{busy=false}
 }
 const b=node(map,'button',label)
 b.onclick=()=>{
  if(busy)return
  destination={point,resolve:interact}
  map.dataset.moving=''
 }
 b.className='mark';at(b,x,y);targets.push({b,point})
 return b
}
function tick(now){
 const dt=Math.min((now-lastFrame)/1000,.04)
 lastFrame=now
 requestAnimationFrame(tick)
 if(!player||player.inactive||modal.open)return
 let dx=0,dy=0
 if(destination){
  dx=destination.point[0]-pos[0];dy=(destination.point[1]-pos[1])/1.5
 }else if(!busy){
  for(const key of keys){
   dx+=movement[key][0]
   dy+=movement[key][1]
  }
 }
 const length=Math.hypot(dx,dy), step=(chase?24:40)*dt
 const before=pos
 if(length){
  const factor=destination?Math.min(length,step)/length:step/length
  face(player,Math.abs(dx)>=Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down'))
  walk(pos[0]+dx*factor,pos[1]+dy*factor*1.5)
 }
 const walking=before[0]!==pos[0]||before[1]!==pos[1]
 player.classList.toggle('walking',walking)
 if(walking&&now>=nextStep){
  effect('step')
  nextStep=now+(chase?225:285)
 }
 if(destination&&length<=step){
  const {resolve}=destination
  destination=null
  delete map.dataset.moving
  resolve?.()
 }
 for(const target of targets){
  const distance=Math.hypot(pos[0]-target.point[0],(pos[1]-target.point[1])/1.5)
  target.b.classList.toggle('nearby',distance<8)
 }
 if(chase&&!chase.stopped)followChase(dt)
}
requestAnimationFrame(tick)
function keyName(event){return event.key.length===1?event.key.toLowerCase():event.key}
document.addEventListener('keydown',event=>{
 if(modal.open||busy||!player||player.inactive||chase?.stopped||event.altKey||event.metaKey||event.ctrlKey)return
 const key=keyName(event)
 if(movement[key]){
  event.preventDefault()
  destination=null
  delete map.dataset.moving
  document.activeElement.blur()
  keys.add(key)
 }
 if(!event.repeat&&(key==='e'||(key==='Enter'&&document.activeElement===document.body))){
  const nearest=targets.find(target=>target.b.classList.contains('nearby'))
  if(nearest){event.preventDefault();nearest.b.click()}
 }
})
document.addEventListener('keyup',event=>keys.delete(keyName(event)))
window.addEventListener('blur',()=>keys.clear())
map.addEventListener('click',event=>{
 if(!player||player.inactive||busy||chase?.stopped||event.target.closest('button'))return
 const area=map.getBoundingClientRect()
 const point=clampPosition((event.clientX-area.x)/area.width*100,(event.clientY-area.y)/area.height*100)
 destination={point}
 map.dataset.moving=''
})
function sensorBoard(parent, active=()=>modal.open){
 const grid=node(parent,'div','','grid sensor-grid')
 grid.setAttribute('role','group')
 grid.setAttribute('aria-label','3×3 센서 상태')
 const cells=Array.from({length:9},(_,i)=>{
  const cell=node(grid,'span',i+1,'sensor-cell')
  cell.setAttribute('role','img')
  cell.setAttribute('aria-label',(i+1)+'번 센서')
  return cell
 })
 const status=node(parent,'p','','sensor-status')
 status.setAttribute('role','status')
 function canRead(){
  return grid.isConnected&&active()&&!document.hidden
 }
 async function poll(){
  if(!grid.isConnected||!active())return
  if(canRead()){
   try{
    const mask=await api('sample')
    cells.forEach((cell,i)=>{
     cell.dataset.covered=mask[i]==='1'
     cell.setAttribute('aria-label',(i+1)+'번 '+(mask[i]==='1'?'가림':'드러남'))
    })
    status.textContent=''
   }catch(error){status.textContent=error.message}
  }
  setTimeout(poll,350)
 }
 poll()
}
function sensorFeedback(parent){
 const feedback=node(parent,'p','','form-feedback')
 feedback.setAttribute('role','alert')
 return feedback
}
function puzzle(){
 panel('그림자 잠금 · 센서판')
 for(const key of run.clues)node(modal,'p',hints[key])
 if(run.scene==='relay'){
  const film=node(modal,'div','','filter-film')
  film.setAttribute('role','img')
  film.setAttribute('aria-label',hints.film)
  for(const bit of '110010100')node(film,'span','','film-'+bit)
 }
 node(modal,'p','1번은 왼쪽 뒤, 9번은 오른쪽 앞입니다. 센서판에 만든 그림자를 가만히 유지하세요.')
 sensorBoard(modal)
 const feedback=sensorFeedback(modal)
 button(modal,'잠금 해제',async()=>{
  try{await go('unlock');effect('latch')}
  catch(error){feedback.textContent=error.message;effect('wrong')}
 })
 closeButton()
}
function explore(room){
 scene(room?'room':'store',room?'01　생활관 A':'04　물품창고')
 if(!room)characterSprite(run.partner,43,56,'left')
 soldier(...(room?[41,79,[36,90,62,90]]:[32,78,[21,76,56,91]]))
 const clues=room?[[59,14,'벽시계','clock',52],[65,34,'책상','desk',66]]:
 [[20,29,'선반 비추기','left',22],[53,27,'공구 비추기','right',53]]
 function describe(key){
  say('조사 '+run.clues.length+'/2　·　'+(room?'생활관':run.partner+' 동행'),
   hints[key]||(room?'드르륵…… 문 아래로 검은 것이 지나간다. 다들 어디 간 거야?':'비상등 배터리는 잠긴 상자 안에 있다. 두 방향에서 빛을 비춰 보자.'),
   ['이동 안내',()=>{panel('탐색');node(modal,'p','방향키나 WASD를 누르고 있으면 이동합니다. 대상 가까이서 E 또는 Enter를 누르세요. 바닥이나 표시를 클릭해서 걸어갈 수도 있습니다.');closeButton()}])
 }
 for(const [x,y,label,key,tx] of clues){
  const found=run.clues.includes(key)
  mark(x,y,(found?'✓ ':'')+label,async()=>{
   if(!run.clues.includes(key))run=await api('find',key)
   for(const target of targets){
    if(target.b.textContent===label)target.b.textContent='✓ '+label
   }
   describe(key)
   if(!room){
    map.querySelector('.beam')?.remove()
    const beam=node(map,'div','','beam')
    beam.style.cssText='pointer-events:none;background:radial-gradient(circle at '+x+'% '+y+'%,#ffdc8e55,transparent 32%)'
   }
  },tx)
 }
 mark(room?88:77,room?30:36,room?'출입문':'배터리 상자',()=>{
  if(run.clues.length===2)puzzle()
  else say('잠금장치','주변을 조사해서 두 단서를 먼저 모으세요.')
 },room?88:76)
 describe(run.clues.at(-1))
}
const extraRooms={
 duty:{name:'당직실',message:'태성이 건넨 수신기로는 잡음만 들린다. 근무표와 마지막 녹음에서 응답 순서를 찾자.',
  clues:[[32,33,'근무표','roster'],[53,31,'녹음 재생','radio']],device:'무전기 호출'},
 relay:{name:'비상 조명실',message:'예비 배터리를 연결하자 잠금장치에 불이 들어온다. 필름과 덮개를 확인하자.',
  clues:[[41,35,'정비 필름','film'],[69,30,'덮개 메모','mirror']],device:'조명 잠금'}
}
function radioCall(){
 panel('무전기 호출')
 for(const key of run.clues)node(modal,'p',hints[key])
 const instruction=node(modal,'p')
 sensorBoard(modal)
 const feedback=sensorFeedback(modal)
 const send=button(modal,'신호 보내기',async()=>{
  try{
   run=await api('radio')
   effect('radio')
   if(run.scene==='duty-answered'){modal.close();render();return}
   feedback.textContent=''
   showSignalStep()
  }catch(error){feedback.textContent=error.message;effect('wrong')}
 })
 function showSignalStep(){
  const count=run.radio_step||0
  instruction.textContent=run.radio_release
   ?count+'/3 수신 · 모든 칸을 드러낸 뒤 확인하세요.'
   :count+'/3 수신 · 다음 호출 번호에 해당하는 센서 한 칸만 가리세요.'
  send.textContent=run.radio_release?'센서 드러내기 확인':'신호 보내기'
 }
 showSignalStep()
 closeButton()
}
function serviceRoom(id){
 const room=extraRooms[id]
 scene(id,room.name)
 soldier(43,79,[14,87,63,89])
 if(id==='relay')characterSprite('민재',82,71,'left')
 say('주인공',room.message)
 for(const [x,y,label,key] of room.clues){
  const marker=mark(x,y,run.clues.includes(key)?'✓ '+label:label,async()=>{
   if(!run.clues.includes(key))run=await api('find',key)
   if(key==='radio')effect('radio')
   marker.textContent='✓ '+label
   say(room.name,hints[key])
  })
 }
 mark(85,51,room.device,()=>{
  if(run.clues.length<room.clues.length){
   say(room.name,'두 단서를 먼저 조사하세요.')
   return
  }
  if(id==='duty')radioCall()
  else puzzle()
 })
}
const yardPositions=[[38,76],[58,72],[77,70]]
function yardScene(){
 scene('yard','05　연병장')
 yardPositions.forEach(([x,y],i)=>{
  const sprite=characterSprite(characters[i+1],x,y)
  sprite.classList.add('yard-sprite')
 })
}
function shadows(){
 yardScene()
 const nodes=yardPositions.map(([x,y],i)=>{
  const shadow=castShadow(map.querySelectorAll('.yard-sprite')[i])
  shadow.classList.add('yard-shadow')
  at(shadow,x,y-1)
  shadow.style.transitionDelay=i===2?'.38s':'0s'
  return shadow
 })
 const beam=node(map,'div','','beam')
 function aim(){
  const right=run.beam==='right'
  beam.style.background='radial-gradient(ellipse at '+(right?85:25)+'% 44%,#ffe3ad40,transparent 64%)'
  nodes.forEach(shadow=>shadow.style.setProperty('--angle',right?'48deg':'-48deg'))
 }
 aim()
 say('태성','손전등은 1번이 왼쪽, 3번이 오른쪽이야. 센서 한 칸만 가리고 빛을 비춰. 몸과 그림자가 같은 순간 움직이는지 봐.')
 const controls=node($('nav'),'div','','yard-controls')
 sensorBoard(controls,()=>true)
 const actions=node(controls,'div','','yard-actions')
 const pick=button(actions,'가린 칸으로 지목',async()=>{
  try{await go('pick');effect('blackout')}
  catch(error){feedback.textContent=error.message;effect('wrong')}
 })
 pick.hidden=run.scene!=='accuse'
 const help=node(controls,'p','지목은 4번 태성 · 5번 민재 · 6번 도윤입니다.')
 help.hidden=pick.hidden
 const feedback=sensorFeedback(controls)
 const aimButton=button(actions,'빛 방향 확인',async()=>{
  try{
   run=await api('aim')
   aim()
   pick.hidden=run.scene!=='accuse'
   help.hidden=pick.hidden
   feedback.textContent=''
  }catch(error){feedback.textContent=error.message;effect('wrong')}
 })
 actions.prepend(aimButton)
}
const lampPoint=[23,53]
const passagePoint=[10,73]

function yardLighting(){
 const light=node(map,'div','','yard-light')
 const [x,y]=lampPoint
 light.style.setProperty('--lamp-x',x+'%')
 light.style.setProperty('--lamp-y',y+'%')
 return light
}
function castYardShadow(sprite,x,y){
 const shadow=castShadow(sprite)
 shadow.classList.add('yard-shadow')
 shadow.style.setProperty('--angle','-32deg')
 at(shadow,x,y-1)
 return shadow
}
function runChase(stranger,x,y,yard){
 player.inactive=false
 chase={stranger,x,y,yard,elapsed:0,heartbeat:0,stopped:false}
 stranger.classList.add('hunter')
 map.classList.add('pursuit')
 setMood('danger')
 effect('wake')
}
function chaseScene(){
 scene('hall','02　복도')
 const stranger=characterSprite('도윤',85,53,'left')
 stranger.classList.add('hall-stranger')
 stranger.setAttribute('aria-label','쫓아오는 형체')
 soldier(64,53,[9,74,49,56])
 player.inactive=true
 setMood('uneasy')
 say('주인공','저 사람이 나를 향해 고개를 든다. 왼쪽 문까지 달려야 해.',
  ['달린다',()=>{
   runChase(stranger,85,53,false)
   const door=node(map,'div','왼쪽 문','escape-door')
   at(door,9,54)
   say('복도','← / A 키를 누르고 있거나 왼쪽 문을 클릭해 달리세요.')
  }])
}
function yardGoal(point,label){
 const sign=node(map,'button',label,'yard-goal')
 sign.type='button'
 at(sign,...point)
 sign.onclick=()=>{
  if(busy||!chase||chase.stopped)return
  keys.clear()
  destination={point}
  map.dataset.moving=''
 }
 return sign
}
function yardPreparation(){
 scene('yard','05　연병장')
 const sprint=run.scene==='yard-sprint'
 const [x,y]=sprint?[38,52]:[76,70]
 const stranger=characterSprite('도윤',x,y,'left')
 stranger.classList.add('yard-sprite','hall-stranger')
 stranger.setAttribute('aria-label','도윤의 모습을 한 괴물')
 soldier(...(sprint?[24,56]:[55,71]),[8,90,49,88])
 player.classList.add('yard-sprite')
 player.inactive=true
 const light=yardLighting()
 light.classList.toggle('lit',sprint)
 const [guardX,guardY]=sprint?[15,69]:[29,57]
 characterSprite('민재',guardX,guardY,'left').classList.add('yard-sprite')
 characterSprite('태성',13,75,'left').classList.add('yard-sprite')
 say('민재',sprint?'등이 켜졌어! 불빛이 버티는 동안 왼쪽 아래 통로로 뛰어!'
  :'태성은 통로 문에 가 있어. 넌 왼쪽 비상등까지 뛰어! 내가 불을 켜면 놈이 잠깐 멈출 거야.',[
  sprint?'통로로 달린다':'추격 시작',()=>{
   runChase(stranger,x,y,true)
   chase.light=light
   chase.goal=yardGoal(sprint?passagePoint:lampPoint,sprint?'열린 옆 통로':'비상등 아래로')
   say('연병장',sprint?'열린 옆 통로까지 달리세요. 불빛이 약해지기 전에 빠져나가야 합니다.'
    :'비상등 아래로 달리세요. 표식을 클릭하거나 방향키로 이동할 수 있습니다.')
  }
 ])
}
function freezeChase(){
 chase.stopped=true
 keys.clear()
 destination=null
 delete map.dataset.moving
}
function finishChase(action){
 const place=chase.yard?'연병장':'복도'
 const retry=chase.yard?yardPreparation:chaseScene
 freezeChase()
 setMood('aftermath')
 busy=true
 go(action).then(()=>effect('latch')).catch(error=>{
  say(place,error.message,['다시 시도',retry])
 }).finally(()=>{busy=false})
}
function reachLamp(){
 const encounter=chase
 freezeChase()
 busy=true
 api('yard-lamp').then(updated=>{
  run=updated
  encounter.light.classList.add('lit')
  encounter.goal.remove()
  encounter.goal=yardGoal(passagePoint,'열린 옆 통로')
  encounter.elapsed=0
  encounter.heartbeat=0
  encounter.stopped=false
  setChaseProximity(0)
  effect('latch')
  say('민재','지금이야! 놈이 빛을 피하는 동안 왼쪽 아래 옆 통로로 뛰어!')
 }).catch(error=>{
  say('연병장',error.message,['다시 시도',yardPreparation])
 }).finally(()=>{busy=false})
}
function distanceTo(x,y){
 return Math.hypot(pos[0]-x,(pos[1]-y)/1.5)
}
function followChase(dt){
 chase.elapsed+=dt
 const distance=distanceTo(chase.x,chase.y)
 setChaseProximity((33-distance)/27)
 if(!chase.yard&&pos[0]<=11){
  finishChase('escape-chase')
  return
 }
 if(chase.yard){
  if(run.scene==='yard-chase'&&distanceTo(...lampPoint)<4){
   reachLamp()
   return
  }
  if(run.scene==='yard-sprint'&&distanceTo(...passagePoint)<4){
   finishChase('escape-yard')
   return
  }
 }
 if(chase.elapsed>=chase.heartbeat){
  effect('near')
  chase.heartbeat=chase.elapsed+.52
 }
 const lit=run.scene==='yard-sprint'
 const delay=chase.yard?(lit?1.12:.72):.48
 if(chase.elapsed<delay)return
 const dx=pos[0]-chase.x, dy=(pos[1]-chase.y)/1.5
 if(distance<4.4){
  freezeChase()
  const cover=node(map,'div','','capture-cover')
  node(cover,'strong',chase.yard?'등 뒤에서 도윤의 목소리가 들린다.':'발소리가 멈췄다.')
  map.classList.add('caught')
  setMood('aftermath')
  effect('caught')
  const place=chase.yard?'연병장':'복도'
  const retry=chase.yard?yardPreparation:chaseScene
  say(place,'붙잡혔습니다. 직전 지점부터 다시 시작합니다. 탈출 시간은 계속 흐릅니다.',[
   chase.yard?'연병장 추격 다시 시도':'추격 다시 시도',retry
  ])
  return
 }
 const speed=chase.elapsed>2.8?39:30
 chase.x+=dx/distance*speed*dt
 chase.y+=dy/distance*speed*dt*1.5
 face(chase.stranger,dx<0?'left':'right')
 at(chase.stranger,chase.x,chase.y)
}
const endings={
 true:['TRUE ENDING','마지막 빛','울타리 밖으로 세 사람의 그림자가 길게 늘어졌다. 모두 발을 멈췄다. 이번엔 그림자도 동시에 멈췄다.'],
 bad:['BAD ENDING','잘못된 그림자','새벽까지 응답한 사람은 없었다. 녹음 끝에는 우리 셋이 동시에 문을 두드리는 소리만 남았다.'],
 hidden:['HIDDEN ENDING','대역','출입 기록에는 셋이 살아 돌아왔다고 적혔다. 아무도 내 이름을 실종자 명단에 올리지 않았다.']
}
function render(){
 const s=run.scene,next=label=>[label,()=>go()]
 setMood(endings[s]?'aftermath':['hall','inspect','chase','double','theft','replacement','compare','accuse'].includes(s)?'uneasy':'quiet')
 if(endings[s]){
  const [tag,title,text]=endings[s]
  scene(s==='bad'?'yard':'passage','종료')
  const cover=node(map,'div','','cover')
  node(cover,'small',tag);node(cover,'h2',title)
  if(s==='true')node(cover,'p',run.name+' · '+format(run.ms))
  say(title,text,['처음 화면',menu],['탈출 기록',()=>rank(run.mode)])
 }else if(s==='news'||s==='eclipse'){
  scene('room','00　붉은 예보')
  const cover=node(map,'div','','cover')
  node(cover,'small',s==='news'?'전날 밤　·　생활관':'다음 날　·　오전')
  node(cover,'h1',s==='news'?'21:00':'10:30')
  if(s==='news')say('라디오 뉴스','내일 오전 10시 30분경 전국 일부 지역에서 부분일식이 관측될 예정입니다.',next('다음 날'))
  else say('주인공','일식이라더니…… 대낮에 붉은 달이 떠 있다. 월식처럼. 사이렌이 울리고 눈앞이 캄캄해진다.',next('눈을 뜬다'))
 }else if(s==='room'||s==='store')explore(s==='room')
 else if(s==='duty'||s==='relay')serviceRoom(s)
 else if(s==='duty-answered'){
  scene('duty','당직실')
  say('무전 너머','“정문은 붉은빛이 번지면서 봉쇄됐다. 연병장 비상등을 켜면 옆 통로를 열어 주겠다. 배터리는 창고, 조명 제어는 창고 옆 정비실이다. 이동할 땐 서로 발밑을 봐.”',next('생존자들에게 돌아간다'))
 }
 else if(s==='chase')chaseScene()
 else if(['hall','inspect','voice'].includes(s)){
  scene('hall','02　복도')
  if(s!=='voice'){
   if(s==='inspect')node(map,'div','','hall-light')
   const stranger=characterSprite('도윤',82,53,'left')
   stranger.classList.add('hall-stranger')
   stranger.setAttribute('aria-label','비상등 아래의 인물')
  }
  soldier(s==='hall'?44:68,54,[9,74,49,56])
  if(s==='hall'){say('주인공','비상등 아래에 사람이 서 있다. 움직이지 않는다. 가까이 가서 발밑을 비춰 보자.');mark(81,61,'형체 비추기',()=>go(),70,53)}
  if(s==='inspect')say('주인공','내 그림자는 타일 위에 뻗어 있는데, 저 사람 발밑은 비어 있다. 방금까지 고개를 숙였던 사람이 나를 본다.',next('뒤로 물러난다'))
  if(s==='voice'){say('낯선 목소리','“이쪽이야!” 문틈에서 누군가 손을 내민다. 발밑에 그림자가 있다.');mark(13,61,'문으로',()=>go())}
 }else if(s==='dorm'||s==='briefing'||s==='choose'){
  scene('dorm','03　생활관 B')
  characterSprite('태성',34,69,'right')
  characterSprite('민재',53,72,'left')
  if(s==='choose')characterSprite('도윤',88,64,'left')
  if(s==='dorm')say('태성 · 부상병','사이렌이 멎었을 때 정전이 났어. 손전등으로 복도를 비췄는데, 쓰러진 병사 그림자가 일어나 벽을 타더라. 그 뒤로 그 병사 얼굴을 한 게 나를 불렀어.',next('민재에게 묻는다'))
  else if(s==='briefing')say('민재','태성을 끌고 여기까지 왔어. 조금 전까지 당직실에서 무전이 들렸는데 호출 번호가 안 맞아. 어디로 나갈 수 있는지 당직실부터 확인해 보자.',next('당직실로 이동'))
  else say('도윤','“다들 여기 있었네.” 발소리가 멎은 뒤 문턱의 그림자가 잠깐 흔들렸다. 누구와 창고에 갈까?',
   ...['민재','도윤'].map(n=>[n+(n==='민재'?'와':'과')+' 간다',()=>go('partner',n)]))
 }else if(s==='double'){
  scene('store','04　물품창고')
  characterSprite('도윤',61,67,'left')
  characterSprite('주인공',42,77,'right')
  say('도윤','“상자는 됐고, 손전등을 바닥에 내려놔. 여기선 네 그림자가 벽까지 닿거든.” 등 뒤에서 문이 잠긴다.',[
   '그림자를 확인한다',()=>{effect('blackout');return go()}
  ])
 }else if(s==='theft'){
  scene('store','04　물품창고')
  const victim=characterSprite('주인공',42,77,'right')
  const stolen=castShadow(victim)
  stolen.classList.add('stolen-shadow')
  at(stolen,42,76)
  characterSprite('도윤',61,67,'left')
  map.classList.add('blackout')
  say('도윤','“진짜 도윤은 복도에서 이미 쓰러졌어. 그때는 도윤의 얼굴만 흉내 냈지. 하지만 민재는 이제 발밑부터 보더라. 네 그림자까지 있으면 네 얼굴로 돌아가도 문을 열어 주겠지.”\n손전등이 굴러간다. 내 그림자가 그의 발밑으로 기어간다.',next('손전등이 꺼진다'))
 }else if(s==='replacement'){
  scene('dorm','03　생활관 B')
  characterSprite('민재',52,72,'right')
  const copy=characterSprite('주인공',77,68,'left')
  at(castShadow(copy),77,67)
  say('민재','“도윤이는?”\n내 얼굴을 한 것이 배터리를 내민다. “창고에 남았어. 일단 여기서 나가야겠어.” 내 목소리다. 민재는 그 발밑의 그림자를 보고 길을 비켜 준다.',next('문이 닫힌다'))
 }else if(s==='hidden-gate'){
  scene('passage','옆 통로 밖')
  const copy=characterSprite('주인공',53,72,'left')
  castYardShadow(copy,53,72)
  characterSprite('민재',40,76,'left')
  characterSprite('태성',35,67,'left')
  say('당직병','“출입 기록에 이름만 써. 셋이네.”\n내 이름이 적힌다. 서명을 끝낸 대역이 잠긴 창고 쪽으로 고개를 돌린다. 내 그림자는 그 발에 붙은 채 움직인다.',next('출입 기록을 덮는다'))
 }else if(s==='yard-reveal'){
  yardScene()
  characterSprite('주인공',55,81,'right').classList.add('yard-sprite')
  map.classList.add('blackout')
  say('주인공','“오른쪽으로 빛을 바꿨을 때 네 그림자만 늦게 움직였어. 복도에서 나를 쫓던 것도 너였지.”\n도윤은 고개를 끄덕인다. 그가 한 발도 떼기 전에 발밑의 그림자부터 우리 쪽으로 뻗는다.',next('연병장에서 달아난다'))
 }else if(s==='yard-chase'||s==='yard-sprint'){
  yardPreparation()
 }else if(s==='true-epilogue'){
  scene('passage','옆 통로 밖')
  const group=[['태성',34,68],['민재',42,76],['주인공',56,72]]
  for(const [name,x,y] of group)castYardShadow(characterSprite(name,x,y,'left'),x,y)
  say('태성','“문 닫았어. 저놈은 불빛 앞에서 멈췄고, 우리 셋은 밖으로 나왔어.”\n철문 너머에서 도윤의 목소리가 한 번 더 이름을 부른다. 이번엔 아무도 대답하지 않는다.',next('새벽길을 따라간다'))
 }else if(s==='bad-accusation'){
  yardScene()
  say(run.accused+' · 생존자','“내 발만 보지 말고 빛을 다시 움직여 봐. 내 그림자는 바로 따라왔잖아.”\n우리가 서로에게 손전등을 겨눈 사이, 뒤에 있던 도윤은 비상등으로 이어진 전선을 집어 든다.',[
   '뒤를 돌아본다',()=>{effect('blackout');return go()}
  ])
 }else if(s==='bad-blackout'){
  yardScene()
  map.classList.add('blackout')
  for(const sprite of map.querySelectorAll('.yard-sprite'))sprite.hidden=true
  say('민재','“등이 꺼졌어. 나는 여기 있어. 내 목소리가 또 들려도 그쪽으로 가지 마.”\n왼쪽 통로에서 똑같은 목소리가 손짓한다. 문이 닫히는 소리가 난다.',[
   '무전을 잡는다',()=>{effect('radio');return go()}
  ])
 }else if(s==='bad-radio'){
  scene('duty','당직실 · 마지막 녹음')
  map.classList.add('blackout')
  say('무전 기록','“옆 통로에서 세 명 보인다. 다들 같은 이름을 댄다. 안에서 목소리가 들려도 문 열지 마.”\n채널이 잠시 비었다. 마지막으로 도윤의 목소리가 들린다. “이제 불 꺼도 돼.”',next('녹음이 끝난다'))
 }else if(s==='yard'){
  yardScene()
  say('민재','비상등이 켜졌어. 그런데 저기 서 있는 사람 중 한 명은 우리가 알던 사람이 아니야. 발밑을 비춰 봐.',next('손전등 들기'))
 }else shadows()
}
menu()
