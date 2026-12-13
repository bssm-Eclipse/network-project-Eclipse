// One viewport spans 100 world units. Ease into both ends of a tracking shot.
export function trackingOffset(x,width,anchor=52){
 const left=Math.min(width,Math.max(0,x-anchor))
 const edge=Math.min(left,width-left)
 const eased=edge<12?edge*edge*(24-edge)/144:edge
 return left<width/2?eased:width-eased
}

// Static scenery is painted once per scene. Only the camera and light layers move.
export function painter(c,seed){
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
