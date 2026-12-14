const { writeFileSync, renameSync } = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

async function test(){
 const file = process.env.ECLIPSE_TEST_BOARD
 assert(file, 'Set ECLIPSE_TEST_BOARD to the mask file used by tests/serve.py.')
 const url = process.env.ECLIPSE_TEST_URL || 'http://127.0.0.1:8766'
 const browser = await chromium.launch({channel:'chrome'})
 try{
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  let state
  page.on('response',async response=>{
   if(new URL(response.url()).pathname.startsWith('/api/')&&response.ok()){
    const data=await response.json()
    if(data?.scene)state=data
   }
  })
  page.on('pageerror',error=>{throw error})
  const button = name=>page.getByRole('button',{name,exact:true})
  async function click(...names){
   for(const name of names){
    // A board submission may reveal a new dialogue after the stability check.
    const advance=button('다음')
    await advance.or(button(name)).first().waitFor()
    while(await advance.isVisible())await advance.click()
    const revision=state?.rev
    await button(name).click()
    if(['회선 차단','빛 방향 확인'].includes(name)){
     const deadline=Date.now()+6000
     while(state.rev===revision&&Date.now()<deadline)await page.waitForTimeout(30)
     assert.notEqual(state.rev,revision,name)
    }
    await page.waitForFunction(()=>!document.querySelector('#map[data-moving]'))
    await page.waitForTimeout(160)
   }
  }
  function cover(...covered){
   const mask = Array.from({length:9},(_,i)=>covered.includes(i+1)?'1':'0').join('')
   writeFileSync(file+'.next',mask)
   renameSync(file+'.next',file)
  }
  await page.goto(url)
  await click('새 게임')
  await page.getByLabel('입력 방식').selectOption('sensor')
  await click('게임 시작')
  await page.getByRole('alert').filter({hasText:'보정'}).waitFor()
  await click('닫기','설정')
  cover()
  await click('1. 밝은 상태 측정')
  await button('2. 어두운 상태 측정').isEnabled()
  cover(1,2,3,4,5,6,7,8,9)
  await click('2. 어두운 상태 측정')
  await page.getByText(/보정값을 저장했습니다/).waitFor()
  for(const end of ['TRUE','BAD','HIDDEN']){
   cover()
   await page.goto(url)
   const name={TRUE:'김준호',BAD:'배드 테스트',HIDDEN:'히든 테스트'}[end]
   await click('새 게임')
   await page.getByLabel('입력 방식').selectOption('sensor')
   await page.getByLabel('주인공 이름',{exact:true}).fill(name)
   await click('게임 시작')
   if(end==='TRUE'){
    assert.equal(await page.locator('#who').textContent(),'라디오 뉴스')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#line').textContent(),'잡음 사이로 내 목소리가 끼어든다.')
    assert(await page.locator('#who').isHidden())
    assert(await page.locator('#portrait').isHidden())
    assert(await button('다음 날').isHidden())
    await page.locator('#line').click()
    assert(await page.locator('#portrait').isVisible())
    assert.equal(await page.locator('#who').textContent(),name+' · 라디오')
    assert.equal(await page.locator('#line').textContent(),'도윤아, 그 문 열지 마.')
    await page.locator('article').waitFor({state:'hidden'})
    assert(await button('다음 날').isVisible())
    await click('다시 읽기')
    assert.equal(await page.locator('#who').textContent(),'라디오 뉴스')
   }
   await click('다음 날','눈을 뜬다')
   const hero = page.getByRole('img',{name,exact:true})
   const x = (await hero.boundingBox()).x
   await page.keyboard.down('d')
   await page.locator('.hero.walking').waitFor()
   await page.waitForTimeout(150)
   await page.keyboard.up('d')
   assert((await hero.boundingBox()).x>x,'held key did not move hero')
   if(end==='TRUE'){
    await page.locator('.hero.walking').waitFor({state:'hidden'})
    for(const [code,key,axis,sign] of [
     ['KeyW','ㅈ','top',-1],['KeyS','ㄴ','top',1],['KeyA','ㅁ','left',-1],['KeyD','Process','left',1]
    ]){
     const start=await hero.evaluate((el,axis)=>parseFloat(el.style[axis]),axis)
     await page.locator('body').dispatchEvent('keydown',{code,key,isComposing:true})
     await page.waitForFunction(({axis,start,sign})=>{
      const hero=document.querySelector('.hero')
      return (parseFloat(hero.style[axis])-start)*sign>1
     },{axis,start,sign})
     await page.locator('body').dispatchEvent('keyup',{code,key:'Unidentified'})
     await page.locator('.hero.walking').waitFor({state:'hidden'})
     const stop=await hero.getAttribute('style')
     await page.waitForTimeout(80)
     assert.equal(await hero.getAttribute('style'),stop,code+' IME key release')
    }
   }
   await click('벽시계')
   await page.keyboard.press('Space')
   assert(await page.locator('article').isHidden())
   await click('다시 읽기')
   assert(await page.locator('#line .dial').isVisible())
   await page.reload()
   await click('이어하기','책상','출입문','잠금 해제')
   await page.getByText(/잠금이 풀리지/).waitFor()
   assert.equal(await page.locator('dialog .sensor-grid button').count(),0)
   cover(1,5,8)
   await click('잠금 해제','형체 비추기')
   assert.equal(await page.locator('.cast-shadow').count(),1)
   await click('뒤로 물러난다','달린다')
   if(end==='TRUE'){
    await page.getByText(/붙잡혔습니다/).waitFor()
    await click('추격 다시 시도','달린다')
   }
   const hall=name=>page.locator('#map[data-hall="'+name+'"]')
   assert(await hall('세면장 앞').isVisible())
   if(end==='BAD')await button('생활관 B로 달리기').click()
   else await page.keyboard.down('a')
   for(const name of ['연결 통로','사물함 앞','생활관 B 앞']){
    await hall(name).waitFor()
    assert(await page.locator('.hunter').isVisible())
   }
   await button('문으로').waitFor()
   if(end!=='BAD')await page.keyboard.up('a')
   assert(await hall('생활관 B 앞').isVisible())
   assert(await page.locator('.hunter').isHidden())
   const finishX=(await hero.boundingBox()).x
   if(end==='TRUE'){
    await page.reload()
    await click('이어하기')
    await button('문으로').waitFor()
    assert.equal((await hero.boundingBox()).x,finishX)
   }
   await click('문으로','민재에게 묻는다','당직실로 이동','근무표','녹음 재생','무전기 호출')
   cover(state.call[0]==='1'?2:1)
   await click('신호 보내기')
   await page.getByText(/호출 순서가 틀렸어요/).waitFor()
   for(const digit of [...state.call].map(Number)){
    cover(digit)
    await click('신호 보내기')
    if(digit===Number(state.call[2]))break
    await button('센서 드러내기 확인').waitFor()
    cover()
    await click('센서 드러내기 확인')
    await button('신호 보내기').waitFor()
   }
   await click('점호 화면을 켠다')
   assert.equal(await page.locator('.camera').count(),9)
   await page.locator('#advance').click()
   assert(await page.locator('article').isHidden())
   assert(await page.locator('nav .sensor-grid').isVisible())
   if(end==='BAD'){
    cover(state.late===1?2:1)
    await click('회선 차단')
    await page.locator('.breach').waitFor()
   }
   cover(state.late)
   await click('회선 차단')
   assert.equal(state.reserve,end!=='BAD')
   await click('생존자들에게 돌아간다')
   assert.equal(await page.locator('#who').textContent(),'도윤')
   assert(await button('민재와 간다').isHidden())
   await page.keyboard.press('Space')
   assert(await page.locator('#portrait').isHidden())
   assert(await page.locator('#who').isHidden())
   await page.locator('#advance').click()
   assert(await page.locator('article').isHidden())
   await click(
    end==='HIDDEN'?'도윤과 간다':'민재와 간다','선반 비추기','공구 비추기','배터리 상자')
   cover(1,5,9)
   await click('잠금 해제')
   if(end==='HIDDEN'){
    await click('그림자를 확인한다','손전등이 꺼진다')
    assert.equal(await page.locator('#who').textContent(),'민재')
    await page.keyboard.press('Enter')
    assert(await page.locator('#who').isHidden())
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#who').textContent(),'대역')
    assert(await page.locator('#portrait').isVisible())
    await click('문이 닫힌다','출입 기록을 덮는다')
    await page.locator('#map[data-scene=store] .sprite').waitFor()
    await click('문을 세 번 두드린다')
   }else{
    await click('정비 필름','덮개 메모','조명 잠금')
    const mirrored=state.film.match(/.../g).map(row=>[...row].reverse().join('')).join('')
    cover(...[...mirrored].flatMap((bit,i)=>bit==='1'?[i+1]:[]))
    await click('잠금 해제','손전등 들기')
    cover(3)
    await click('빛 방향 확인')
    await button('가린 칸으로 지목').waitFor({state:'hidden'})
    cover(1)
    await click('빛 방향 확인')
    await button('가린 칸으로 지목').waitFor()
    await page.waitForTimeout(460)
    assert.equal(await page.locator('nav .sensor-status').textContent(),'')
    cover(4+state.lineup.indexOf(end==='TRUE'?'도윤':'태성'))
    await click('가린 칸으로 지목')
    if(end==='TRUE'){
     await click('연병장에서 달아난다','추격 시작')
     await button('연병장 추격 다시 시도').waitFor()
     await click('연병장 추격 다시 시도','추격 시작')
     const section=name=>page.locator('#map[data-yard="'+name+'"]').waitFor()
     await section('생활관 뒤')
     await button('비상등 아래로').click()
     await section('관람대')
     assert.equal(await page.locator('.parade .runner.walking').count(),3)
     await page.locator('.snared').waitFor()
     await page.keyboard.press('Space')
     await button('열린 옆 통로').waitFor()
     await section('비상등')
     await page.locator('.beacon.lit').waitFor()
     assert.equal(state.power,1)
     await page.reload()
     await click('이어하기','통로로 달린다')
     await section('비상등')
     await button('열린 옆 통로').click()
     await section('철책길')
     await section('옆문')
     await section('철문 밖')
     await page.locator('.opening.shut').waitFor({state:'attached'})
     await page.getByRole('img',{name,exact:true}).waitFor()
     await click('새벽길을 따라간다')
     await page.locator('.receiver').waitFor()
     await page.reload()
     await click('이어하기','송신 버튼을 누른다')
     assert.match(await page.locator('#map .cover p').textContent(),/^김준호 · /)
    }else{
     await click('뒤를 돌아본다','무전을 잡는다','녹음이 끝난다')
     await page.locator('.gate-feed').waitFor()
     assert.equal(await page.locator('.gate-feed .sprite').count(),3)
     await click('마지막 프레임을 본다')
    }
   }
   await page.getByText(end+' ENDING').waitFor()
   console.log(end)
  }
  await click('탈출 기록')
  assert.equal(await page.locator('li').count(),1,'expected one score on clean database')
  assert.match(await page.locator('li').textContent(),/^김준호　/)
 }finally{
  await browser.close()
 }
}
test().catch(error=>{console.error(error);process.exitCode=1})
