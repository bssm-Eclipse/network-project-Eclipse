const {chromium}=require('playwright')
async function test(){
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage()
 p.setDefaultTimeout(6500)
 p.on('pageerror',error=>{throw error})
 const button=name=>p.getByRole('button',{name,exact:true})
 async function click(...names){
  for(const name of names){
   await button(name).click()
   await p.waitForFunction(()=>!document.querySelector('#map[data-moving]'))
   await p.waitForTimeout(240)
  }
 }
 for(const end of ['TRUE','BAD','HIDDEN']){
  await p.goto(process.env.ECLIPSE_TEST_URL || 'http://127.0.0.1:8766')
  await click('새 게임','게임 시작','다음 날','눈을 뜬다')
  const hero=p.getByRole('img',{name:'주인공',exact:true})
  const x=(await hero.boundingBox()).x
  await p.keyboard.down('d')
  await p.locator('.hero.walking').waitFor()
  await p.waitForTimeout(150)
  await p.keyboard.up('d')
  if((await hero.boundingBox()).x<=x)throw Error('held key did not move hero')
  await click('벽시계')
  await p.reload()
  await click('이어하기','책상','출입문','잠금 해제')
  await p.getByText(/잠금이 풀리지/).waitFor()
  await click('1','5','8','잠금 해제','형체 비추기','뒤로 물러난다','문으로','민재에게 묻는다','당직실로 이동',
   '근무표','녹음 재생','무전기 호출','송신')
  await p.getByText(/호출 순서가 틀렸어요/).waitFor()
  await p.getByLabel('호출 번호 세 자리').fill('271')
  await click('송신','생존자들에게 돌아간다',
   end==='HIDDEN'?'도윤과 간다':'민재와 간다','선반 비추기','공구 비추기','배터리 상자','1','5','9','잠금 해제')
  if(end==='HIDDEN')await click('발밑을 본다')
  else await click('정비 필름','덮개 메모','조명 잠금','2','3','5','9','잠금 해제',
   '손전등 들기','빛 방향 바꾸기','지목하기',end==='BAD'?'태성':'도윤')
  await p.getByText(end+' ENDING').waitFor()
  console.log(end)
 }
 await click('탈출 기록')
 if(await p.locator('li').count()!==1)throw Error('expected one score on clean database')
 }finally{await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
