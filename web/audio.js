let context, music, chaseMix, noiseBuffer
let mood='quiet'
let rhythmTimer, beatAt=0, subdivision=0, proximity=0
const musicLevels={quiet:.12, uneasy:.23, danger:.26, aftermath:.19}
const kickPattern=[0,3,6,8,10,14]
const metalPattern=[2,5,9,12,15]

function oscillator(type, frequency, output, level){
 const source=context.createOscillator()
 const gain=context.createGain()
 source.type=type
 source.frequency.value=frequency
 gain.gain.value=level
 source.connect(gain).connect(output)
 return source
}

export function unlockAudio(){
 if(!window.AudioContext)return
 if(!context){
  context=new AudioContext()
  music=context.createGain()
  music.gain.value=0
  music.connect(context.destination)
  chaseMix=context.createGain()
  chaseMix.gain.value=0
  chaseMix.connect(context.destination)
  noiseBuffer=context.createBuffer(1,context.sampleRate*4,context.sampleRate)
  const samples=noiseBuffer.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=(Math.random()*2-1)
  for(const [type,frequency,level] of [['sine',49,.21],['triangle',52.3,.075],['sine',73.5,.052],['sine',146.7,.02]]){
   const voice=oscillator(type,frequency,music,level)
   voice.start()
  }
  const air=context.createBufferSource()
  const filter=context.createBiquadFilter()
  filter.type='lowpass'
  filter.frequency.value=320
  const breath=context.createGain()
  breath.gain.value=.15
  const swell=context.createOscillator()
  const depth=context.createGain()
  swell.frequency.value=.21
  depth.gain.value=.095
  swell.connect(depth).connect(breath.gain)
  air.buffer=noiseBuffer
  air.loop=true
  air.connect(filter).connect(breath).connect(music)
  air.start()
  swell.start()
  setMood(mood)
 }
 if(context.state==='suspended')context.resume().catch(()=>{})
}

export function setMood(next){
 mood=next
 if(!music)return
 const enabled=localStorage.musicMuted!=='1'
 const level=enabled?musicLevels[mood]:0
 music.gain.cancelScheduledValues(context.currentTime)
 music.gain.setTargetAtTime(level,context.currentTime,enabled?.22:.045)
 if(enabled&&mood==='danger'){
  if(rhythmTimer===undefined){
   proximity=0
   subdivision=0
   beatAt=context.currentTime+.035
   chaseMix.gain.cancelScheduledValues(context.currentTime)
   chaseMix.gain.setTargetAtTime(.64,context.currentTime,.035)
   rhythmTimer=setInterval(queueRhythm,25)
   queueRhythm()
  }
 }else{
  clearInterval(rhythmTimer)
  rhythmTimer=undefined
  chaseMix.gain.cancelScheduledValues(context.currentTime)
  chaseMix.gain.setTargetAtTime(0,context.currentTime,.045)
 }
}

export function setChaseProximity(value){
 proximity=Math.max(0,Math.min(1,value))
}

function queueRhythm(){
 if(context.state!=='running')return
 const now=context.currentTime
 if(beatAt<now)beatAt=now+.025
 while(beatAt<now+.10){
  const step=subdivision%16
  if(kickPattern.includes(step)){
   pulse(beatAt,142,46,.16,.33,'sine',chaseMix)
   scrape(beatAt,.045,690,.09,chaseMix)
  }
  if(step===4||step===12){
   pulse(beatAt,175,93,.11,.15,'triangle',chaseMix)
   scrape(beatAt,.14,1480,.22,chaseMix)
  }
  if(metalPattern.includes(step)||(proximity>.55&&step%2===1)){
   pulse(beatAt,530,289,.09,.10,'triangle',chaseMix)
   scrape(beatAt,.075,2850,.13,chaseMix)
  }
  if(step%2===0){
   const phrase=[49,49,52,49,55,49,52,46]
   const bass=phrase[step/2]
   pulse(beatAt,bass*1.08,bass,.12,.16,'triangle',chaseMix)
  }
  beatAt+=60/(146+proximity*29)/4
  subdivision++
 }
}

function pulse(start,frequency,end,duration,level,type='sine',output=context.destination){
 const source=context.createOscillator()
 const gain=context.createGain()
 source.type=type
 source.frequency.setValueAtTime(frequency,start)
 source.frequency.exponentialRampToValueAtTime(end,start+duration)
 gain.gain.setValueAtTime(.0001,start)
 gain.gain.exponentialRampToValueAtTime(level,start+.014)
 gain.gain.exponentialRampToValueAtTime(.0001,start+duration)
 source.connect(gain).connect(output)
 source.start(start)
 source.stop(start+duration+.02)
}

function scrape(start,duration,frequency,level,output=context.destination){
 const source=context.createBufferSource()
 const filter=context.createBiquadFilter()
 const gain=context.createGain()
 source.buffer=noiseBuffer
 filter.type='bandpass'
 filter.frequency.value=frequency
 filter.Q.value=.72
 gain.gain.setValueAtTime(.0001,start)
 gain.gain.exponentialRampToValueAtTime(level,start+.02)
 gain.gain.exponentialRampToValueAtTime(.0001,start+duration)
 source.connect(filter).connect(gain).connect(output)
 source.start(start)
 source.stop(start+duration+.02)
}

export function effect(kind){
 if(!context||context.state!=='running'||localStorage.mute==='1')return
 const t=context.currentTime
 switch(kind){
  case 'knock':
   for(const delay of [0,.23,.81]){
    pulse(t+delay,196,64,.21,.17,'triangle')
    scrape(t+delay,.095,420,.16)
   }
   break
  case 'switch':
   scrape(t,.095,1800,.12)
   pulse(t,367,100,.12,.115,'triangle')
   pulse(t+.74,151,72,.2,.105)
   break
  case 'step': scrape(t,.11,290,.045);break
  case 'near': pulse(t,74,48,.19,.19);pulse(t+.18,66,41,.18,.145);break
  case 'radio': scrape(t,.48,1650,.13);pulse(t,470,445,.16,.063,'triangle');break
  case 'latch': scrape(t,.24,900,.09);pulse(t+.04,210,90,.26,.13,'triangle');break
  case 'wrong': pulse(t,110,67,.21,.065,'triangle');break
  case 'wake': scrape(t,.8,640,.18);pulse(t,170,55,.76,.22,'triangle');break
  case 'caught': scrape(t,1,1050,.34);pulse(t,153,38,.8,.29,'triangle');break
  case 'blackout': scrape(t,.43,370,.22);pulse(t,73,29,1.38,.24);break
 }
}

document.addEventListener('pointerdown',unlockAudio)
document.addEventListener('keydown',unlockAudio)
