const {chromium}=require('playwright')
async function test(){
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage()
 p.setDefaultTimeout(5000)
 p.on('pageerror',console.error)
 const button=name=>p.getByRole('button',{name,exact:true})
 async function click(...names){
  for(const name of names){
   await button(name).click()
   await p.waitForTimeout(240)
  }
 }
 for(const end of ['TRUE','BAD','HIDDEN']){
  await p.goto('http://127.0.0.1:8766')
  await click('새 게임','화면 입력','다음 날','눈을 뜬다','벽시계')
  await p.reload()
  await click('이어하기','책상','출입문','잠금 해제')
  await p.getByText(/잠금이 풀리지/).waitFor()
  await click('1','5','8','잠금 해제','형체 비추기','뒤로 물러난다','문으로','문 쪽을 본다',
   end==='HIDDEN'?'도윤과 간다':'민재와 간다','선반 비추기','공구 비추기','배터리 상자','1','5','9','잠금 해제')
  if(end==='HIDDEN')await click('발밑을 본다')
  else await click('배터리 연결','빛 방향 바꾸기','지목하기',end==='BAD'?'태성':'도윤')
  await p.getByText(end+' ENDING').waitFor()
  console.log(end)
 }
 await click('탈출 기록')
 if(await p.locator('li').count()!==1)throw Error('expected one score on clean database')
 }finally{await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
