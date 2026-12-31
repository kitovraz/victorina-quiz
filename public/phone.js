const $=id=>document.getElementById(id)
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function storedRemote(){
 try{return JSON.parse(localStorage.getItem('quizRemote'))}catch{return null}
}
const savedRemote=storedRemote()
const resume=savedRemote?.until>Date.now()?savedRemote:null
let token=resume?.token||sessionStorage.getItem('host'),boot=resume?.boot||sessionStorage.hostBoot
let invite=location.hash.slice(1),reading=false,sending=false,model,epoch=0,storedAt=0
function rememberRemote(duration){
 try{
  storedAt=Date.now()
  localStorage.setItem('quizRemote',JSON.stringify({token,boot,until:storedAt+duration}))
  sessionStorage.removeItem('host')
  sessionStorage.removeItem('hostBoot')
 }catch{}
}
if(savedRemote&&!resume)localStorage.removeItem('quizRemote')
let draft
const can=a=>model.commands.includes(a)
const name=i=>esc(model.names[i])
const button=(a,t,c='')=>'<button type="button" class="'+c+'" data-action="'+a+'" '+(can(a)||a==='plus'||a==='minus'?'':'disabled')+'>'+t+'</button>'
const row=(...values)=>'<div class="row">'+values.join('')+'</div>'
const select=(id,items,value=0)=>'<select id="'+id+'">'+items.map(([v,t])=>'<option value="'+v+'" '+(v===value?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>'
const players=id=>select(id,model.names.map((n,i)=>[i,n+' · '+model.scores[i]]))
const list=(mode,ids=model.names.map((_,i)=>i))=>'<div class="grid">'+ids.map(i=>button(mode+':'+i,name(i)+'<span>'+model.scores[i]+'</span>',mode==='mark'&&model.correct.includes(i)?'yes':mode==='board'&&i===model.turn?'yes':'')).join('')+'</div>'
function lobbyView(){
 const f=draft
 return '<h2>Настройка игры</h2>'+row(select('mode',[[0,'Игроки'],[1,'Команды']],+f.teams),select('count',Array.from({length:7},(_,i)=>[i+2,i+2]),f.count))+
 '<div class="grid">'+Array.from({length:f.count},(_,i)=>'<input data-name="'+i+'" maxlength="18" value="'+esc(f.names[i]||'')+'" placeholder="'+(f.teams?'Команда ':'Игрок ')+(i+1)+'">').join('')+'</div>'+
 '<label>Вопросов до финала</label>'+select('total',[[15,'15 · 3 темы'],[30,'30 · 6 тем'],[60,'60 · 12 тем']],f.total)+
 '<label for="rotate">Кто выбирает следующий вопрос?</label>'+select('rotate',[[0,'Правильно ответивший'],[1,'Все по очереди']],+f.rotate)+
 '<small>'+(f.rotate?'Ход переходит по кругу после каждого вопроса, даже если никто не угадал.':'Кто угадал, тот и выбирает. Если никто не угадал, ход остаётся у того, кто выбирал.')+' На обычные вопросы могут отвечать все.</small>'+
 '<div class="tools">'+button('begin',model.active?'Начать новую игру':'Начать игру','gold')+'</div>'+
 (can('rename')&&f.count===model.form.count&&f.teams===model.form.teams?button('rename','Сохранить только имена'):'')+
 (can('back')?button('back','Вернуться к игре'):'')
}
function boardView(m){
 return row(...(m.total===60?[0,1]:[0]).map(r=>button('round:'+r,'Раунд '+(r+1),r===m.round?'active':'')),button('final','Финал'))+
 '<p>Выбирает <b>'+name(m.turn)+'</b> · '+m.played+' из '+m.total+'</p>'+
 m.rows.map(({title,start})=>'<div class="topic">'+esc(title)+'</div><div class="prices">'+Array.from({length:5},(_,k)=>{
 let a='open:'+(start+k);return button(a,can(a)?(k+1)*100*(m.round+1):'✓')
 }).join('')+'</div>').join('')+
 '<h2>Передать ход</h2>'+list('board')
}
function eventView(m){
 let h='<h2>'+esc(m.title)+' · '+m.price+'</h2><p>Ходит '+name(m.turn)+'</p>'
 if(m.type==='bid')return h+'<label>Победитель торгов</label>'+players('bidder')+'<label>Ставка</label><input id="amount" type="number" inputmode="numeric" value="'+m.price+'">'+button('auction','Открыть вопрос','gold')
 if(m.type==='risk')return h+row(button('stake:1','Оставить '+m.price),button('stake:2','Удвоить · '+2*m.price,'gold'))
 return h+'<p>'+(m.type==='duel'?'Выберите соперника':'Кому передать вопрос?')+'</p>'+list('pick')
}
function questionView(m){
 const final=m.number===61,duel=m.team.length===2,actor=m.actor??m.team[0]
 let h=row('<b>№ '+m.number+' · '+esc(m.category)+(final?'':' · '+m.price)+'</b>',m.revealed?'':button('pause',(m.running?'Ⅱ ':'▶ ')+'<span id="clock">'+m.time+' с</span>','timer'))
 h+='<section><small>'+(m.revealed?'Ответ показан на экране':'Ответ для ведущего')+'</small><h1>'+esc(m.answer)+'</h1>'+(m.note?'<p>'+esc(m.note)+'</p>':'')+'</section>'
 if(final||duel){
  if(m.revealed)h+='<b>Отметьте верные ответы</b>'+list('mark',final?undefined:m.team)+button(final?'finish':'settle',final?'Подвести итоги':'Завершить дуэль','gold')
  else h+='<p>'+(final?'Соберите ответы на бумаге':m.team.map(name).join(' против '))+'</p>'+button('reveal','Показать ответ всем','gold')
 }else if(m.revealed)h+=button('next','К игровому полю','gold')
 else if(actor!=null)h+='<h2>Отвечает '+name(actor)+'</h2>'+row(button('yes','Верно +'+m.price,'yes'),button('no','Ошибка −'+m.price,'no'))+'<div class="tools">'+(can('release')?button('release','Снять нажатие'):button('pass','Пас −'+m.price))+'</div>'
 else h+='<b>Кто отвечает?</b>'+list('buzz')+button('pass','Показать ответ всем')
 return h+'<p>'+esc(m.question)+'</p>'
}
function betsView(m){
 if(m.index===m.names.length)return button('last','Открыть суперфинал','gold')
 return '<h2>Ставка · '+name(m.index)+'</h2><p>От 0 до '+Math.max(0,m.scores[m.index])+' баллов</p><input type="password" inputmode="numeric" id="amount" autocomplete="off" placeholder="0">'+button('bet','Принять ставку','gold')
}
function render(m){
 if(m.view==='dialog')return '<p>На компьютере открыто окно.</p>'+button('dismiss','Закрыть окно')
 if(m.view==='lobby')return lobbyView()
 const pages={board:boardView,event:eventView,question:questionView,bets:betsView,results:()=>'<h2>Итоги</h2>'+m.names.map((_,i)=>i).sort((a,b)=>m.scores[b]-m.scores[a]).map(i=>'<p>'+name(i)+' · '+m.scores[i]+'</p>').join('')}
 return pages[m.view](m)+'<div class="tools">'+button('undo','↶ Отмена')+button('sound',m.sound?'Звук вкл.':'Звук выкл.')+button('setup',m.view==='results'?'Новая игра':'Настройки')+'</div>'+
 (can('adjust')?'<details><summary>Поправить счёт</summary>'+players('recipient')+'<input id="points" type="number" inputmode="numeric" min="1" value="100">'+row(button('plus','Начислить','yes'),button('minus','Списать','no'))+'</details>':'')
}
function notice(status,title,text){
 model=null
 $('state').textContent=status
 $('remote').innerHTML='<section><h1>'+esc(title)+'</h1><p>'+esc(text)+'</p></section>'
}
function display(msg){
 if(!msg){
  if(token&&storedRemote()?.token===token)localStorage.removeItem('quizRemote')
  token=null;sessionStorage.removeItem('host');sessionStorage.removeItem('hostBoot')
  return notice('Нет доступа','Сканируйте новый QR-код','На компьютере откройте «Ведущему».')
 }
 if(msg.reconnecting)return notice('Переподключение','Ждём экран игры','Откройте сайт на компьютере в том же браузере. Пульт подключится автоматически.')
 if(msg.live&&msg.boot&&(boot!==msg.boot||Date.now()-storedAt>60000)){
  boot=msg.boot
  rememberRemote(86400000)
 }
 if(msg.code){
  return notice('Сверка кода',msg.code,'Подтвердите совпадение на компьютере в окне «Ведущему».')
 }
 if(!msg.live||!msg.state?.rev)return notice('Нет связи','Ждём компьютер','Откройте игру в том же браузере на компьютере. Счёт и текущий вопрос сохранятся.')
 $('state').textContent='● Подключено'
 const m=msg.state
 if(model?.rev===m.rev){
  if($('clock'))$('clock').textContent=m.time+' с'
  return
 }
 const previous=model
 model=m
 if(m.view==='lobby')draft=JSON.parse(JSON.stringify(m.form))
 $('remote').innerHTML=render(m)
 if(previous?.view!==m.view||previous?.number!==m.number||previous?.round!==m.round)window.scrollTo(0,0)
}
async function request(path,data){
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),5200)
 try{
 const r=await fetch('/quiz-api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:controller.signal})
 if(r.status===403)return null
 if(!r.ok&&r.status!==409)throw Error()
 return await r.json()
 }finally{clearTimeout(timer)}
}
async function update(){
 if(reading||sending||document.hidden)return
 reading=true
 const n=epoch
 try{
  if(invite){
   const join=await request('join',{invite})
   if(join){token=join.token;boot=join.boot;rememberRemote(90000);storedAt=0}
   history.replaceState(null,'','/phone')
   invite=''
  }
  const msg=token?await request('current',{token,boot}):null
  if(n===epoch)display(msg)
 }catch{if(n===epoch)notice('Нет связи','Восстанавливаем связь…','Проверьте интернет. Пульт повторит подключение автоматически.')}
 finally{reading=false}
}
document.addEventListener('input',e=>{
 if(model?.view==='lobby'&&e.target.hasAttribute('data-name'))draft.names[+e.target.dataset.name]=e.target.value
})
document.addEventListener('change',e=>{
 if(model?.view!=='lobby')return
 const id=e.target.id,v=Number(e.target.value)
 if(id==='count'){draft.count=v;if(!draft.manual)draft.rotate=v>=6}
 else if(id==='mode')draft.teams=!!v
 else if(id==='total')draft.total=v
 else if(id==='rotate'){draft.rotate=!!v;draft.manual=true}
 else return
 $('remote').innerHTML=lobbyView()
})
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-action]')
 if(!b||b.disabled||!model||sending)return
 let action=b.dataset.action,data={}
 $('error').textContent=''
 if(action==='begin'&&model.active&&!confirm('Начать заново и сбросить очки?'))return
 if(action==='final'&&!confirm('Перейти к ставкам и суперфиналу?'))return
 if((action==='reveal'||action==='pass'&&!model.team.length)&&!confirm('Раскрыть ответ на общем экране?'))return
 if(action==='begin'||action==='rename')data={names:Array.from({length:draft.count},(_,i)=>draft.names[i]||''),teams:draft.teams,total:draft.total,rotate:draft.rotate}
 if(action==='plus'||action==='minus'){
  const value=Number($('points').value)
  if(!Number.isInteger(value)||value<1){$('error').textContent='Введите целое положительное число';return}
  data={index:+$('recipient').value,value:action==='plus'?value:-value};action='adjust'
 }
 if(action==='auction')data={index:+$('bidder').value,value:Number($('amount').value)}
 if(action==='bet')data={value:Number($('amount').value)}
 sending=true;epoch++
 $('state').textContent='Передаём…'
 try{
  const result=await request('command',{token,action,data,rev:model.rev})
  if(result?.error)$('error').textContent=result.error
  if(result?.state)display(result)
  if(!result)$('error').textContent='Нет подтверждения. Сверьте счёт перед повтором.'
 }catch{$('error').textContent='Нет подтверждения. Сверьте счёт перед повтором.'}
 finally{sending=false;update()}
})
document.addEventListener('visibilitychange',update)
window.addEventListener('online',update)
setInterval(update,600)
update()
