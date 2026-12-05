const $=s=>document.querySelector(s), map=$('#map'), modal=$('dialog')
let run, busy=false, audio, player, targets, pos, bounds, angle=-48
const modes={screen:'화면 입력',sensor:'센서판'}
const hints={
 clock:'시계가 10시 30분에 멈췄다. 짧은 바늘은 왼쪽 위, 긴 바늘은 아래를 향한다.',
 desk:'손전등 아래 쪽지. “빛이 사라지면 길도 사라진다. 바늘 끝 두 곳과 두 바늘이 만나는 축을 가려라.”',
 left:'왼쪽에서 비추니 선반 위 공구의 그림자가 왼쪽 위에서 중앙까지 드리운다.',
 right:'오른쪽에서 비추니 상자의 그림자가 중앙에서 오른쪽 아래까지 이어진다. 뚜껑에는 ‘두 그림자를 겹쳐라’.'
}
function node(parent, tag, text='', cls=''){
 const n=document.createElement(tag)
 n.textContent=text;n.className=cls;parent.append(n);return n
}
function tone(freq=90){
 if(localStorage.mute==='1'||!window.AudioContext)return
 audio??=new AudioContext()
 const o=audio.createOscillator(),g=audio.createGain()
 o.frequency.value=freq;g.gain.value=.08
 g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.55)
 o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.6)
}
function button(parent,label,fn){
 const b=node(parent,'button',label)
 b.onclick=async()=>{
  if(busy)return
  busy=true
  try{tone();await fn()}catch(e){alert(e.message)}finally{busy=false}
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
 modal.replaceChildren();node(modal,'h2',title)
 if(!modal.open)modal.showModal()
}
function closeButton(){button(modal,'닫기',()=>modal.close())}
function say(name,text,...actions){
 $('#who').textContent=name;$('#line').textContent=text
 $('nav').replaceChildren()
 for(const [label,fn] of actions)button($('nav'),label,fn)
}
function scene(file,name){
 map.replaceChildren();player=null;targets=[]
 map.style.backgroundImage='url(assets/'+file+'.png)'
 $('#location').textContent=name
}
function format(ms){
 return Math.floor(ms/60000)+'분 '+((ms%60000)/1000).toFixed(2)+'초'
}
setInterval(()=>$('time').textContent=run?format(run.ms??Date.now()-run.start*1000):'',100)
async function rank(mode='screen'){
 const rows=await api('rank',mode)
 panel('탈출 기록 · '+modes[mode])
 for(const [key,label] of Object.entries(modes))button(modal,label,()=>rank(key))
 const list=node(modal,'ol')
 for(const [name,ms] of rows)node(list,'li',name+'　'+format(ms))
 if(!rows.length)node(modal,'p','아직 탈출한 사람이 없습니다.')
 closeButton()
}
function menu(){
 run=null;scene('yard','마지막 빛')
 const cover=node(map,'div','','cover')
 node(cover,'div','','moon');node(cover,'h1','ECLIPSE');node(cover,'small','마지막 빛')
 button(cover,'새 게임',()=>{
  panel('새 게임')
  node(modal,'p','이어하기가 새 게임으로 바뀝니다. 메뉴나 보정 화면에서도 시간은 흐릅니다.')
  const name=node(modal,'input');name.placeholder='기록에 표시할 별명';name.maxLength=12
  node(modal,'br')
  for(const [key,label] of Object.entries(modes))button(modal,label,()=>go('new',key,name.value))
  closeButton()
 })
 button(cover,'이어하기',()=>go('load')).disabled=!localStorage.run
 button(cover,'탈출 기록',()=>rank())
 button(cover,'옵션',()=>{
  panel('옵션')
  const label=node(modal,'label','효과음 ')
  const check=node(label,'input');check.type='checkbox';check.checked=localStorage.mute!=='1'
  check.onchange=()=>localStorage.mute=check.checked?'0':'1'
  closeButton()
 })
 say('전 부대원에게 알린다','소등 후에는 혼자 이동하지 말 것. 익숙한 목소리가 들려도 먼저 발밑을 확인할 것.')
}
$('#home').onclick=()=>{if(!busy)menu()}
function at(n,x,y){n.style.left=x+'%';n.style.top=y+'%'}
function walk(x,y){
 pos=[Math.max(bounds[0],Math.min(x,bounds[1])),Math.max(bounds[2],Math.min(y,bounds[3]))]
 at(player,...pos)
}
function soldier(x,y,limits){
 bounds=limits
 player=node(map,'canvas','','hero');player.width=15;player.height=22
 const ctx=player.getContext('2d')
 const palette=['transparent','#18161a','#393034','#594649','#bb8664','#454536','#777057','#2b3028','#efba7a']
 const sprite=['000011111','0001223221','00123222221','00122222221','00111211111','0001444441','000014441','0001577751','00156565651','015755575551','01576565775111','01715777514418','01415565511111','0011777771','0001561551','0001751651','0001551751','0001771771','0001221221','00011111111']
 sprite.forEach((row,j)=>[...row].forEach((c,i)=>{ctx.fillStyle=palette[c];ctx.fillRect(i,j,1,1)}))
 walk(x,y)
}
function mark(x,y,label,fn,tx=x){
 const ty=bounds[2]
 const b=button(map,label,async()=>{walk(tx,ty);await new Promise(r=>setTimeout(r,160));await fn()})
 b.className='mark';at(b,x,y);targets.push({b,tx,ty})
}
document.onkeydown=e=>{
 if(modal.open||busy||!player)return
 const dir={ArrowLeft:[-3,0],ArrowRight:[3,0],ArrowUp:[0,-4],ArrowDown:[0,4]}[e.key]
 if(dir){e.preventDefault();document.activeElement.blur();walk(pos[0]+dir[0],pos[1]+dir[1])}
 if(e.key==='Enter'&&document.activeElement===document.body){
  const dist=t=>Math.hypot(pos[0]-t.tx,pos[1]-t.ty)
  const near=[...targets].sort((a,b)=>dist(a)-dist(b))[0]
  if(near&&dist(near)<12)near.b.click()
 }
}
function puzzle(){
 panel('그림자 잠금 · '+modes[run.mode])
 for(const key of run.clues)node(modal,'p',hints[key])
 const sensor=run.mode==='sensor'
 const status=node(modal,'strong',sensor?'1번은 왼쪽 뒤, 9번은 오른쪽 앞입니다.':'가릴 칸을 누르세요.')
 const feedback=node(modal,'p');feedback.setAttribute('role','alert'); const grid=node(modal,'div','','grid')
 const bits=Array(9).fill('0')
 function paint(mask){
  Array.from(grid.children).forEach((b,i)=>b.setAttribute('aria-pressed',mask[i]==='1'))
 }
 for(let i=0;i<9;i++){
  const b=button(grid,i+1,()=>{bits[i]=bits[i]==='0'?'1':'0';paint(bits)})
  b.disabled=sensor
 }
 paint(bits)
 if(sensor){
  for(const [key,label] of [['bright','① 모두 열고 측정'],['dark','② 모두 가리고 측정']]){
   button(modal,label,async()=>{run=await api(key);puzzle()}).disabled=key==='dark'&&!run.bright
  }
  if(run.threshold){
   async function poll(){
    if(!modal.open||!grid.isConnected)return
    try{paint(await api('sample'));status.textContent='가린 칸을 확인하고 0.5초간 유지하세요.'}
    catch(e){status.textContent=e.message}
    setTimeout(poll,350)
   }
   poll()
  }else status.textContent+=run.bright?' 이제 모두 가려 주세요.':' 먼저 두 번 측정하세요.'
 }
 button(modal,'잠금 해제',async()=>{
  try{await go('unlock',bits.join(''));tone(330)}catch(e){feedback.textContent=e.message;tone(55)}
 }).disabled=sensor&&!run.threshold
 closeButton()
}
function explore(room){
 scene(room?'room':'store',room?'01　생활관 A':'04　물품창고')
 soldier(...(room?[41,79,[36,90,62,90]]:[32,78,[21,76,56,91]]))
 const clues=room?[[59,14,'벽시계','clock',52],[65,34,'책상','desk',66]]:
 [[20,29,'선반 비추기','left',22],[53,27,'공구 비추기','right',53]]
 function describe(key){
  say('조사 '+run.clues.length+'/2　·　'+(room?'생활관':run.partner+' 동행'),
   hints[key]||(room?'드르륵…… 문 아래로 검은 것이 지나간다. 다들 어디 간 거야?':'비상등 배터리는 잠긴 상자 안에 있다. 두 방향에서 빛을 비춰 보자.'),
   ['이동 안내',()=>{panel('탐색');node(modal,'p','방향키로 이동하고 대상 앞에서 Enter를 누르세요. 표시를 클릭하면 바로 이동합니다.');closeButton()}])
 }
 for(const [x,y,label,key,tx] of clues){
  const found=run.clues.includes(key)
  mark(x,y,(found?'✓ ':'')+label,async()=>{
   if(!found)run=await api('find',key)
   explore(room);walk(tx,bounds[2]);describe(key)
   if(!room){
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
function shadows(canPick){
 scene('yard','05　연병장')
 const nodes=[[38,76],[58,72],[77,70]].map(([x,y],i)=>{
  const shadow=node(map,'div','','shadow')
  at(shadow,x-2,y);shadow.style.transform='rotate('+angle+'deg)'
  shadow.style.transitionDelay=i===2?'.38s':'0s'
  return shadow
 })
 const beam=node(map,'div','','beam')
 function aim(){
  beam.style.background='radial-gradient(ellipse at '+(angle<0?25:85)+'% 44%,#ffe3ad40,transparent 64%)'
 }
 aim()
 function controls(){
  const actions=[['빛 방향 바꾸기',async()=>{
   angle*=-1;aim()
   nodes.forEach(n=>n.style.transform='rotate('+angle+'deg)')
   await new Promise(r=>setTimeout(r,680))
   if(!canPick){run=await api('next');canPick=true}
   controls()
  }]]
  if(canPick)actions.push(['지목하기',()=>{
   panel('누가 한 박자 늦었나요?')
   for(const name of ['태성','민재','도윤'])button(modal,name,()=>go('pick',name))
   closeButton()
  }])
  say('태성','왼쪽부터 나, 민재, 도윤이야. 빼앗은 그림자는 움직임까지 따라 하지 못해.',...actions)
 }
 controls()
}
const endings={
 true:['TRUE ENDING','마지막 빛','“네 그림자만 움직임이 달라.” 비상등이 켜지자 도윤의 그림자가 붉은 안개로 흩어진다. 세 사람은 연병장을 빠져나간다. 빛이 돌아왔다.'],
 bad:['BAD ENDING','잘못된 그림자','“나는 사람이야!” 뒤에서 도윤이 웃는다. 조명이 하나씩 꺼지고 그림자가 뒤엉킨다. ……전 부대원에게 알린다. 현재 생존 인원을 확인할 수 없다.'],
 hidden:['HIDDEN ENDING','대역','내 그림자가 발끝에서 떨어져 나간다. 잠시 뒤, 내 얼굴을 한 무언가가 배터리를 들고 민재에게 돌아간다. 이번에는 그림자까지 정확히 따라 걷는다.']
}
function render(){
 const s=run.scene,next=label=>[label,()=>go()]
 if(endings[s]){
  const [tag,title,text]=endings[s]
  scene(s==='hidden'?'store':'yard','종료')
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
 else if(['hall','inspect','voice'].includes(s)){
  scene('hall','02　복도')
  if(s!=='voice'){
   if(s==='inspect')node(map,'div','','beam')
   const figure=node(map,'img');figure.src='assets/hall-figure.svg'
   figure.style.cssText='position:absolute;left:79%;top:32%;height:19%'
  }
  soldier(s==='hall'?44:69,55,[10,70,54,56])
  if(s==='hall'){say('주인공','철컥. 비상등 아래 누가 서 있다.');mark(81,62,'형체 비추기',()=>go(),70)}
  if(s==='inspect')say('주인공','벽까지 빛이 닿는데…… 저 사람 뒤에는 그림자가 없어.',next('뒤로 물러난다'))
  if(s==='voice'){say('낯선 목소리','“이쪽이야!” 형체가 사라진 반대편에서 문이 열린다.');mark(13,61,'문으로',()=>go())}
 }else if(s==='dorm'||s==='choose'){
  scene('dorm','03　생활관 B')
  if(s==='dorm')say('태성 · 부상병','민재가 날 여기로 옮겨 줬어. 놈은 사람의 얼굴을 써. 그림자까지 훔쳐 가는 걸 봤어. 연병장 비상등을 켜려면 창고에서 배터리를 가져와야 해.',next('문 쪽을 본다'))
  else say('도윤','“다들 여기 있었네.” 발소리가 멎은 뒤 문턱의 그림자가 잠깐 흔들렸다. 누구와 창고에 갈까?',
   ...['민재','도윤'].map(n=>[n+(n==='민재'?'와':'과')+' 간다',()=>go('partner',n)]))
 }else if(s==='double'){
  scene('store','04　물품창고')
  say('도윤','“그런데 너는 아직 네 그림자를 확인하지 않았네.” 손전등이 바닥에 떨어진다.',next('발밑을 본다'))
 }else if(s==='yard'){
  scene('yard','05　연병장')
  say('민재','배터리를 가져왔어. ……잠깐, 여기 있는 사람들 중 하나가 이상해.',next('배터리 연결'))
 }else shadows(s==='accuse')
}
menu()
