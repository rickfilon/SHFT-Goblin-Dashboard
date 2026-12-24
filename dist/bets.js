const BetEngine=(()=>{
const H=3600000,D=86400000,median=a=>{let b=a.slice().sort((x,y)=>x-y);return b.length?(b[(b.length-1)>>1]+b[b.length>>1])/2:0}
const zone=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',hourCycle:'h23'})
const times=new Map()
function local(t){
let key=Math.floor(t/H)
if(!times.has(key)){
let p=Object.fromEntries(zone.formatToParts(t).map(i=>[i.type,+i.value]))
times.set(key,[Date.UTC(p.year,p.month-1,p.day)/D,p.hour])
}
return times.get(key)
}
function leaders(feed){
let ix=feed.f.indexOf('vol24')
return feed.items.flatMap(i=>{
let v=i.o?.[ix],a=(i.s||[]).slice(-24).filter(x=>x>0)
if(v<1000||!Number.isFinite(v)||a.length<18||/quest/i.test(i.cls+' '+i.sub)||!Number.isSafeInteger(i.id))return []
let price=median(a)
return [{id:i.id,v,price,turn:v*price}]
}).sort((a,b)=>b.turn-a.turn).slice(0,20)
}

const weight=age=>2**(-age/4)
function confidence(rows){
let total=0,quality=0
for(let {age,roi} of rows){
let w=weight(age)
total+=w
quality+=w*(roi>0?.75+.25*Math.min(1,roi/.05):0)
}
let n=rows.length,score=total?Math.round(100*quality/total*n/(n+5)):0
return {score,level:score>=70?'High':score>=50?'Medium':'Low',wins:rows.filter(a=>a.roi>0).length}
}
function merge(series,old){
let end=series.t.at(-1),byHour=new Map()
for(let src of [old,series]){
if(!src)continue
src.t.forEach((t,i)=>{
if(t>end-120*D&&t<=end)byHour.set(Math.floor(t/H),[t,src.ask[i],src.sold[i]])
})
}
let rows=[...byHour.values()].sort((a,b)=>a[0]-b[0])
return {t:rows.map(a=>a[0]),ask:rows.map(a=>a[1]),sold:rows.map(a=>a[2])}
}
let dbReady
async function retain(id,series){
if(typeof indexedDB==='undefined')return series
try{
if(!dbReady)dbReady=new Promise((resolve,reject)=>{
let req=indexedDB.open('shftBetHistory',1)
req.onupgradeneeded=()=>req.result.createObjectStore('hours')
req.onsuccess=()=>resolve(req.result)
req.onerror=req.onblocked=()=>reject()
})
let db=await dbReady
return await new Promise((resolve,reject)=>{
let tx=db.transaction('hours','readwrite'),store=tx.objectStore('hours'),req=store.get(id),combined
req.onsuccess=()=>{combined=merge(series,req.result);store.put(combined,id)}
tx.oncomplete=()=>resolve(combined)
tx.onabort=tx.onerror=()=>reject()
})
}catch{return series}
}
function analyze({t,ask,sold},item){
let days=new Map(),end=t.at(-1)
if(!sold||!end)return null
for(let i=0;i<t.length;i++){
let [date,h]=local(t[i])
if(!days.has(date))days.set(date,Array.from({length:12},()=>({a:[],v:0})))
let b=days.get(date)[Math.floor(h/2)]
if(ask[i]>0)b.a.push(ask[i])
if(sold[i]>0)b.v+=sold[i]
}
let anchor=median(ask.filter((a,i)=>a>0&&t[i]>end-168*H))
let start=local(end)[0]-4,best=null
for(let offset=0;offset<7;offset++){
let last=start-offset,dates=[last-14,last-7,last]
let refs=dates.map(d=>median(Array.from({length:7},(_,j)=>days.get(d-j-1)?.flatMap(b=>b.a)||[]).flat()))
if(refs.some(v=>!v))continue
for(let h=0;h<12;h++){
let bins=dates.map(d=>days.get(d)?.[h])
if(bins.some(b=>!b||b.a.length<2))continue
let buy=bins.map(b=>median(b.a))
let rel=buy.map((v,i)=>v/refs[i])
if(rel[0]>1||rel[1]>1)continue
let exits=[]
for(let d=1;d<=3;d++){
let pick=null
for(let j=0;j<12;j++){
let s=dates.map(date=>days.get(date+d)?.[j])
if(s.some(b=>!b||b.a.length<2||!b.v))continue
let prices=s.map(b=>median(b.a)),roi=prices.map((p,i)=>p*.95/buy[i]-1)
if(Math.min(roi[0],roi[1])<.03)continue
let score=(roi[0]*weight(1)+roi[1])/(1+weight(1))
if(score<.03||!Number.isFinite(score)||score<= (pick?.score??0))continue
pick={d,j,prices,score,roi,vol:median(s.map(b=>b.v))}
}
if(pick)exits.push(pick)
}
if(!exits.length)continue
let score=median(exits.map(e=>e.score))*(1+.2*(exits.length-1))
if(!best||score>best.score)best={last,h,score,exits,rel,buy,refs}
}
}
if(!best||best.exits.some(e=>e.roi[2]<=0))return null
let {last,h,exits,rel,buy,refs}=best
let entry=Math.round(anchor*median(rel))
if(entry<1)return null
let left=Math.min(Math.floor(1e6/entry),Math.floor(item.v*.1))
let allocations=exits.map(e=>({...e,target:Math.round(anchor*median(e.prices.map((p,i)=>p/refs[i]))),cap:Math.floor(e.vol*.1),n:0})).filter(e=>e.cap>0&&e.target*.95>entry)
for(let a of allocations.slice().sort((a,b)=>a.cap-b.cap)){
a.n=Math.min(a.cap,Math.ceil(left/allocations.filter(e=>!e.n).length));left-=a.n
}
allocations=allocations.filter(e=>e.n)
let units=allocations.reduce((n,e)=>n+e.n,0),cost=units*entry,net=allocations.reduce((n,e)=>n+Math.floor(e.n*e.target*.95),0)-cost
if(!units||net<=0)return null

let history=[]
for(let age=0;age<16;age++){
let date=last-7*age,b=days.get(date)?.[h],sales=allocations.map(e=>days.get(date+e.d)?.[e.j])
if(!b||b.a.length<2||sales.some(s=>!s||s.a.length<2))continue
let price=median(b.a),prices=sales.map(s=>median(s.a))
let roi=prices.reduce((sum,p,i)=>sum+p*.95*allocations[i].n,0)/(price*units)-1
history.push({date,age,price,prices,roi,weight:weight(age)})
}
return {...item,last,h,entry,units,cost,net,buy,exits:allocations,asOf:end,history,confidence:confidence(history)}
}
return {leaders,analyze,confidence,retain,merge}
})()
