const phoneMode=true
async function desktopPost(path,body={}){
 const response=await fetch('/quiz-api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,screen:screenId}),signal:AbortSignal.timeout(4500)})
 if(!response.ok)throw Error()
 return response.json()
}
const retention=86400000
function storedScreen(){
 try{return JSON.parse(localStorage.getItem('quizDisplay'))}catch{return null}
}
const savedScreen=storedScreen()
const resume=savedScreen?.until>Date.now()?savedScreen:null
const screenId=resume?.screen||sessionStorage.quizScreen||crypto.randomUUID()
let link=resume?.link||JSON.parse(sessionStorage.getItem('quizLink')||'null')
let last='',lastTime=0,enabled=!!link,storedAt=0
function persistScreen(){
 try{
  storedAt=Date.now()
  localStorage.setItem('quizDisplay',JSON.stringify({screen:screenId,link,until:storedAt+retention}))
 }catch{}
}
if(savedScreen&&!resume)localStorage.removeItem('quizDisplay')
if(link&&!resume)persistScreen()
for(const name of ['quizLinked','quizLink','quizScreen'])sessionStorage.removeItem(name)
function saveLink(next){
 link=next
 enabled=connected=!!link
 if(link){
  persistScreen()
 }else{
  if(storedScreen()?.screen===screenId)localStorage.removeItem('quizDisplay')
  last='';ack=null
 }
}
let sending=false,again=false,connected=false,ack=null,revision=0
const epoch=phoneMode?crypto.randomUUID():''
const allowed=/^(undo|sound|setup|back|begin|rename|round|board|open|pick|stake|auction|buzz|yes|no|pass|release|reveal|mark|finish|settle|next|pause|final|bet|last)(:\d+)?$/
function snapshot(){
 const commands=Array.from(app.querySelectorAll('button[data-a]:enabled'),b=>b.dataset.a).filter(a=>allowed.test(a))
 const view=lobby?'lobby':s.view
 const info={rev:epoch+':'+revision,view,commands,names:s.names,scores:s.scores,turn:s.turn,sound:s.sound,total:s.total||60,played:s.done.length}
 if(modal.open) return {view:'dialog',rev:info.rev,commands:['dismiss']}
 if(lobby)return {...info,form,active:!!s.done.length||s.view!=='board'}
 if(view==='board'){
  info.round=s.round
  info.rows=Array.from({length:Math.min(info.total,30)/5},(_,i)=>{
   const row=i+6*s.round
   return {title:categories[topicAt(row)],start:row*5}
  })
 }
 if(view==='event')Object.assign(info,{type:s.type,title:labels[s.type],price:s.value})
 if(view==='bets')info.index=s.bets.length
 if(view==='question'){
  const id=actual(s.id),item=questions[id]
  Object.assign(info,{number:id+1,category:id===60?'Суперфинал':categories[Math.floor(id/5)],price:id===60?0:s.value,
   question:item.q,answer:item.a,note:item.note,actor:s.actor,team:s.team,correct:s.correct,
   revealed:s.reveal,running:s.running,time:s.time})
 }
 if(view==='board'||view==='question')commands.push('adjust')
 return info
}
function applyRemote(cmd){
 const current=snapshot(),key=cmd.action,d=cmd.data||{}
 if(document.hidden||cmd.rev!==current.rev||!current.commands.includes(key))return 'Действие устарело. Проверьте экран.'
 if(key==='dismiss'){modal.close();return}
 if(key==='adjust'){
  if(!Number.isInteger(d.index)||!s.names[d.index]||!Number.isInteger(d.value)||!d.value||Math.abs(d.value)>100000)return 'Укажите игрока и от 1 до 100 000 баллов'
  remember();s.scores[d.index]+=d.value;return draw()
 }
 if(key==='begin'||key==='rename'){
  if(!Array.isArray(d.names)||d.names.length<2||d.names.length>8||!d.names.every(n=>typeof n==='string'&&n.length<=18)||
    ![15,30,60].includes(d.total)||typeof d.teams!=='boolean'||typeof d.rotate!=='boolean')return 'Проверьте параметры партии'
  const names=d.names.map((n,i)=>n.trim()||defaults(i,d.teams))
  if(new Set(names.map(n=>n.toLowerCase())).size!==names.length)return 'Имена должны различаться'
  if(key==='rename'){
   if(names.length!==s.names.length)return 'Число игроков изменилось'
   remember();s.names=names;lobby=false;return draw()
  }
  draft=names;Object.assign(form,{total:d.total,teams:d.teams,rotate:d.rotate})
  return action('reset')
 }
 if(key==='final')return action('confirm')
 if(key==='auction'){
  if(!Number.isInteger(d.index)||!s.names[d.index]||!Number.isInteger(d.value)||d.value<s.value||d.value>Math.max(s.value,s.scores[d.index]))return 'Проверьте ставку победителя'
  document.querySelector('#bidder').value=d.index
  document.querySelector('#bid').value=d.value
 }
 if(key==='bet'){
  if(!Number.isInteger(d.value)||d.value<0||d.value>Math.max(0,s.scores[s.bets.length]))return 'Ставка выше доступного счёта'
  document.querySelector('#bet').value=d.value
 }
 action(key)
}
function screenChanged(){revision++;syncPhone()}
async function syncPhone(){
 if(!enabled||document.hidden)return
 if(sending){again=true;return}
 sending=true
 try{
  const state=snapshot(),key=state.rev+'-'+state.time+'-'+ack?.id
  const send=key!==last||Date.now()-lastTime>5000
  const previous=link
  let result=await desktopPost('sync',send?{state,ack}:{})
  if(previous!==link)return
  if(!result.paired&&link&&result.boot!==link.boot){
   connected=false
   result=await desktopPost('sync',{state,ack,...link})
   if(previous!==link)return
  }
  if(!result.paired){saveLink(null);return}
  if(link&&result.boot!==link.boot)saveLink({...link,boot:result.boot})
  if(link&&Date.now()-storedAt>60000)persistScreen()
  if(send){last=key;lastTime=Date.now()}
  connected=true
  const cmd=result.command
  if(cmd&&cmd.id!==ack?.id){
   ack={id:cmd.id}
   try{ack.error=applyRemote(cmd)}catch{ack.error='Проверьте состояние игры на компьютере'}
   again=true
  }
 }catch{}finally{
  sending=false
  if(again){again=false;syncPhone()}
 }
}
if(phoneMode){
 window.addEventListener('storage',e=>{
  if(e.key==='quizDisplay'&&link&&storedScreen()?.link?.token!==link.token){
   link=null;enabled=connected=false;ack=null
  }
 })
 const pulse=()=>{syncPhone();setTimeout(pulse,connected?280:1800)}
 pulse()
 modal.addEventListener('close',screenChanged)
 document.addEventListener('visibilitychange',syncPhone)
 document.addEventListener('change',e=>{if(lobby&&e.target.hasAttribute('data-name'))screenChanged()})
}
let poll,version=0
function stopPolling(){clearInterval(poll);version++}
modal.addEventListener('close',stopPolling)
function hostOptions(){
 popup('<h2>Телефон ведущего</h2><div id="pairing">Подключение…</div><hr>'+btn('headset','Наушник и печатный ключ'))
 pairing('status',{},true)
}
async function pairing(method,body={},initial=false){
 stopPolling()
 const view=document.querySelector('#pairing'),v=version
 if(!view)return
 try{
  if(method==='stop'||method==='invite')saveLink(null)
  let info=await desktopPost(method,body)
  if(v!==version)return
  if(initial&&!info.invite&&!info.code&&!info.paired){
   if(link){
    await desktopPost('sync',{state:snapshot(),...link})
    info=await desktopPost('status')
   }
   if(v!==version)return
   if(!info.paired&&!info.invite&&!info.code){
    saveLink(null)
    info=await desktopPost('invite')
   }
  }
  if(v!==version)return
  if(info.paired){
   if(info.token)saveLink({token:info.token,boot:info.boot})
   last='';if(method==='allow'){modal.close();syncPhone();return}
   view.innerHTML='<p>Телефон подключён. Если закроете вкладку, откройте сайт в том же браузере. На телефоне нажмите «Вернуться к пульту ведущего».</p><small>Подключение запоминается на сутки после последней связи. На чужом компьютере отключите телефон после игры.</small>'+btn('unpair','Отключить телефон','bad')
   syncPhone()
  }else if(info.code){
   view.innerHTML='<p>Сравните этот код с кодом на своём телефоне. Подтвердите, только если они совпадают.</p><h1>'+info.code+'</h1>'+btn('allow:'+info.code,'Подключить','primary')+btn('newqr','Отклонить')
  }else if(info.invite){
   if(view.dataset.invite!==info.invite){
    view.dataset.invite=info.invite
    view.innerHTML='<p>Сканируйте камерой телефона. Код действует две минуты. Подойдёт и мобильный интернет.</p>'+makeQR(location.origin+'/phone#'+info.invite).replace('<svg ','<svg class="qr" ')+'<small>Подтвердите совпадение цифр на обоих экранах.</small>'
   }
  }else{
   view.innerHTML='<p>Приглашение неактивно.</p>'+btn('newqr','Создать QR-код','primary')
   return
  }
  poll=setTimeout(()=>pairing('status'),1000)
 }catch{
  if(v===version)view.innerHTML='<p>Нет связи. Проверьте интернет.</p>'+btn('host','Повторить')
 }
}
modal.addEventListener('click',e=>{
 const target=e.target.closest('button[data-a]')
 if(!target)return
 const [k,code]=target.dataset.a.split(':')
 if(k==='headset'){stopPolling();audioSetup()}
 if(k==='newqr')pairing('invite')
 if(k==='unpair')pairing('stop')
 if(k==='allow')pairing('allow',{code,screen:screenId})
})
