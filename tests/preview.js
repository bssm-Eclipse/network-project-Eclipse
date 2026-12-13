/* Only tests/preview.py injects these controls. The normal page has no mock input. */
let bits = Array(9).fill('0')
let pending = Promise.resolve()
function toggle(index){
 if(index===-1)bits.fill('0')
 else bits[index]=bits[index]==='1'?'0':'1'
 const body=JSON.stringify(bits.join(''))
 pending=pending.then(()=>fetch('/preview-board',{method:'POST',body,headers:{'Content-Type':'application/json'}}))
}
const note=document.createElement('style')
note.textContent=`
 .sensor-grid .sensor-cell {cursor:pointer}
 .sensor-grid .sensor-cell:hover{outline:2px solid white}
 .sensor-grid::after{content:"모의 센서 · 클릭 또는 숫자키 / 0 초기화";grid-column:1/-1;color:#f4c68b;font:11px/1.4 system-ui;text-align:center}
 .cover .menu-list::after{content:"모의 센서  /  연습용";color:#e5ac79;font:12px monospace; margin-top:12px}
`
document.head.append(note)
document.addEventListener('click',e=>{
 const cell=e.target.closest('.sensor-cell')
 if(cell)toggle([...cell.parentElement.children].indexOf(cell))
})
document.addEventListener('keydown',e=>{
 if(!e.repeat&&/^\d$/.test(e.key)&&document.querySelector('dialog[open] .sensor-grid, nav .sensor-grid'))toggle(Number(e.key)-1)
})
toggle(-1)
