// Strings are unvoiced lines. Only explicit speech gets a name or a portrait.
export function speech(name,text,face=name){
 return {name,text,face}
}

export function dialogue(characters){
 const box=document.querySelector('article')
 const who=document.querySelector('#who')
 const line=document.querySelector('#line')
 const portrait=document.querySelector('#portrait')
 const advance=document.querySelector('#advance')
 const replay=document.querySelector('#replay')
 const actions=document.querySelector('nav')
 let pages=[],index=0,timer,review=false,illustration

 function close(){
  clearTimeout(timer)
  box.hidden=true
  actions.hidden=false
  replay.hidden=!pages.length
 }

 function reset(){
  pages=[]
  illustration=null
  close()
  actions.replaceChildren()
  document.querySelector('#objective').textContent=''
 }

 function show(){
  clearTimeout(timer)
  const page=pages[index]
  const spoken=typeof page!=='string'
  const face=spoken?characters.indexOf(page.face):-1
  portrait.hidden=face<0
  portrait.style.backgroundPositionX=face<0?'':face*100/3+'%'
  who.hidden=!spoken
  who.textContent=spoken?page.name:''
  line.replaceChildren(spoken?page.text:page)
  if(illustration)line.append(illustration)
  box.classList.toggle('narration',!spoken)
  box.hidden=false
  replay.hidden=true
  const last=index===pages.length-1
  actions.hidden=!last
  advance.textContent=last?'닫기':'다음'
  if(last&&!review&&!document.hidden){
   const duration=Math.max(3500,1500+line.textContent.length*105)
   timer=setTimeout(close,duration)
  }
 }

 function start(sequence){
  reset()
  pages=sequence
  index=0
  review=false
  show()
 }

 function next(){
  if(box.hidden)return
  if(index+1===pages.length)close()
  else{index++;show()}
 }

 box.onclick=next
 replay.onclick=()=>{
  illustration=line.querySelector('.evidence')
  review=true
  index=0
  show()
  advance.focus({preventScroll:true})
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)clearTimeout(timer)
  else if(!box.hidden&&!review&&index===pages.length-1){
   illustration=line.querySelector('.evidence')
   show()
  }
 })
 return {start,reset,next,get open(){return !box.hidden}}
}
