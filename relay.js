const random=()=>crypto.randomUUID()
const boot=random()
const valid=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v)
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
const deny=()=>json({},403)
const stateOf=r=>({live:r.seen>Date.now()-12000,state:r.seen>Date.now()-12000?JSON.parse(r.state):null})
export async function relay(req,db){
 if(!db||req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return deny()
 const route=new URL(req.url).pathname.slice('/quiz-api/'.length)
 if(Number(req.headers.get('content-length'))>20000)return json({},413)
 const raw=await req.text()
 if(raw.length>16000)return json({},413)
 const b=JSON.parse(raw)
 if(!b||typeof b!=='object')return deny()
 const {screen,token}=b
 const query=(sql,...args)=>db.prepare(sql).bind(...args)
 const now=Date.now(),ttl=now+86400000
 if(route==='join'){
  if(!valid(b.invite))return deny()
  const key=random(),code=String(1000+crypto.getRandomValues(new Uint32Array(1))[0]%9000)
  const r=await query('UPDATE rooms SET token=?,code=?,invite=NULL,expires=? WHERE invite=? AND expires>? RETURNING code',key,code,now+90000,b.invite,now).first()
  return r?json({code,token:key,boot}):deny()
 }
 if(route==='current'||route==='command'){
  if(!valid(token))return deny()
  const read=()=>query('SELECT code,state,seen,ack FROM rooms WHERE token=? AND expires>?',token,Date.now()).first()
  if(route==='current'){
   const r=await read()
   if(!r)return valid(b.boot)&&b.boot!==boot?json({reconnecting:true}):deny()
   return r.code?json({code:r.code}):json({...stateOf(r),boot})
  }
  if(typeof b.action!=='string'||b.action.length>40||typeof b.rev!=='string'||raw.length>2000)return deny()
  const id=random(),cmd=JSON.stringify({id,action:b.action,rev:b.rev,data:b.data})
  const ok=await query('UPDATE rooms SET cmd=?,sent=? WHERE token=? AND code IS NULL AND expires>? AND seen>? AND rev=? AND (cmd IS NULL OR sent<?) RETURNING sent',cmd,now,token,now,now-9000,b.rev,now-3500).first()
  if(!ok)return json({error:'Экран изменился, проверьте действие.'},409)
  for(let i=0;i<12;i++){
   await new Promise(resolve=>setTimeout(resolve,240))
   const r=await read()
   if(!r)return deny()
   const ack=JSON.parse(r.ack)
   if(ack?.id===id)return json({...stateOf(r),error:ack.error})
  }
  return json({error:'Проверьте действие на экране.'},409)
 }
 if(!valid(screen))return deny()
 if(route==='invite'){
  const key=random()
  await db.batch([query('DELETE FROM rooms WHERE expires<=?',now),query('INSERT OR REPLACE INTO rooms(screen,invite,expires) VALUES(?,?,?)',screen,key,now+120000)])
  return json({invite:key})
 }
 if(route==='stop'){
  await query('DELETE FROM rooms WHERE screen=?',screen).run()
  return json({})
 }
 if(route==='allow'){
  if(typeof b.code!=='string')return deny()
  const r=await query('UPDATE rooms SET code=NULL,expires=? WHERE screen=? AND code=? AND expires>? RETURNING token',ttl,screen,b.code,now).first()
  return r?json({paired:true,token:r.token,boot}):deny()
 }
 if(route==='status'){
  const r=await query('SELECT code,invite,token FROM rooms WHERE screen=? AND expires>?',screen,now).first()
  const paired=!!r?.token&&!r.code
  return json(r?{code:r.code,invite:r.invite,paired,...(paired?{token:r.token,boot}:{})}:{})
 }
 if(route==='sync'){
  const where=' WHERE screen=? AND code IS NULL AND token IS NOT NULL AND expires>?'
  let r
  if(b.state&&typeof b.state.rev==='string'){
   const ack=valid(b.ack?.id)?b.ack:null
   // Only the screen republishes state. Never replace a pending or existing pairing.
   if(valid(b.boot)&&b.boot!==boot&&valid(token)){
    await query('INSERT OR IGNORE INTO rooms(screen,token,expires) VALUES(?,?,?)',screen,token,ttl).run()
   }
   r=await query("UPDATE rooms SET seen=?,expires=?,state=?,rev=?,ack=?,cmd=CASE WHEN json_extract(cmd,'$.id')=? THEN NULL ELSE cmd END"+where+" RETURNING cmd,sent",now,ttl,JSON.stringify(b.state),b.state.rev,JSON.stringify(ack),ack?.id??null,screen,now).first()
  }else r=await query('SELECT cmd,sent FROM rooms'+where,screen,now).first()
  return json({paired:!!r,boot,command:r?.sent>now-3500?JSON.parse(r.cmd):null})
 }
 return deny()
}
