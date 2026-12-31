const app=document.querySelector('#app'), modal=document.querySelector('#modal')
const colors=['#b599ff','#58dfc6','#ff9477','#77b6ff','#f397de','#e8d45b','#97dc6d','#f96e91']
const symbols=['🥒','🍿','👀','🧠','🔤','🎓','🧬','⭐','🔍','🌍','📦','💀']
const paths={
 phones:'M3 16v-4a9 9 0 0 1 18 0v4M3 13h4v8H5a2 2 0 0 1-2-2zM21 13h-4v8h2a2 2 0 0 0 2-2z',
 sound:'M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 5q7 7 0 14',
 mute:'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
 full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2 M12 17h.01',
 people:'M16 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 7m1 4q4 1 4 6',
 undo:'M3 11l6-6m-6 6 6 6 M3 11h11q7 0 7 8',
 cup:'M7 3h10v7a5 5 0 0 1-10 0zM7 5H2q0 7 5 7m10-7h5q0 7-5 7m-5 3v6m-4 0h8',
 close:'M5 5l14 14m0-14L5 19', arrow:'M4 12h16m-6-6 6 6-6 6'}
const icon=k=>'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num=n=>n.toLocaleString('ru-RU')
function fresh(names,total=60,rotate=false,teams=false){
 const topics=Array.from({length:12},(_,i)=>i)
 if(total<60){
   // Mix visual and text categories in short games.
   const sample=(items,n)=>Array.from({length:n},()=>items.splice(Math.floor(Math.random()*items.length),1)[0])
   const photo=[0,2,4,6], visualCount=total/15
   topics.splice(0,12,...sample(photo,visualCount),...sample(topics.filter(j=>![0,2,4,6].includes(j)),2*visualCount))
 }
 let events={}
 for(let r=0;r<total;r+=30){
 let pool=Array.from({length:Math.min(30,total)},(_,i)=>r+i)
 for(let type of total===15?['cat','duel','risk']:['cat','cat','duel','bid','risk'])events[pool.splice(Math.floor(Math.random()*pool.length),1)[0]]=type
 }
 return {names,total,rotate,teams,topics,scores:names.map(()=>0),stats:names.map(()=>[0,0,0,0]),turn:0,round:0,done:[],events,view:'board',sound:true}
}
let s,historyList=[],draft,audio
try{[s,historyList]=JSON.parse(localStorage.getItem('quiz60-v1'))}catch{}
// Only a started game is saved, including the board before its first question.
let lobby=!s
s??=fresh(['Игрок 1','Игрок 2','Игрок 3'])
let form
function configure(){
 lobby=true
 form={names:s.names.map((n,i)=>n===((s.teams?'Команда ':'Игрок ')+(i+1))?'':n),count:s.names.length,total:s.total||60,rotate:s.rotate??s.names.length>=6,teams:!!s.teams}
}
if(lobby)configure()
const topicAt=row=>s.topics?.[row]??row
const actual=id=>id===60?60:topicAt(Math.floor(id/5))*5+id%5
function save(){if(lobby)return;try{localStorage.setItem('quiz60-v1',JSON.stringify([s,historyList]))}catch{}}
function remember(){historyList.push(structuredClone(s));if(historyList.length>30)historyList.shift()}
function beep(freq){
 if(!s.sound||!window.AudioContext)return
 audio??=new AudioContext()
 const osc=audio.createOscillator(),gain=audio.createGain()
 osc.frequency.value=freq;gain.gain.value=.085;gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.25)
 osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+.26)
}
const btn=(a,t,c='',extra='')=>`<button data-a="${a}" class="${c}" ${extra}>${t}</button>`
const tool=(a,k,title,disabled=false)=>btn(a,icon(k),'tool',`title="${title}" aria-label="${title}" ${disabled?'disabled':''}`)
const who=i=>esc(s.names[i])
const price=i=>(1+i%5)*100*(i<30?1:2)
function avatar(i){
 const ears=['M9 22 7 4l16 9 15-9-1 19','M10 19Q0 -4 18 7l5 8Q39 -7 37 10l-3 12','M9 21 3 8l13 4 6-10 7 11 14-6-6 16','M10 20Q-4 2 15 9l8 6Q42 -1 42 13L35 24'][i%4]
 return `<svg width="50" height="50" viewBox="0 0 46 46" fill="${colors[i]}"><path d="${ears}"/><rect x="4" y="11" width="38" height="32" rx="15"/><g fill="#191631"><ellipse cx="16" cy="24" rx="2.6" ry="4"/><ellipse cx="30" cy="24" rx="2.6" ry="4"/></g><path d="M18 32q5 ${i%2?4:7} 10 -1" stroke="#191631" fill="none" stroke-width="2.6" stroke-linecap="round"/></svg>`
}
function players(mode=''){
 return `<div class="players" style="--count:${s.names.length}">`+s.names.map((name,i)=>{
 const blocked=mode==='buzz'?s.locked.includes(i)||s.actor!=null||s.reveal:mode==='pick'?i===s.turn:mode==='board'?false:true
 return btn(mode+':'+i,`${avatar(i)}<span class="person">${who(i)}<strong>${num(s.scores[i])}</strong></span><kbd>${i+1}</kbd>`,'player '+((mode==='board'?s.turn:s.actor)===i?'active':''),`style="--p:${colors[i]}" ${blocked?'disabled':''}`)
 }).join('')+'</div>'
}
// The answer never enters the shared screen before reveal.
const narrator=new Audio()
let checked=false,tested=false,playId=0
const privateQuestion=()=>!lobby&&s.view==='question'&&!s.reveal
const keyNumber=()=>String(actual(s.id)+1).padStart(2,'0')
function listenLabel(){
 return icon('phones')+(narrator.paused?'Прослушать ответ':'Остановить')+' <kbd>H</kbd>'
}
function refreshListen(){
 const b=document.querySelector('[data-a="listen"]')
 if(b)b.innerHTML=listenLabel()
}
function silence(){
 playId++
 narrator.pause()
 narrator.removeAttribute('src')
 narrator.load()
 refreshListen()
}
function audioSetup(message=''){
 silence()
 tested=false
 popup(`<h2>Ведущему</h2>
 <p>Подключите один наушник и выберите его для вывода звука в Windows. Игроки не должны слышать проверочную фразу.</p>
 <div class="miccheck">${btn('test',icon('phones')+'Проверить звук')} ${btn('ready','Слышу только я','primary','disabled')}</div>
 <div id="audioStatus" role="status">${message}</div>
 <p>После проверки нажмите «Прослушать ответ» или клавишу H (Р). Счёт не изменится. Повторное нажатие остановит голос.</p>
 <p>При отключении наушника звук может перейти на колонки. После смены устройства проверьте звук ещё раз.</p>
 <p><b>Без наушника</b> — <a href="/key.html" style="color:inherit" target="_blank" rel="noopener">распечатайте ключ ведущего</a>. Номер рядом с таймером совпадает с номером в ключе даже при случайном выборе тем.</p>
 ${checked?btn('disconnect','Отключить подсказки'):''}`)
}
async function speak(test){
 silence()
 const id=playId
 if(test){
  tested=false
  document.querySelector('[data-a="ready"]').disabled=true
  document.querySelector('#audioStatus').textContent='Проверка…'
 }
 narrator.src='voice/'+(test?'test':actual(s.id)+1)+'.wav'
 narrator.onended=()=>{
  if(playId!==id)return
  refreshListen()
  if(test&&modal.open){
   tested=true
   document.querySelector('[data-a="ready"]').disabled=false
   document.querySelector('#audioStatus').textContent='Если фразу слышали игроки, смените устройство вывода и повторите проверку.'
  }
 }
 try{await narrator.play();if(id===playId)refreshListen()}
 catch{if(id===playId){checked=false;audioSetup('Не удалось воспроизвести запись. Проверьте устройство вывода и подключение к интернету.')}}
}
function listen(){
 if(!privateQuestion())return
 if(!checked)return audioSetup()
 if(!narrator.paused)return silence()
 speak(false)
}
navigator.mediaDevices?.addEventListener?.('devicechange',()=>{checked=false;tested=false;silence()})
modal.addEventListener('close',silence)
window.addEventListener('pagehide',silence)
document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()})
function header(){
 let remote=false
 try{remote=JSON.parse(localStorage.getItem('quizRemote'))?.until>Date.now()}catch{}
 return `${remote?'<a class="resumeRemote" href="/phone">Вернуться к пульту ведущего →</a>':''}<header><div class="brand"><b>ϟ</b>Ну это я знаю<span>!</span></div>
 <nav>${lobby?'':tool('undo','undo','Отменить действие',!historyList.length)}${btn('host',icon('phones')+'<span>Ведущему</span>','host','aria-label="Ведущему"')}${tool('help','help','Правила')}${tool('sound',s.sound?'sound':'mute',s.sound?'Выключить игровые сигналы':'Включить игровые сигналы')}${tool('full','full','На весь экран')}${lobby?'':btn('setup',icon('people')+'<span>'+(s.teams?'Команды':'Игроки')+'</span> '+s.names.length,'setup')}</nav></header>`
}
function board(){
 let total=s.total||60, size=Math.min(30,total),start=s.round*30, left=size-s.done.filter(i=>i>=start&&i<start+30).length
 let html='<div class="bar"><div class="tabs">'+(total===60?[0,1]:[0]).map(r=>btn('round:'+r,'Раунд '+(r+1),r===s.round?'selected':'')).join('')+btn('final',icon('cup')+' Финал')+'</div><div class="progress"><b>'+ (size-left) +'</b> / '+size+'<div><i style="width:'+(100*(size-left)/size)+'%"></i></div></div></div>'
 html+='<div class="grid" style="--rows:'+size/5+'">'
 for(let row=0;row<size/5;row++){
 const j=topicAt(row+6*s.round)
 html+=`<div class="category"><span>${symbols[j]}</span>${categories[j]}</div>`
 for(let k=0;k<5;k++){
 const i=start+row*5+k,used=s.done.includes(i)
 html+=btn('open:'+i,used?'✓':price(i),'tile',`aria-label="${categories[j]} за ${price(i)}" ${used?'disabled':''}`)
 }}
 return html+'</div><div class="turn">'+(left?'<span>Ходит <b style="color:'+colors[s.turn]+'">'+who(s.turn)+'</b></span>':btn(s.done.length===total?'final':'round:'+(1-s.round),s.done.length===total?'К финалу':'Другой раунд','primary'))+'<small>Нажмите на игрока, чтобы передать ход</small></div>'+players('board')
}
const labels={cat:'Кот в мешке',bid:'Аукцион',duel:'Дуэль',risk:'Ва-банк'}
function eventPage(){
 let t=s.type,body=''
 if(t==='cat'||t==='duel')body=(t==='cat'?'<img class="cat" src="images/21.webp">':'')+'<p>'+who(s.turn)+(t==='cat'?', кому передаёте вопрос?':', выберите соперника. Напишите ответы одновременно на бумаге.')+'</p>'+players('pick')
 if(t==='risk')body='<p>'+who(s.turn)+', удвоить ставку до открытия вопроса?</p>'+btn('stake:1',num(s.value)) +btn('stake:2','Удвоить · '+num(s.value*2),'primary')
 if(t==='bid')body='<p>Торгуйтесь вслух. Минимум '+s.value+' баллов. Ведущий выбирает победителя торгов и вводит ставку в пределах его счёта или номинала.</p><select id="bidder">'+s.names.map((_,i)=>'<option value="'+i+'">'+who(i)+' · '+num(s.scores[i])+'</option>').join('')+'</select><input type="number" min="'+s.value+'" id="bid" value="'+s.value+'">'+btn('auction','Открыть','primary')+'<div id="error"></div>'
 return '<section><h1>'+labels[t]+' · '+s.value+'</h1>'+body+'</section>'
}
function startQuestion(){
 s.view='question';s.reveal=false;s.actor=null;s.locked=[];s.correct=[]
 s.time=s.id===60?45:[19,58,59].includes(actual(s.id))?60:s.id%5>=3?45:30
 s.running=true;beep(640)
}
const guide=['','Угадайте фильм','','Решите задачу','','Назовите пословицу или поговорку','','Угадайте достопримечательность','Объясните разгадку','Найдите город на стыке слов или внутри слова','Угадайте товар','Объясните решение']
function questionPage(){
 const {q,a,note,img}=questions[actual(s.id)],j=Math.floor(actual(s.id)/5),final=s.id===60
 const team=s.team
 let h=`<div class="bar"><b>${final?'Суперфинал':categories[j]+' · '+num(s.value)+(s.type?' · '+labels[s.type]:'')}</b>${!s.reveal?'<div class="hostbar"><span title="Номер в ключе ведущего">№ '+keyNumber()+'</span>'+btn('listen',listenLabel(),'listen')+btn('pause',(s.running?'Ⅱ ':'▶ ')+'<span id="seconds">'+s.time+'</span> с','clock')+'</div>':''}</div>`
 let body=s.reveal?`<small>Правильный ответ</small><h1>${a}</h1><p>${note}</p>`:`<small>${guide[j]||''}</small><h2>${q}</h2>`
 h+='<section class="question '+(img!=null?'visual':'')+'">'+(img!=null?'<img src="images/'+img+'.webp">':'')+'<div>'+body+'</div></section>'
 if(final)return h+'<footer>'+(s.reveal?judges(s.names.map((_,i)=>i))+btn('finish','Итоги','primary'):'Запишите ответы на бумаге '+btn('reveal','Показать ответ','primary'))+'</footer>'
 if(team.length===2)return h+'<footer>'+(s.reveal?judges(team)+btn('settle','Завершить дуэль','primary'):team.map(who).join(' против ')+btn('reveal','Сверить ответы','primary'))+'</footer>'
 if(s.reveal)return h+'<footer>'+btn('next','К полю','primary')+'</footer>'
 const actor=s.actor??team[0]
 if(actor!=null)return h+'<footer><b>Отвечает '+who(actor)+'</b>'+btn('yes','Верно +'+s.value,'good')+btn('no','Ошибка −'+s.value,'bad')+(team.length?btn('pass','Пас'):btn('release','Снять нажатие'))+'</footer>'
 return h+'<footer>'+(s.time?'Кто отвечает? Нажмите номер игрока':'Время вышло')+btn('pass','Показать ответ')+'</footer>'+players('buzz')
}
function judges(ids){return 'Отметьте верные ответы '+ids.map(i=>btn('mark:'+i,(s.correct.includes(i)?'✓ ':'')+who(i),' '+(s.correct.includes(i)?'good':''))).join('')}
function score(i,value){
 s.scores[i]+=value
 if(value>0){if(!s.rotate)s.turn=i;s.stats[i][0]++;if(s.id%5===4)s.stats[i][3]++}
 else if(value<0)s.stats[i][1]-=value
}
function reveal(){s.reveal=true;s.running=false}
function results(){
 const order=s.names.map((_,i)=>i).sort((a,b)=>s.scores[b]-s.scores[a])
 return '<section><h1>Ну это вы знали!</h1>'+order.map((i,k)=>'<p>'+ (s.scores[i]===s.scores[order[0]]?'🏆':k+1+'.')+' '+who(i)+' · <b>'+num(s.scores[i])+'</b> '+(s.bets[i]?' ('+(s.correct.includes(i)?'+':'−')+s.bets[i]+')':'')+'</p>').join('')+['Больше всего верных ответов','Инвестор года · потеряно баллов','Любимчик кота','Эксперт по дорогим вопросам'].map((t,j)=>{
 const m=Math.max(...s.stats.map(v=>v[j]));return m?'<div>'+t+' — '+order.filter(i=>s.stats[i][j]===m).map(who).join(', ')+' · '+m+'</div>':''
 }).join('')+'<br>'+btn('setup','Новая игра','primary')+'</section>'
}
function wager(){
 const i=s.bets.length
 if(i===s.names.length)return '<section><h1>Ставки сделаны</h1><p>Возьмите бумагу и ручки. У вас будет 45 секунд.</p>'+btn('last','Открыть вопрос','primary')+'</section>'
 const max=Math.max(0,s.scores[i])
 return '<section><h1>Тайная ставка</h1><p>'+who(i)+', остальные отворачиваются. От 0 до '+num(max)+' баллов.</p><input type="password" inputmode="numeric" id="bet" placeholder="0" autocomplete="off">'+btn('bet','Принять','primary')+'<div id="error"></div></section>'
}
function draw(){
 if(!narrator.paused)silence()
 save()

 app.innerHTML=header()+(lobby?welcome():({board,event:eventPage,question:questionPage,bets:wager,results}[s.view])())
 window.screenChanged?.()
}
function popup(t){modal.innerHTML=tool('close','close','Закрыть')+t;if(!modal.open)modal.showModal();window.screenChanged?.()}
const defaults=(i,teams)=> (teams?'Команда ':'Игрок ')+(i+1)
const option=(key,n,text,selected)=>btn(key+':'+n,text,selected?'chosen':'','aria-pressed="'+selected+'"')
function welcome(){
 const {count,total,teams,rotate,names}=form
 const active=s.done.length>0||s.view!=='board'
 const turns=Math.floor(total/count)+(total%count?'–'+Math.ceil(total/count):'')
 const advice=count===2?'Для двоих удобно начать с 15 или 30 вопросов.':count<6?'3–5 — удобно играть каждому за себя.':'Для 6–8 лучше взять 60 вопросов и выбирать по очереди.'
 const canRename=active&&count===s.names.length&&s.view!=='results'&&form.teams===!!s.teams&&total===(s.total||60)&&rotate===!!s.rotate
 return `<div class="welcome">
 <div class="poster"><div class="tag">${icon('cup')} Домашняя викторина</div>
 <div class="pitch"><h1>Ну это<br>я знаю<span>!</span></h1>
 <p>Проверьте на деле. Кот уже сомневается.</p>
 <div class="facts"><div><b>12</b>тем</div><div><b>60</b>вопросов</div><div><b>1</b>суперфинал</div></div></div></div>
 <div class="config">
 <div class="line"><h2>Новая игра</h2><div class="switch">${option('mode',0,'Игроки',!teams)}${option('mode',1,'Команды',teams)}</div></div>
 <div><h3>Сколько ${teams?'команд':'игроков'}?</h3>
 <div class="choices">${Array.from({length:7},(_,i)=>option('count',i+2,i+2,count===i+2)).join('')}</div>
 <small>${advice}</small></div>
 <div class="names">${Array.from({length:count},(_,i)=>`<label>${avatar(i)}<input data-name="${i}" value="${esc(names[i]??'')}" placeholder="${defaults(i,teams)}" aria-label="${defaults(i,teams)}" maxlength="18" autocomplete="off"></label>`).join('')}</div>
 <div><h3>Вопросов до финала</h3><div class="choices lengths">${[15,30,60].map((n,i)=>option('length',n,'<b>'+n+'</b><small>'+['15–25','30–45','60–90'][i]+' мин</small>',n===total)).join('')}</div>
 <small>${total===60?'Все 12 тем, два раунда.':total===30?'6 случайных тем, один раунд.':'3 случайные темы, один раунд.'} Финал со ставками.</small></div>
 <div><h3 id="orderTitle">Кто выбирает следующий вопрос?</h3>
 <div class="choices order" role="group" aria-labelledby="orderTitle">
 ${option('order',0,'<b>Правильно ответивший</b><small>Кто угадал, тот и выбирает. Если никто не угадал, ход остаётся у того, кто выбирал.</small>',!rotate)}
 ${option('order',1,'<b>Все по очереди</b><small>Ход переходит по кругу после каждого вопроса, даже если никто не угадал.</small>',rotate)}
 </div><small>На обычные вопросы могут отвечать все.${rotate?' Выборов на '+(teams?'команду':'игрока')+' — '+turns+'.':''}</small></div>
 <div><div id="error" role="alert"></div>
 ${btn('begin',(active?'Начать новую игру':'Начать игру'),'primary launch')}
 ${active||form.returnable?'<div class="return">'+btn('back','Вернуться к игре')+(canRename?btn('rename','Сохранить имена'):'')+'</div>':''}</div>
 </div></div>`
}
document.addEventListener('input',e=>{
 if(lobby&&e.target.hasAttribute('data-name'))form.names[+e.target.dataset.name]=e.target.value
})
function customize(k,i){
 if(k==='back'){lobby=false;return draw()}
 if(k==='count'){
   form.count=i
   if(!form.manual)form.rotate=i>=6
 }
 if(k==='mode'){
   form.names=form.names.map((n,j)=>n===defaults(j,form.teams)?'':n)
   form.teams=!!i
 }
 if(k==='length')form.total=i
 if(k==='order'){form.rotate=!!i;form.manual=true}
 if(k==='begin'||k==='rename'){
   draft=Array.from({length:form.count},(_,j)=>form.names[j]?.trim()||defaults(j,form.teams))
   if(new Set(draft.map(n=>n.toLowerCase())).size!==draft.length)return error('Дайте участникам разные имена')
   if(k==='rename'){remember();s.names=draft;lobby=false;return draw()}
   if(s.done.length||s.view!=='board')return popup('<h2>Начать новую игру?</h2><p>Текущий счёт и пройденные вопросы сбросятся.</p>'+btn('close','Отмена')+btn('reset','Начать заново','primary'))
   return action('reset')
 }
 draw()
}
function error(t){document.querySelector('#error').textContent=t}
function action(a){
 const [k,v]=a.split(':'),i=Number(v)
 if(k==='host')return hostOptions()
 if(['newqr','allow','headset','unpair'].includes(k))return
 if(k==='listen')return listen()
 if(k==='test')return speak(true)
 if(k==='ready'&&tested){checked=true;modal.close();return}
 if(k==='disconnect'){checked=false;modal.close();return}
 if(k==='close')return modal.close()
 if(k==='full')return document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
 if(lobby&&['count','length','mode','order','begin','back','rename'].includes(k))return customize(k,i)
 if(k==='sound'){s.sound=!s.sound;beep(720);return draw()}
 if(k==='help')return popup('<h2>Как играть</h2><p>Выберите тему и цену. Ведущий читает вопрос, игроки отвечают вслух. Нажмите цифру игрока или его карточку. Первое нажатие останавливает таймер.</p><p>Ведущий может прослушать ответ в наушнике по клавише H (Р) или свериться с печатным ключом по номеру вопроса. Ведущий оценивает ответ. За ошибку списывается цена, другие могут перехватить вопрос. Следующий вопрос выбирает ответивший верно или следующий по очереди, в зависимости от настройки. Кнопка «Показать ответ» закрывает розыгрыш без дополнительных баллов.</p><p>Во втором раунде цены уже удвоены. Кот передаёт вопрос сопернику, аукцион — победителю торгов, ва-банк позволяет удвоить цену. В этих случаях пас равен ошибке. В дуэли оба пишут ответ, каждый получает или теряет цену.</p><p>В финале ставки вводят по очереди, ответы пишут на бумаге. Нулевая ставка допустима. Стрелка вверху отменяет действие. Пробел ставит таймер на паузу.</p>')
 if(k==='setup'){configure();form.returnable=true;return draw()}
 if(k==='reset'){const sound=s.sound;lobby=false;s=fresh(draft,form.total,form.rotate,form.teams);s.sound=sound;historyList=[];modal.close();return draw()}
 if(k==='undo'){if(historyList.length){let sound=s.sound;s=historyList.pop();s.sound=sound}return draw()}
 if(k==='final')return popup('<h2>Перейти к финалу?</h2><p>Сыграно '+s.done.length+' из '+(s.total||60)+'. Каждый игрок сделает ставку из накопленных баллов.</p>'+btn('close','Отмена')+btn('confirm','К ставкам','primary'))
 if(k==='auction'){
 let b=+document.querySelector('#bidder').value,val=+document.querySelector('#bid').value
 if(!Number.isInteger(val)||val<s.value||val>Math.max(s.value,s.scores[b]))return error('Введите целую ставку от '+s.value+' до '+Math.max(s.value,s.scores[b]))
 remember();s.team=[b];s.value=val;startQuestion();return draw()
 }
 if(k==='bet'){
 let val=document.querySelector('#bet').value||'0'
 if(!/^\d+$/.test(val)||+val>Math.max(0,s.scores[s.bets.length]))return error('Проверьте размер ставки')
 remember();s.bets.push(+val);return draw()
 }
 if(k==='pause'){if(s.time)s.running=!s.running;return draw()}
 if(k==='buzz'&&(s.view!=='question'||s.actor!=null||s.team.length||s.locked.includes(i)||s.reveal||i>=s.names.length||s.id===60))return
 remember()
 switch(k){
 case 'confirm':modal.close();s.view='bets';s.bets=[];break
 case 'last':s.id=60;s.team=[];startQuestion();break
 case 'round':s.round=i;break
 case 'board':s.turn=i;break
 case 'open':
 s.id=i;s.team=[];s.value=price(i);s.type=s.events[i];s.actor=null
 if(s.type){s.view='event';beep(360)}else startQuestion()
 break
 case 'pick':s.team=s.type==='cat'?[i]:[s.turn,i];if(s.type==='cat')s.stats[i][2]++;startQuestion();break
 case 'stake':s.team=[s.turn];s.value*=i;startQuestion();break
 case 'buzz':s.actor=i;s.running=false;beep(880);break
 case 'release':s.actor=null;s.running=s.time>0;break
 case 'yes':score(s.actor??s.team[0],s.value);beep(990);reveal();break
 case 'no':case 'pass':
 if(k==='no'||s.team.length){
 let p=s.actor??s.team[0];score(p,-s.value);beep(140);s.locked.push(p);s.actor=null
 if(!s.team.length&&s.locked.length<s.names.length){s.running=s.time>0;break}
 }
 reveal();break
 case 'reveal':reveal();break
 case 'mark':s.correct=s.correct.includes(i)?s.correct.filter(n=>n!==i):[...s.correct,i];break
 case 'finish':s.bets.forEach((v,j)=>score(j,s.correct.includes(j)?v:-v));s.view='results';beep(1100);break
 case 'settle':s.team.forEach(j=>score(j,s.correct.includes(j)?s.value:-s.value))
 case 'next':s.done.push(s.id);if(s.rotate)s.turn=(s.turn+1)%s.names.length;s.view='board';break
 }
 draw()
}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(b&&!b.disabled)action(b.dataset.a)})
document.addEventListener('keydown',e=>{
 if(lobby||modal.open||e.repeat||s.view!=='question'||s.reveal)return
 if(e.code==='KeyH'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();return listen()}
 if(/^[1-8]$/.test(e.key))action('buzz:'+(Number(e.key)-1))
 if(e.code==='Space'){e.preventDefault();action('pause')}
})
setInterval(()=>{
 if(!lobby&&s.view==='question'&&s.running&&!modal.open){
 s.time--;if(!s.time){s.running=false;beep(180);draw()}else{document.querySelector('#seconds').textContent=s.time;save()}
 }
},1000)
draw()

