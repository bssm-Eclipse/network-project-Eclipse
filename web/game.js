import {dialogue, speech} from './dialogue.js'
import {night} from './night.js'
import {corridor,hallStart,hallStop,doorX} from './corridor.js'
import {parade,yardStart,trapPoint,lampX,gatePath,gateX,passagePoint} from './parade.js'
import {effect, setChaseProximity, setMood} from './audio.js'

const $=s=>document.querySelector(s), map=$('#map'), modal=$('dialog')
let run, account, busy=false, player, targets, pos, bounds, camera
const savedRun=()=>account?account.runId:localStorage.run
const endingKey=id=>account?'ending-'+account.username+'-'+id:'ending-'+id
let touchOnly=false
const modes={touch:'터치',screen:'화면 입력',sensor:'센서판'}
const characters=['주인공','태성','민재','도윤']
const heroName=()=>run?.name||'무명'
const heroSpeech=(text,suffix='')=>speech(heroName()+suffix,text,'주인공')
const directions={down:0,left:1,right:2,up:3}
const hints={
 clock:'초침이 떨리기만 한다. 열 시 반. 복도에서 마지막으로 발소리를 들은 시각이다.',
 desk:'도윤의 글씨다. “바늘 끝 두 군데. 한가운데 축까지. 세 곳에 그림자를 드리워.”',
 left:'선반 옆 벽에 그림자가 두 칸 남았다. 손전등을 껐는데도.',
 right:'공구를 치워도 자국이 있다. 상자 뚜껑에 적힌 글씨. “두 그림자를 겹쳐라.”',
 get roster(){
  const [dorm,yard,gate]=run.call||'271'
  return '정문 '+gate+'　/　생활관 '+dorm+'　/　연병장 '+yard
 },
 radio:'생활관부터 불러. 그다음 연병장, 마지막이 정문이야. 한 번 보낼 때마다 손 떼고.',
 film:'유리판에 검은 얼룩이 네 군데 있다. 모서리에 화살표가 보인다.',
 mirror:'“화살표는 위로. 거울 속 얼룩을 가릴 것.” 누가 거울을 긁어 놨다.'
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
const apiRoutes={
 'calibration':['GET','/api/calibration'],
 'calibration-bright':['PUT','/api/calibration/bright'],
 'calibration-dark':['PUT','/api/calibration/dark'],
 'new':['POST','/api/runs'],
 'load':['GET','/api/runs/{id}'],
 'sample':['GET','/api/runs/{id}/sensors'],
 'next':['POST','/api/runs/{id}/advance'],
 'find':['POST','/api/runs/{id}/clues'],
 'unlock':['POST','/api/runs/{id}/unlock'],
 'escape-chase':['POST','/api/runs/{id}/chase/escape'],
 'radio':['POST','/api/runs/{id}/radio/signals'],
 'isolate':['POST','/api/runs/{id}/rollcall/isolate'],
 'partner':['PATCH','/api/runs/{id}/partner'],
 'aim':['PATCH','/api/runs/{id}/flashlight'],
 'pick':['POST','/api/runs/{id}/accusations'],
 'yard-lamp':['POST','/api/runs/{id}/yard/lamp'],
 'escape-yard':['POST','/api/runs/{id}/yard/escape'],
 'rank':['GET','/api/leaderboard'],
}
async function api(action,value,name){
 const [method,route]=apiRoutes[action]
 let url=route.replace('{id}',encodeURIComponent(run?.id||savedRun()||''))
 const options={method}
 if(method==='GET'){
  if(action==='sample')url+='?rev='+encodeURIComponent(run.rev)
  if(action==='rank')url+='?mode='+encodeURIComponent(value)
 }else{
  options.headers={'Content-Type':'application/json'}
  if(run?.mode==='touch'&&['unlock','radio','isolate','aim','pick'].includes(action)){
   const board=document.querySelector('dialog[open] .touch-grid, nav .touch-grid')
   value=Array.from(board.children,cell=>cell.dataset.covered==='true'?'1':'0').join('')
   if(action==='radio'&&run.radio_release)value='000000000'
  }
  options.body=JSON.stringify({value,name,rev:run?.rev})
 }
 const res=await fetch(url,options)
 const data=await res.json()
 if(!res.ok)throw Error(data)
 return data
}
async function go(a='next',v,n){
 run=await api(a,v,n)
 if(account)account.runId=run.id
 else localStorage.run=run.id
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
const talk=dialogue(characters)
function tell(pages,...actions){
 talk.start(pages)
 for(const [label,fn] of actions)button($('nav'),label,fn)
}
function say(name,text,...actions){
 tell([speech(name,text)],...actions)
}
function narrate(text,...actions){
 tell([text],...actions)
}
function objective(text,...actions){
 talk.reset()
 $('#objective').textContent=text
 for(const [label,fn] of actions)button($('nav'),label,fn)
}
function scene(file,name){
 talk.reset()
 keys.clear()
 destination=null
 chase=null
 camera=null
 delete map.dataset.yard
 delete map.dataset.hall
 nextStep=0
 delete map.dataset.moving
 map.dataset.scene=file
 document.body.dataset.scene=file
 map.replaceChildren();player=null;targets=[]
 map.classList.remove('title-map','pursuit','caught','blackout','snared','tracking')
 map.style.backgroundImage='url(assets/'+file+'.png)'
 $('#location').textContent=name
}
function format(ms){
 return [Math.floor(ms/60000),Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(Math.floor(ms/10)%100).padStart(2,'0')
}
function newGame(){
 panel('새 게임')
 modal.className='start-dialog'
 const form=node(modal,'form','','start-form')
 const mode=node(form,'select')
 mode.setAttribute('aria-label','입력 방식')
 node(mode,'option','화면 터치').value='touch'
 if(touchOnly)mode.hidden=true
 else node(mode,'option','센서판 · 설정에서 보정 후 사용').value='sensor'
 const label=node(form,'label','주인공 이름')
 label.htmlFor='nickname'
 const name=node(form,'input')
 name.id='nickname'
 name.placeholder='비워 두면 무명'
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
  try{await go('new',mode.value,name.value)}
  catch(error){feedback.textContent=error.message}
  finally{busy=false;start.disabled=false}
 }
 if(!matchMedia('(pointer: coarse)').matches)name.focus()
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
 if(touchOnly){closeButton();return}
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
async function rank(mode='touch'){
 const rows=await api('rank',mode)
 panel('탈출 기록 · '+modes[mode])
 for(const [key,label] of Object.entries(modes))if(!touchOnly)button(modal,key==='screen'?'이전 화면 입력 기록':label,()=>rank(key))
 const list=node(modal,'ol')
 for(const [name,ms] of rows)node(list,'li',name+'　'+format(ms))
 if(!rows.length)node(modal,'p','아직 탈출한 사람이 없습니다.')
 closeButton()
}
async function accountRequest(path,method='GET',credentials){
 const options={method}
 if(credentials){
  options.headers={'Content-Type':'application/json'}
  options.body=JSON.stringify(credentials)
 }
 const response=await fetch(path,options)
 const data=await response.json()
 if(!response.ok)throw Error(data)
 return data
}
function accountDialog(register){
 const title=register?'회원가입':'로그인'
 panel(title)
 modal.className='start-dialog'
 const form=node(modal,'form','','start-form')
 const usernameLabel=node(form,'label','아이디')
 usernameLabel.htmlFor='account-username'
 const username=node(form,'input')
 username.id='account-username'
 username.name='username'
 username.autocomplete='username'
 username.pattern='[a-zA-Z0-9_]{3,24}'
 username.title='영문, 숫자, 밑줄 3~24자'
 username.required=true
 username.maxLength=24
 const passwordLabel=node(form,'label','비밀번호')
 passwordLabel.htmlFor='account-password'
 const password=node(form,'input')
 password.id='account-password'
 password.name='password'
 password.type='password'
 password.autocomplete=register?'new-password':'current-password'
 password.minLength=8
 password.maxLength=128
 password.required=true
 if(register)node(form,'small','아이디는 영문·숫자·밑줄 3~24자, 비밀번호는 8~128자로 입력하세요.')
 const feedback=node(form,'p','','form-feedback')
 feedback.setAttribute('role','alert')
 const actions=node(form,'div','','start-actions')
 const submit=node(actions,'button',title,'primary')
 submit.type='submit'
 button(actions,'닫기',()=>modal.close()).type='button'
 form.onsubmit=async event=>{
  event.preventDefault()
  if(busy)return
  busy=true
  submit.disabled=true
  feedback.textContent=''
  try{
   account=await accountRequest(register?'/api/accounts':'/api/session','POST',{
    username:username.value,password:password.value
   })
   modal.close()
   menu()
  }catch(error){
   feedback.textContent=error.message
  }finally{
   busy=false
   submit.disabled=false
  }
 }
 username.focus()
}
function menu(){
 run=null;setMood('quiet');scene('yard','마지막 빛')
 map.classList.add('title-map')
 map.style.backgroundImage='none'
 night(node(map,'div','','night'))
 const cover=node(map,'div','','cover')
 node(cover,'small','마 지 막　빛')
 node(cover,'h1','ECLIPSE')
 const list=node(cover,'div','','menu-list')
 button(list,'새 게임',newGame)
 button(list,'이어하기',()=>go('load')).disabled=!savedRun()
 button(list,'탈출 기록',()=>rank())
 button(list,'설정',settings)
 const accountActions=node(cover,'div','','account-actions')
 if(touchOnly)accountActions.hidden=true
 else if(account){
  node(accountActions,'span',account.username)
  button(accountActions,'로그아웃',async()=>{
   await accountRequest('/api/session','DELETE')
   account=null
   menu()
  })
 }else{
  button(accountActions,'로그인',()=>accountDialog(false))
  button(accountActions,'회원가입',()=>accountDialog(true))
 }
 const stamps=node(cover,'div','','stamps')
 for(const [id,[,label]] of Object.entries(endings)){
  if(localStorage[endingKey(id)])node(stamps,'span',label)
 }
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
 camera?.track(pos[0])
 const feet=chase?.yard?gatePath(...pos):pos[1]
 at(player,pos[0],feet)
 map.style.setProperty('--px',(pos[0]-(camera?.offset||0))+'%')
 map.style.setProperty('--py',(feet-12)+'%')
 if(player.shadow)at(player.shadow,pos[0],feet-1)
}
function face(sprite,direction){
 const row=directions[direction]*100/3+'%'
 sprite.style.setProperty('--sprite-y',row)
 sprite.shadow?.style.setProperty('--sprite-y',row)
}
function characterSprite(name,x,y,direction='down'){
 const sprite=node(camera?.world||map,'div','','sprite')
 sprite.setAttribute('role','img')
 sprite.setAttribute('aria-label',name==='주인공'?heroName():name)
 sprite.style.setProperty('--sprite-x',characters.indexOf(name)*100/3+'%')
 face(sprite,direction)
 at(sprite,x,y)
 return sprite
}
function castShadow(sprite){
 const shadow=node(camera?.world||map,'div','','cast-shadow')
 shadow.setAttribute('aria-hidden','true')
 for(const axis of ['x','y'])shadow.style.setProperty('--sprite-'+axis,sprite.style.getPropertyValue('--sprite-'+axis))
 return shadow
}
function addStride(sprite){
 sprite.classList.add('runner')
 for(const part of ['body','foot-left','foot-right'])node(sprite,'span','','walk-'+part)
}
function soldier(x,y,limits){
 bounds=limits
 player=characterSprite('주인공',x,y)
 player.classList.add('hero')
 addStride(player)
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
 const b=node(map,'button')
 b.setAttribute('aria-label',label)
 node(b,'span',label)
 b.classList.toggle('found',label.startsWith('✓'))
 b.onclick=()=>{
  if(busy)return
  destination={point,resolve:interact}
  map.dataset.moving=''
 }
 b.className='mark';at(b,x,y);targets.push({b,point})
 return b
}
function foundMark(marker,label){
 marker.firstChild.textContent='✓ '+label
 marker.setAttribute('aria-label','✓ '+label)
 marker.classList.add('found')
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
 const tangled=chase?.trap&&distanceTo(...trapPoint)<6
 if(tangled&&!map.classList.contains('snared')){
  map.classList.add('snared')
  effect('wake')
  $('#objective').textContent='발목에 감겼다! 스페이스나 섬광을 눌러!'
 }
 const speed=tangled?2:chase?36:40
 const length=Math.hypot(dx,dy), step=speed*dt
 const before=pos
 if(length){
  const factor=destination?Math.min(length,step)/length:step/length
  face(player,Math.abs(dx)>=Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down'))
  walk(pos[0]+dx*factor,pos[1]+dy*factor*1.5)
 }
 const walking=before[0]!==pos[0]||before[1]!==pos[1]
 player.classList.toggle('walking',walking)
 if(chase?.yard)moveSquad(walking)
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
function keyName(event){
 // Korean input can report a consonant or "Process" for the same physical key.
 if(/^Key[WASDE]$/.test(event.code))return event.code.slice(3).toLowerCase()
 return event.key.length===1?event.key.toLowerCase():event.key
}
document.addEventListener('keydown',event=>{
 if(modal.open||busy||event.altKey||event.metaKey||event.ctrlKey)return
 if(talk.open&&!chase&&(event.key==='Enter'||event.code==='Space')&&
    !event.target.closest('nav,header')){
  event.preventDefault()
  if(!event.repeat)talk.next()
  return
 }
 if(!player||player.inactive||chase?.stopped||chase?.outside)return
 if(event.code==='Space'&&chase?.yard&&!event.repeat){
  event.preventDefault()
  flash()
  return
 }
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
 if(!player||player.inactive||busy||chase?.stopped||chase?.outside||event.target.closest('button'))return
 const area=map.getBoundingClientRect()
 const x=(event.clientX-area.x)/area.width*100+(camera?.offset||0)
 if(camera&&chase&&x<pos[0]){
  if(chase.yard)runAcrossYard()
  else runToDorm()
  return
 }
 const point=clampPosition(x,(event.clientY-area.y)/area.height*100)
 destination={point}
 map.dataset.moving=''
})
function sensorBoard(parent, active=()=>modal.open){
 const grid=node(parent,'div','','grid sensor-grid')
 grid.setAttribute('role','group')
 if(run.mode==='touch'){
  grid.classList.add('touch-grid')
  grid.setAttribute('aria-label','3×3 터치판')
  const multi=['room','store','relay'].includes(run.scene)
  function select(cell,covered){
   cell.dataset.covered=covered
   cell.setAttribute('aria-pressed',covered)
  }
  for(let i=1;i<=9;i++){
   const cell=node(grid,'button',i,'sensor-cell')
   cell.type='button'
   select(cell,false)
   cell.onclick=()=>{
    if(busy)return
    const covered=cell.dataset.covered!=='true'
    if(!multi)for(const other of grid.children)select(other,false)
    select(cell,covered)
    effect('switch')
   }
  }
  return
 }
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
  if(canRead()&&!busy){
   const revision=run.rev
   try{
    const mask=await api('sample')
    if(!grid.isConnected||!active())return
    cells.forEach((cell,i)=>{
     cell.dataset.covered=mask[i]==='1'
     cell.setAttribute('aria-label',(i+1)+'번 '+(mask[i]==='1'?'가림':'드러남'))
    })
    status.textContent=''
   }catch(error){
    if(canRead()&&!busy&&run.rev===revision)status.textContent=error.message
   }
  }
  setTimeout(poll,220)
 }
 poll()
}
function sensorFeedback(parent){
 const feedback=node(parent,'p','','form-feedback')
 feedback.setAttribute('role','alert')
 return feedback
}
function evidence(parent,key){
 const tile=node(parent,'div','','evidence')
 if(key==='clock'){
  const dial=node(tile,'div','','dial')
  dial.setAttribute('role','img')
  dial.setAttribute('aria-label','짧은 바늘은 왼쪽 위, 긴 바늘은 아래')
  for(let i=1;i<=12;i++){
   const n=node(dial,'i',i)
   at(n,50+39*Math.sin(i*Math.PI/6),50-39*Math.cos(i*Math.PI/6))
  }
 }else{
  const film=node(tile,'div','','filter-film')
  const mask={left:'100010000',right:'000010001',film:run.film||'110010100'}[key]
  film.setAttribute('role','img')
  film.setAttribute('aria-label','그림자 위치 '+[...mask].flatMap((bit,i)=>bit==='1'?[i+1]:[]).join(', '))
  for(const bit of mask)node(film,'span','','film-'+bit)
 }
}
function lockPanel(title){
 panel(title)
 modal.className='lock'
 const layout=node(modal,'div','','lock-layout')
 const file=node(layout,'section','','paper')
 const id=run.scene
 node(file,'b',{room:'생활관  /  멈춘 시계',store:'물품창고  /  잔상',relay:'조명실  /  원본 ↑',duty:'당직실  /  근무표'}[id])
 const pieces=node(file,'div','','pieces')
 for(const key of {room:['clock'],store:['left','right'],relay:['film'],duty:[]}[id]){
  if(key==='right')node(pieces,'b','+')
  evidence(pieces,key)
 }
 if(id==='duty'){
  node(file,'p',hints.roster)
  node(file,'b','마지막 교신')
 }
 node(file,'p',hints[{room:'desk',store:'right',relay:'mirror',duty:'radio'}[id]])
 const device=node(layout,'section','','device')
 node(device,'b',run.mode==='touch'?'터치판　 /　뒤쪽 ↑':'감광판　 /　뒤쪽 ↑')
 sensorBoard(device)
 return device
}
function puzzle(){
 const device=lockPanel({room:'출입문',store:'배터리 상자',relay:'조명 잠금'}[run.scene])
 node(device,'p',run.mode==='touch'?'눌러서 가리고, 다시 눌러 해제하세요.':'가린 칸이 어두워집니다. 확인할 때까지 유지하세요.')
 const feedback=sensorFeedback(modal)
 button(modal,'잠금 해제',async()=>{
  try{await go('unlock');effect('latch')}
  catch(error){feedback.textContent=error.message;effect('wrong')}
 })
 closeButton()
}
function disturbance(){
 const room=map.dataset.scene
 const [x,y]={room:[89,49],store:[31,45],duty:[89,48],relay:[90,48]}[room]
 const visitor=characterSprite('도윤',x,y,'left')
 visitor.setAttribute('aria-hidden','true')
 visitor.classList.add('visitor')
 effect('knock')
 setTimeout(()=>visitor.remove(),1500)
}
function explore(room){
 scene(room?'room':'store',room?'01　생활관 A':'04　물품창고')
 if(!room)characterSprite(run.partner,43,56,'left')
 soldier(...(room?[41,79,[36,90,62,90]]:[32,78,[21,76,56,91]]))
 const clues=room?[[59,14,'벽시계','clock',53],[65,34,'책상','desk',66]]:
 [[8,31,'선반 비추기','left',22],[77,29,'공구 비추기','right',73]]
 function describe(key){
  const intro=room?['드르륵…… 문 아래로 검은 것이 지나간다.',heroSpeech('다들 어디 간 거야?')]:
   [speech(run.partner,run.partner==='민재'
    ?'비상등 배터리, 저 상자에 있어. 내가 잡고 있을 테니까 양쪽 좀 비춰 줘.'
    :'양쪽 다 비춰 봐. 비상등 배터리는 저 안에 있어. 문은 내가 닫을게.')]
  tell(key?[hints[key]]:intro,
   ['이동 안내',()=>{panel('탐색');node(modal,'p',run.mode==='touch'?'바닥을 누르면 이동합니다. 단서나 문을 누르면 걸어가서 조사합니다.':'방향키나 WASD를 누르고 있으면 이동합니다. 대상 가까이서 E 또는 Enter를 누르세요. 바닥이나 표시를 클릭해서 걸어갈 수도 있습니다.');closeButton()}])
  if(['clock','left','right'].includes(key))evidence($('#line'),key)
 }
 for(const [x,y,label,key,tx] of clues){
  const found=run.clues.includes(key)
  mark(x,y,(found?'✓ ':'')+label,async()=>{
   if(!run.clues.includes(key)){
    run=await api('find',key)
    if(run.clues.length===2)disturbance()
   }
   for(const target of targets){
    if(target.b.textContent===label)foundMark(target.b,label)
   }
   describe(key)
   if(!room){
    map.querySelector('.beam')?.remove()
    const beam=node(map,'div','','beam')
    beam.style.cssText='pointer-events:none;background:radial-gradient(circle at '+x+'% '+y+'%,#ffdc8e55,transparent 32%)'
   }
  },tx)
 }
 mark(room?89:63,room?32:26,room?'출입문':'배터리 상자',()=>{
  if(run.clues.length===2)puzzle()
  else narrate('주변을 조사해서 두 단서를 먼저 모으세요.')
 },room?88:54)
 describe(run.clues.at(-1))
}
const extraRooms={
 duty:{name:'당직실',message:'태성이 건넨 수신기로는 잡음만 들린다. 근무표와 마지막 녹음에서 응답 순서를 찾자.',
  clues:[[31,33,'근무표','roster',30],[48,32,'녹음 재생','radio',46]],device:'무전기 호출',point:[56,32,62]},
 relay:{name:'비상 조명실',message:'예비 배터리를 연결하자 잠금장치에 불이 들어온다. 필름과 덮개를 확인하자.',
  clues:[[40,36,'정비 필름','film',40],[64,26,'덮개 메모','mirror',62]],device:'조명 잠금',point:[78,40,81]}
}
function radioCall(){
 const device=lockPanel('무전기 호출')
 const instruction=node(device,'p')
 const feedback=sensorFeedback(modal)
 const send=button(modal,'신호 보내기',async()=>{
  try{
   send.disabled=true
   run=await api('radio')
   effect('radio')
   if(run.scene==='duty-answered'){modal.close();render();return}
   feedback.textContent=''
   showSignalStep()
  }catch(error){feedback.textContent=error.message;effect('wrong')}
  finally{send.disabled=false}
 })
 function showSignalStep(){
  const count=run.radio_step||0
  if(run.mode==='touch'){
   for(const cell of device.querySelectorAll('.sensor-cell')){
    cell.disabled=!!run.radio_release
    if(!run.radio_release){
     cell.dataset.covered=false
     cell.setAttribute('aria-pressed','false')
    }
   }
   instruction.textContent=count+'/3 수신 · '+(run.radio_release?'해제를 눌러 다음 신호를 준비하세요.':'번호 한 칸을 누르세요.')
   send.textContent=run.radio_release?'해제':'신호 보내기'
   return
  }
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
 narrate(room.message)
 for(const [x,y,label,key,tx] of room.clues){
  const marker=mark(x,y,run.clues.includes(key)?'✓ '+label:label,async()=>{
   if(!run.clues.includes(key)){
    run=await api('find',key)
    if(run.clues.length===2)disturbance()
   }
   if(key==='radio')effect('radio')
   foundMark(marker,label)
   if(key==='radio')say('녹음 테이프',hints.radio)
   else narrate(hints[key])
   if(key==='film')evidence($('#line'),key)
  },tx)
 }
 mark(room.point[0],room.point[1],room.device,()=>{
  if(run.clues.length<room.clues.length){
   narrate('두 단서를 먼저 조사하세요.')
   return
  }
  if(id==='duty')radioCall()
  else puzzle()
 },room.point[2])
}
function lineup(){return run.lineup||characters.slice(1)}
const yardPositions=[[38,76],[58,72],[77,70]]
function yardScene(){
 scene('yard','05　연병장')
 yardPositions.forEach(([x,y],i)=>{
  const sprite=characterSprite(lineup()[i],x,y)
  sprite.classList.add('yard-sprite')
 })
}
function shadows(){
 yardScene()
 const nodes=yardPositions.map(([x,y],i)=>{
  const shadow=castShadow(map.querySelectorAll('.yard-sprite')[i])
  shadow.classList.add('yard-shadow')
  at(shadow,x,y-1)
  shadow.style.transitionDelay=lineup()[i]==='도윤'?'.68s':'0s'
  return shadow
 })
 const beam=node(map,'div','','beam')
 function aim(){
  const right=run.beam==='right'
  beam.style.background='radial-gradient(ellipse at '+(right?85:25)+'% 44%,#ffe3ad40,transparent 64%)'
  nodes.forEach(shadow=>shadow.style.setProperty('--angle',run.beam?(right?'48deg':'-48deg'):'0deg'))
 }
 aim()
 say('태성','잠깐, 불 좀 옮겨 봐. 방금 그림자 하나가 늦게 따라왔어.')
 const controls=node($('nav'),'div','','yard-controls')
 sensorBoard(controls,()=>true)
 const actions=node(controls,'div','','yard-actions')
 const pick=button(actions,'가린 칸으로 지목',async()=>{
  try{await go('pick');effect('blackout')}
  catch(error){feedback.textContent=error.message;effect('wrong')}
 })
 pick.hidden=run.scene!=='accuse'
 const help=node(controls,'p')
 yardPositions.forEach(([x,y],i)=>at(node(map,'span',(i+4)+'  '+lineup()[i],'id-tag'),x,y-21))
 function showHelp(){
  help.textContent=pick.hidden?'왼쪽 1번과 오른쪽 3번을 한 칸씩 가려 양쪽에서 비춰 보세요.'
   :'지목할 사람의 번호 한 칸만 가리세요. 빛을 다시 옮겨도 됩니다.'
 }
 showHelp()
 const feedback=sensorFeedback(controls)
 const aimButton=button(actions,'빛 방향 확인',async()=>{
  try{
   run=await api('aim')
   aim()
   pick.hidden=run.scene!=='accuse'
   showHelp()
   feedback.textContent=pick.hidden?(run.beam==='right'?'이제 왼쪽 1번을 가려.':'이제 오른쪽 3번을 가려.'):''
   effect('latch')
  }catch(error){feedback.textContent=error.message;effect('wrong')}
 })
 actions.prepend(aimButton)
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
function runToDorm(){
 if(!chase||chase.stopped)return
 destination={point:[hallStop,53]}
 map.dataset.moving=''
}
function chaseScene(){
 scene('hall','02　복도')
 camera=corridor(map,$('#location'))
 const stranger=characterSprite('도윤',hallStart+21,53,'left')
 stranger.classList.add('hall-stranger')
 stranger.setAttribute('aria-label','쫓아오는 형체')
 soldier(hallStart,53,[hallStop,hallStart+10,49,56])
 player.inactive=true
 setMood('uneasy')
 narrate('뒤에서 슬리퍼 끄는 소리가 빨라진다. 왼쪽 복도 끝, 생활관 B에 불이 켜져 있다.',
  ['달린다',()=>{
   runChase(stranger,hallStart+21,53,false)
   objective('← 또는 A를 계속 누르거나, 왼쪽 바닥을 눌러 달리세요.',['생활관 B로 달리기',runToDorm])
  }])
}
function runAcrossYard(){
 if(busy||!chase||chase.stopped)return
 keys.clear()
 destination={point:passagePoint}
 map.dataset.moving=''
}
function yardGoal(label){
 const sign=node(map,'button',label,'yard-goal')
 sign.type='button'
 sign.setAttribute('aria-label',label)
 sign.onclick=runAcrossYard
 return sign
}
function rollcall(){
 scene('duty','당직실　/　점호 감시망')
 setMood('uneasy')
 const feeds=node(map,'div','','feeds')
 const header=node(feeds,'div','●  REC　　10:30:00　  /　  생활관 감시망','feed-header')
 const views=node(feeds,'div','','feed-grid')
 const frames=Array.from({length:9},(_,i)=>{
  const frame=node(views,'div','','camera')
  node(frame,'b','0'+(i+1))
  const guard=characterSprite('태성',50,67,'right')
  frame.append(guard)
  const shadow=castShadow(guard)
  frame.append(shadow)
  at(shadow,50,66)
  return {frame,shadow}
 })
 const missed=run.misses||0
 if(missed){
  effect(missed%2?'wake':'blackout')
  if(missed%2)feeds.classList.add('breach')
  else feeds.classList.add('reboot')
 }
 if(missed)narrate(missed%2?'문고리가 돌아간다. 한 번 더 틀리면 화면이 섞인다.':
  '정전으로 채널이 바뀌었다. 다시 발밑을 봐.')
 else say('당직병','내가 불을 옮길게. 발밑 잘 봐. 그림자가 늦게 움직이는 놈, 그 번호만 가려.')
 const controls=node($('nav'),'div','','yard-controls')
 sensorBoard(controls,()=>true)
 const actions=node(controls,'div','','yard-actions')
 const sweep=button(actions,'다시 비추기',()=>scan())
 if(!missed)node(controls,'p','한 번에 맞히면 섬광을 한 번 더 쓸 수 있습니다.')
 button(actions,'회선 차단',async()=>{
  try{
   await go('isolate')
   if(run.scene==='rollcall-clear')effect('latch')
  }catch(error){feedback.textContent=error.message;effect('wrong')}
 })
 const feedback=sensorFeedback(controls)
 let side=false,timer
 function scan(){
  clearTimeout(timer)
  if(!feeds.isConnected)return
  if(document.hidden){timer=setTimeout(scan,500);return}
  side=!side
  sweep.disabled=true
  effect('switch')
  header.textContent='●  REC　　10:30:00　  /　  '+(side?'◀  좌측 조명':'우측 조명  ▶')
  for(const [i,{frame,shadow}] of frames.entries()){
   frame.classList.toggle('left',side)
   const turn=()=>shadow.classList.toggle('swing',side)
   if(i+1===run.late)setTimeout(turn,740)
   else turn()
  }
  setTimeout(()=>{sweep.disabled=false},950)
  timer=setTimeout(scan,3300)
 }
 timer=setTimeout(scan,missed?1450:900)
}

function flash(){
 if(!chase?.yard||chase.stopped||chase.outside||!chase.power||chase.stun>0)return
 chase.power--
 chase.stun=1.3
 chase.control.textContent='섬광　× '+chase.power
 chase.control.disabled=!chase.power
 chase.trap?.remove()
 chase.trap=null
 map.classList.remove('snared')
 effect('switch')
 const flare=node(map,'div','','flare')
 setTimeout(()=>flare.remove(),550)
 chase.stranger.classList.add('stunned')
 $('#objective').textContent='놈이 눈을 가렸다. 지금 뛰어!'
}
function sprintControls(){
 const encounter=chase
 encounter.control=button($('nav'),'섬광　× '+encounter.power,flash)
 encounter.control.disabled=!encounter.power
 if(run.mode!=='touch')node($('nav'),'span','Space　/　손전등','shortcut')
}
function trap(){
 const snare=node(camera.world,'div','','snare')
 at(snare,...trapPoint)
 for(let i=0;i<5;i++){
  const arm=node(snare,'i')
  arm.style.setProperty('--turn',(i-2)*38+'deg')
 }
 return snare
}

function moveSquad(walking){
 for(const {sprite,lead,y} of chase.squad){
  const x=pos[0]-lead
  const feet=gatePath(x,y)
  at(sprite,x,feet)
  at(sprite.shadow,x,feet-1)
  sprite.classList.toggle('walking',walking)
 }
}
function yardPreparation(){
 scene('yard','05　연병장')
 const sprint=run.scene==='yard-sprint'
 const start=sprint?lampX:yardStart
 camera=parade(map,$('#location'))
 camera.beacon.classList.toggle('lit',sprint)
 const stranger=characterSprite('도윤',start+21,70,'left')
 stranger.classList.add('yard-sprite','hall-stranger')
 stranger.setAttribute('aria-label','도윤의 모습을 한 괴물')
 const squad=[['태성',22,68],['민재',14,76]].map(([name,lead,y])=>{
  const sprite=characterSprite(name,start-lead,y,'left')
  sprite.classList.add('yard-sprite')
  addStride(sprite)
  sprite.shadow=castYardShadow(sprite,start-lead,y)
  return {sprite,lead,y}
 })
 soldier(start,71,[passagePoint[0],start+10,58,85])
 player.classList.add('yard-sprite')
 face(player,'left')
 player.shadow=castYardShadow(player,start,71)
 player.inactive=true
 say('민재',sprint?'저기 철책 끝에 문 열려 있어! 이쪽이야!'
  :'관람대 지나서 비상등까지 뛰어! 또 발목 잡히면 손전등 켜고!',[
  sprint?'통로로 달린다':'추격 시작',()=>{
   runChase(stranger,start+21,70,true)
   chase.squad=squad
   chase.power=sprint?(run.power??1):1+Number(!!run.reserve)
   if(!sprint)chase.trap=trap()
   chase.goal=yardGoal(sprint?'열린 옆 통로':'비상등 아래로')
   if(run.mode==='touch')objective(sprint?'왼쪽 바닥을 눌러 옆문까지 달리세요.':'왼쪽 바닥을 눌러 달리세요. 붙잡히면 섬광을 누르세요.')
   else objective(sprint?'← 또는 A로 철책을 따라 옆문까지 달리세요.'
    :'← 또는 A로 달리세요. 검은 손은 위아래로 피하거나 섬광으로 떼어낼 수 있어요.')
   sprintControls()
  }
 ])
}
function freezeChase(){
 chase.stopped=true
 if(chase.yard){
  chase.goal.remove()
  player.classList.remove('walking')
  moveSquad(false)
 }
 keys.clear()
 destination=null
 delete map.dataset.moving
}
function finishChase(action){
 const retry=chase.yard?yardPreparation:chaseScene
 freezeChase()
 setMood('aftermath')
 busy=true
 go(action).then(()=>effect(action==='escape-yard'?'knock':'latch')).catch(error=>{
  objective(error.message,['다시 시도',retry])
 }).finally(()=>{busy=false})
}
function reachLamp(){
 const encounter=chase
 // Pause simulation during the save without losing a held key or a tap destination.
 encounter.stopped=true
 player.inactive=true
 busy=true
 api('yard-lamp',encounter.power).then(updated=>{
  run=updated
  camera.beacon.classList.add('lit')
  player.inactive=false
  encounter.trap?.remove()
  encounter.trap=null
  encounter.goal.textContent='열린 옆 통로'
  encounter.goal.setAttribute('aria-label','열린 옆 통로')
  bounds[1]=lampX+10
  encounter.stopped=false
  setChaseProximity(0)
  effect('latch')
  $('#objective').textContent='철책을 따라 왼쪽으로! 옆문이 열렸습니다.'
 }).catch(error=>{
  freezeChase()
  objective(error.message,['다시 시도',yardPreparation])
 }).finally(()=>{busy=false})
}
function distanceTo(x,y){
 return Math.hypot(pos[0]-x,(pos[1]-y)/1.5)
}
function followChase(dt){
 chase.elapsed+=dt
 const distance=distanceTo(chase.x,chase.y)
 setChaseProximity((33-distance)/27)
 if(!chase.yard){
  if(pos[0]<=198&&!chase.crossed){chase.crossed=true;effect('blackout')}
  if(pos[0]<=92&&!chase.lockers){chase.lockers=true;effect('knock')}
  if(pos[0]<=50&&!chase.door){chase.door=true;effect('latch')}
  if(pos[0]<=hallStop){
   finishChase('escape-chase')
   return
  }
 }
 if(chase.yard){
  if(run.scene==='yard-chase'&&pos[0]<=lampX){
   reachLamp()
   return
  }
  if(run.scene==='yard-sprint'&&pos[0]<=gateX-4&&!chase.outside){
   chase.outside=true
   keys.clear()
   destination={point:passagePoint}
   map.dataset.moving=''
   chase.stranger.classList.add('blocked')
   at(chase.stranger,gateX,65)
   setMood('aftermath')
   chase.goal.remove()
   chase.control.disabled=true
   effect('latch')
   $('#objective').textContent='등 뒤에서 철문이 닫혔다.'
  }
  if(chase.outside&&pos[0]<=passagePoint[0]){
   finishChase('escape-yard')
   return
  }
 }
 if(chase.outside)return
 if(chase.elapsed>=chase.heartbeat){
  effect('near')
  chase.heartbeat=chase.elapsed+.52
 }
 const lit=run.scene==='yard-sprint'
 const delay=chase.yard?(lit?1.12:.72):.65
 if(chase.stun>0){
  chase.stun-=dt
  if(chase.stun<=0)chase.stranger.classList.remove('stunned')
  return
 }
 if(chase.elapsed<delay)return
 const dx=pos[0]-chase.x, dy=(pos[1]-chase.y)/1.5
 if(distance<4.4){
  freezeChase()
  const cover=node(map,'div','','capture-cover')
  node(cover,'strong',chase.yard?'등 뒤에서 도윤의 목소리가 들린다.':'발소리가 멈췄다.')
  map.classList.add('caught')
  setMood('aftermath')
  effect('caught')
  const retry=chase.yard?yardPreparation:chaseScene
  objective('붙잡혔습니다. 직전 지점부터 다시 시작합니다. 탈출 시간은 계속 흐릅니다.',[
   chase.yard?'연병장 추격 다시 시도':'추격 다시 시도',retry
  ])
  return
 }
 // Close the opening gap without penalizing a late start for the entire run.
 const speed=chase.yard
  ?37+Math.min(42,Math.max(0,distance-(lit?18:39))*(lit ? .95 : 2))
  :36+Math.min(6,Math.max(1,(distance-12)*.25))
 chase.x+=dx/distance*speed*dt
 chase.y+=dy/distance*speed*dt*1.5
 face(chase.stranger,dx<0?'left':'right')
 at(chase.stranger,chase.x,chase.yard?gatePath(chase.x,chase.y):chase.y)
}
const endings={
 true:['TRUE ENDING','마지막 빛'],
 bad:['BAD ENDING','잘못된 그림자'],
 hidden:['HIDDEN ENDING','대역']
}
function survivors(){
 scene('passage','옆 통로 밖')
 for(const [name,x,y] of [['태성',34,68],['민재',42,76],['주인공',56,72]]){
  const sprite=characterSprite(name,x,y,'left')
  sprite.classList.add('yard-sprite')
  castYardShadow(sprite,x,y)
 }
}
function gateFeed(frozen){
 scene('passage','옆문 감시 카메라')
 const frame=node(map,'div','','camera gate-feed')
 node(frame,'b',frozen?'Ⅱ　05:17:04':'● REC　05:17:03')
 for(const [i,x] of [30,50,70].entries()){
  const figure=characterSprite('주인공',x,75,'down')
  figure.setAttribute('aria-label','주인공과 얼굴이 같은 형체')
  frame.append(figure)
  if(frozen)figure.classList.add('faceless')
  else figure.style.animationDelay=i*.3+'s'
 }
}
function showEnding(id){
 localStorage[endingKey(id)]='1'
 const [tag,title]=endings[id]
 let pages
 if(id==='true'){
  survivors()
  effect('radio')
  pages=[
   heroSpeech('도윤아, 그 문 열지 마.'),
   '송신 버튼에서 손을 뗐다. 어젯밤 라디오에서 들은 말이었다.',
   speech('도윤 · 무전','…너 왜 거기서 말해? 지금 내 옆에서 자고 있잖아.','도윤'),
   heroSpeech('내 말 들리지? 아침에 점호 소리 나도 문 열지 마. 나부터 깨워.'),
   speech('도윤 · 무전','알았어. 근데 너 잠버릇 진짜 고약하다.','도윤'),
   '웃음이 새어 나왔다. 도윤이 늘 하던 말이다. 철문 너머로 해가 뜰 때까지 셋이서 무전기를 돌려 들었다.'
  ]
 }else if(id==='hidden'){
  scene('passage','경계 초소')
  const copy=characterSprite('주인공',74,76,'down')
  copy.setAttribute('aria-label','대역')
  castYardShadow(copy,74,76)
  const log=node(map,'div','','exit-log')
  node(log,'strong','야간 출입 대장')
  for(const name of ['태성','민재',heroName()])node(log,'div',name)
  node(log,'b','전원 복귀')
  effect('knock')
  pages=[
   '세 번 두드렸다. 문 반대편에서 똑같이 세 번이 돌아왔다.',
   speech('당직병 · 무전','창고 쪽에 누구 남아 있나?'),
   speech('대역','저예요. 아까 제가 두드린 거예요. 지금은 나왔습니다.','주인공'),
   '당직병이 내 이름 옆에 복귀 도장을 찍었다. 창고 앞까지 왔던 발소리가 멀어졌다.',
   '한 번 더 두드려 봤다. 이번엔 두 번만. 밖에서 한 번을 마저 채워 줬다.'
  ]
 }else{
  gateFeed(true)
  effect('blackout')
  pages=[
   '화면을 한 칸 넘겼다. 세 사람의 입이 동시에 벌어졌다.',
   speech('옆문 마이크',heroName()+'입니다. 문 좀 열어 주세요.'),
   '같은 시각, 연병장 무전에는 내가 목이 쉬도록 외치는 소리가 남아 있었다.',
   heroSpeech('열지 마세요! 저희 아직 연병장에 있어요!',' · 무전'),
   '당직병은 끝내 문을 열지 않았다. 해가 뜬 뒤 수색대가 주운 무전기에는 민재의 뜯긴 소매가 묶여 있었다.'
  ]
 }
 const cover=node(map,'div','','cover finale finale-'+id)
 node(cover,'small',tag)
 node(cover,'h2',title)
 if(id==='true')node(cover,'p',heroName()+' · '+format(run.ms))
 tell(pages,['처음 화면',menu],['탈출 기록',()=>rank(run.mode)])
}
function render(){
 const s=run.scene,next=label=>[label,()=>go()]
 setMood(endings[s]?'aftermath':['hall','inspect','chase','double','theft','replacement','compare','accuse','hidden-store','bad-monitor'].includes(s)?'uneasy':'quiet')
 if(endings[s]){
  showEnding(s)
 }else if(s==='news'||s==='eclipse'){
  scene('room','00　붉은 예보')
  effect(s==='news'?'radio':'blackout')
  const cover=node(map,'div','','cover')
  node(cover,'small',s==='news'?'전날 밤　·　생활관':'다음 날　·　오전')
  node(cover,'h1',s==='news'?'21:00':'10:30')
  if(s==='news')tell([
   speech('라디오 뉴스','내일 오전 10시 30분, 부분일식이 시작됩니다.'),
   '잡음 사이로 내 목소리가 끼어든다.',
   heroSpeech('도윤아, 그 문 열지 마.',' · 라디오')
  ],next('다음 날'))
  else tell([
   '도윤이 먼저 문을 열었다. 복도에서 점호 소리가 난다.',
   speech('복도 너머','하나, 둘, 셋……'),
   '내 순서에 누군가 대답했다.'
  ],next('눈을 뜬다'))
 }else if(s==='room'||s==='store')explore(s==='room')
 else if(s==='duty'||s==='relay')serviceRoom(s)
 else if(s==='duty-answered'){
  scene('duty','당직실')
  tell([
   speech('무전 너머','정문은 막혔어. 연병장 비상등 켜지면 이쪽에서 옆문 열어 줄게.'),
   speech('무전 너머','잠깐, 너희도 점호 화면 좀 봐. 아홉 명이 다 같은 얼굴이야.')
  ],next('점호 화면을 켠다'))
 }
 else if(s==='rollcall')rollcall()
 else if(s==='rollcall-clear'){
  scene('duty','당직실')
  tell([
   speech('무전 너머',run.reserve?'예비 전지도 살았네. 섬광 두 번은 쓰겠다.':'예비 전지 나갔다. 섬광 한 번밖에 못 써.'),
   speech('무전 너머','비상등 배터리는 창고에 있어. 챙겨서 바로 옆 조명실로 가.'),
   '무전이 끊겼다. 꺼진 화면 속 병사만 아직 움직인다.'
  ],next('생존자들에게 돌아간다'))
 }
 else if(s==='chase')chaseScene()
 else if(s==='voice'){
  if(camera&&chase){
   chase.stranger.remove()
   chase=null
   map.classList.remove('pursuit')
   bounds=[doorX,50,49,56]
  }else{
   scene('hall','02　복도')
   camera=corridor(map,$('#location'),true)
   soldier(hallStop,53,[doorX,50,49,56])
  }
  face(player,'left')
  tell([speech('낯선 목소리','이쪽이야!'),'문틈에서 누군가 손을 내민다. 발밑에 그림자가 있다.'])
  mark(doorX,45,'문으로',()=>go(),doorX,53)
 }
 else if(s==='hall'||s==='inspect'){
  scene('hall','02　복도')
  if(s==='inspect')node(map,'div','','hall-light')
  const stranger=characterSprite('도윤',82,53,'left')
  stranger.classList.add('hall-stranger')
  stranger.setAttribute('aria-label','비상등 아래의 인물')
  soldier(s==='hall'?44:68,54,[9,74,49,56])
  if(s==='hall'){narrate('비상등 아래에 사람이 서 있다. 움직이지 않는다. 가까이 가서 발밑을 비춰 보자.');mark(81,61,'형체 비추기',()=>go(),70,53)}
  if(s==='inspect')narrate('내 그림자는 타일 위에 뻗어 있는데, 저 사람 발밑은 비어 있다. 방금까지 고개를 숙였던 사람이 나를 본다.',next('뒤로 물러난다'))
 }else if(s==='dorm'||s==='briefing'||s==='choose'){
  scene('dorm','03　생활관 B')
  characterSprite('태성',34,69,'right')
  characterSprite('민재',53,72,'left')
  if(s==='choose'){
   characterSprite('도윤',88,64,'left')
   map.querySelectorAll('.sprite').forEach((person,i)=>{
    const shadow=castShadow(person)
    at(shadow,[34,53,88][i],[68,71,63][i])
    if(i===2)shadow.classList.add('restless')
   })
  }
  if(s==='dorm')tell([
   speech('태성','아까 사이렌 끊기고 불 나갔잖아. 그때 복도에 한 명 쓰러져 있었거든.'),
   speech('태성','걘 그대로 누워 있는데 그림자만 벽을 타고 일어났어.'),
   speech('태성','그러더니 날 불러. 걔 얼굴로.')
  ],next('민재에게 묻는다'))
  else if(s==='briefing')tell([
   speech('민재','태성이가 거기서 꼼짝도 못 하더라. 내가 끌고 왔어.'),
   speech('민재','이거 네가 좀 받아 봐. 당직실에서 계속 부르는데, 내가 아는 번호로는 안 돼.')
  ],next('당직실로 이동'))
  else tell([speech('도윤','나랑 가자. 저번처럼 내가 먼저 열게.'),'도윤이 문턱에 멈춰 섰다. 창고에 누구를 데려갈까?'],
   ...['민재','도윤'].map(n=>[n+(n==='민재'?'와':'과')+' 간다',()=>go('partner',n)]))
 }else if(s==='double'){
  scene('store','04　물품창고')
  characterSprite('도윤',61,67,'left')
  characterSprite('주인공',42,77,'right')
  tell([speech('도윤','손전등 좀 내려 봐. 조금만 더. 됐다. 이제 벽에 닿네.'),'등 뒤에서 문이 잠긴다.'],[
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
  tell([
   speech('도윤','도윤이 얼굴만 있으면 될 줄 알았어. 근데 다들 발밑을 보더라.'),
   '손전등이 굴러간다. 내 그림자가 그의 발밑으로 기어간다.'
  ],next('손전등이 꺼진다'))
 }else if(s==='replacement'){
  scene('dorm','03　생활관 B')
  characterSprite('민재',52,72,'right')
  const copy=characterSprite('주인공',77,68,'left')
  copy.setAttribute('aria-label','대역')
  at(castShadow(copy),77,67)
  tell([
   speech('민재','도윤이는?'),
   '내 얼굴을 한 것이 배터리를 내민다.',
   speech('대역','아직 창고에 있어. 우리 먼저 가래.','주인공'),
   '내 목소리다. 민재는 그 발밑의 그림자를 보고 길을 비켜 준다.'
  ],next('문이 닫힌다'))
 }else if(s==='hidden-gate'){
  scene('passage','옆 통로 밖')
  const copy=characterSprite('주인공',53,72,'left')
  copy.setAttribute('aria-label','대역')
  castYardShadow(copy,53,72)
  characterSprite('민재',40,76,'left')
  characterSprite('태성',35,67,'left')
  tell([
   speech('당직병','셋 맞지? 여기 이름 적고 가.'),
   speech('대역',heroName()+'입니다. 펜 좀 빌릴게요.','주인공'),
   '왼손으로 내 이름을 쓴다. 나는 평생 오른손으로 썼는데.'
  ],next('출입 기록을 덮는다'))
 }else if(s==='hidden-store'){
  scene('store','물품창고 안')
  characterSprite('주인공',48,78,'up')
  node(map,'div','','locked-store')
  effect('step')
  tell([
   '문 밑으로 손전등 불빛이 들어온다. 손을 뻗어 봐도 바닥에 그림자가 생기지 않는다.',
   heroSpeech('민재야! 나 여기 있어!'),
   '밖에서 군화가 멈춘다. 문에 귀를 댄 채, 우리끼리 쓰던 신호를 떠올렸다.',
   '불침번이 교대하러 오면 세 번. 안에서 세 번을 돌려주면 문을 연다.'
  ],next('문을 세 번 두드린다'))
 }else if(s==='yard-reveal'){
  yardScene()
  const index=lineup().indexOf('도윤')
  const [x,y]=yardPositions[index]
  const clue=castYardShadow(map.querySelectorAll('.yard-sprite')[index],x,y)
  clue.classList.add('lunge')
  characterSprite('주인공',55,86,x<55?'left':'right').classList.add('yard-sprite')
  map.classList.add('blackout')
  tell([
   heroSpeech('도윤아. 네 그림자만 한 박자 늦어. 복도에서 나 쫓아온 거, 너지?'),
   '도윤은 고개를 끄덕인다. 그가 한 발도 떼기 전에 발밑의 그림자부터 우리 쪽으로 뻗는다.'
  ],next('연병장에서 달아난다'))
 }else if(s==='yard-chase'||s==='yard-sprint'){
  yardPreparation()
 }else if(s==='true-epilogue'){
  survivors()
  tell([
   speech('태성','문 잠갔어. 야, 우리 잠깐만 앉았다 가자. 나 다리가 자꾸 풀려.'),
   '태성이 주저앉았다. 길 위에 늘어진 그림자도 따라 앉았다.',
   speech('민재','아까 복도에 쓰러져 있던 애… 도윤이었지?'),
   speech('태성','응. 내가 걔 손 잡고 있었어. 그런데 저쪽에서 걔가 또 걸어오잖아.'),
   '민재의 무전기에서 어제 들었던 뉴스가 흘러나왔다.'
  ],next('새벽길을 따라간다'))
 }else if(s==='true-signal'){
  scene('room','생활관 A　·　전날 밤')
  const receiver=node(map,'div','','receiver')
  node(receiver,'b','21:00')
  node(receiver,'div','','tuner')
  node(receiver,'small','FM　·　생활관 A')
  effect('radio')
  tell([
   speech('라디오 뉴스','내일 오전 10시 30분, 부분일식이 시작됩니다.'),
   '뉴스 뒤로 철제 침대가 삐걱거렸다. 윗자리에서 도윤이 뒤척일 때마다 나던 소리다.',
   speech('도윤 · 무전','야, 너 라디오 켜 놓고 자냐?','도윤'),
   speech('민재','잠깐. 그거 어제 네가 자러 들어간 뒤잖아.'),
   '나는 무전기를 두 손으로 감쌌다. 도윤이 아직 문을 열기 전이다.'
  ],next('송신 버튼을 누른다'))
 }else if(s==='bad-accusation'){
  yardScene()
  tell([
   speech(run.accused,run.accused==='태성'?'나? 야, 한 번만 더 비춰 봐. 내 건 바로 움직였잖아!':'잠깐만. 다시 비춰 봐. 내 그림자, 안 늦었어.'),
   '우리가 서로에게 손전등을 겨눈 사이, 뒤에 있던 도윤은 비상등으로 이어진 전선을 집어 든다.'
  ],[
   '뒤를 돌아본다',()=>{effect('blackout');return go()}
  ])
 }else if(s==='bad-blackout'){
  yardScene()
  map.classList.add('blackout')
  for(const sprite of map.querySelectorAll('.yard-sprite'))sprite.hidden=true
  tell([
   speech('민재','내 소매 잡아. 어디서 내 목소리 들려도 이거 놓지 마.'),
   '왼쪽 통로에서 똑같은 목소리가 나를 부른다. 문이 닫히는 소리가 난다.'
  ],[
   '무전을 잡는다',()=>{effect('radio');return go()}
  ])
 }else if(s==='bad-radio'){
  scene('duty','당직실 · 마지막 녹음')
  map.classList.add('blackout')
  tell([
   heroSpeech('비상등 선이 끊어졌어요. 문 좀 열어 주세요.'),
   speech('당직병','너희 방금 초소 앞에 왔잖아. 어디서 무전하는 거야?'),
   speech(run.accused,'내 그림자 확인하느라 다들 등 돌렸을 때, 도윤이가 선을 뽑았어.'),
   '같은 목소리가 조금씩 어긋나며 세 번 녹음돼 있었다.'
  ],next('녹음이 끝난다'))
 }else if(s==='bad-monitor'){
  gateFeed(false)
  effect('radio')
  tell([
   '비상등이 꺼지고 4초 뒤. 옆문 앞에 세 사람이 서 있다.',
   speech('당직병','한 명씩 이름 대 봐. 왼쪽부터.'),
   '왼쪽 사람이 고개를 들었다. 가운데도, 오른쪽도. 셋 다 내 얼굴이다.',
   '발밑을 확인하려고 화면을 밝게 했다. 끊어진 비상등 아래로는 아무것도 보이지 않았다.'
  ],next('마지막 프레임을 본다'))
 }else if(s==='yard'){
  yardScene()
  say('민재','야, 손전등 아직 있지? 우리 셋 발밑 좀 비춰 줘. 아까 점호 때처럼.',next('손전등 들기'))
 }else shadows()
}
accountRequest('/api/session').then(session=>{touchOnly=!!session?.touchOnly;account=touchOnly?null:session}).catch(()=>{}).finally(menu)
