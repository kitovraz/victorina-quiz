import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'

async function start(){
 const child=spawn(process.execPath,['--input-type=module','-e',
  "import {server} from './server.js';server.listen(0,'127.0.0.1',()=>console.log(server.address().port))"],
  {stdio:['ignore','pipe','inherit']})
 const [data]=await once(child.stdout,'data')
 return {base:'http://127.0.0.1:'+String(data).trim(),stop:async()=>{
  const done=once(child,'exit')
  child.kill()
  await done
 }}
}
function client(api,persistentStorage){
 const nodes={}
 const node=id=>nodes[id]??={dataset:{},addEventListener(){},close(){this.open=false},
  querySelectorAll(){return Array.from(this.innerHTML.matchAll(/data-a="([^"]+)"/g),m=>({dataset:{a:m[1]}}))}}
 const storage=()=>({getItem(k){return this[k]??null},setItem(k,v){this[k]=v},removeItem(k){delete this[k]}})
 const context=createContext({fetch:api,AbortController,AbortSignal,crypto,structuredClone,navigator:{},Audio:class{paused=true},
  setInterval(){},setTimeout(){},clearTimeout(){},clearInterval(){},addEventListener(){},scrollTo(){},
  sessionStorage:storage(),localStorage:persistentStorage||storage(),location:{hash:''},history:{replaceState(){}},
  document:{querySelector:node,getElementById:node,addEventListener(){}}})
 const run=code=>runInContext(code,context)
 run('window=globalThis')
 return {run,node,load:file=>run(readFileSync('public/'+file+'.js','utf8'))}
}
async function waitFor(fn){
 for(let i=0;i<150;i++){if(fn())return;await delay(15)}
 assert.fail('Timed out waiting for client')
}
test('real restart preserves the question, scores and confirmed remote', {timeout:20000},async t=>{
 let host=await start()
 t.after(()=>host.stop())
 const api=(path,opts)=>fetch(host.base+path,{...opts,headers:{...opts.headers,origin:host.base}})
 let pc=client(api),phone=client(api)
 for(const file of ['pack','game','bridge'])pc.load(file)
 assert.match(pc.node('#app').innerHTML,/Кто выбирает следующий вопрос/)
 pc.run("action('begin');s.events={};action('open:3');action('buzz:1');action('yes');action('next');action('open:4');action('buzz:0')")
 const before=pc.run('JSON.stringify(s)')
 const {invite}=await pc.run("desktopPost('invite')")
 phone.run("location.hash='#"+invite+"'")
 phone.load('phone')
 await waitFor(()=>phone.run('!reading'))
 const {code}=await pc.run("desktopPost('status')")
 assert.equal(phone.run('model'),null)
 await pc.run("pairing('allow',{code:'"+code+"'})")
 await waitFor(()=>pc.run('!sending'))
 await phone.run('update()')
 assert.equal(phone.run('model.scores[1]'),400)
 assert.equal(phone.run('model.actor'),0)
 const answer=phone.run('model.answer')
 assert.ok(answer)
 const pcStore=pc.run('localStorage'),phoneStore=phone.run('localStorage')
 const reopenPC=async()=>{
  pc=client(api,pcStore)
  for(const file of ['pack','game','bridge'])pc.load(file)
  await waitFor(()=>pc.run('!sending'))
  assert.equal(pc.run('JSON.stringify(s)'),before)
  assert.equal(pc.run('lobby'),false)
 }
 const reopenPhone=async()=>{
  phone=client(api,phoneStore)
  phone.load('phone')
  await waitFor(()=>phone.run('!reading'))
 }
 // New tabs retain only local storage, never the invitation or session storage.
 await reopenPhone()
 assert.equal(phone.run('model.answer'),answer)
 const home=client(api,phoneStore)
 for(const file of ['pack','game'])home.load(file)
 assert.match(home.node('#app').innerHTML,/href="\/phone"/)
 await reopenPC()
 await phone.run('update()')
 assert.equal(phone.run('model.actor'),0)
 await host.stop()
 host=await start()
 await reopenPhone()
 assert.match(phone.node('remote').innerHTML,/автоматически/)
 await reopenPC()
 await phone.run('update()')
 assert.equal(pc.run('JSON.stringify(s)'),before)
 assert.equal(phone.run('model.answer'),answer)
 assert.equal(phone.run('model.scores[1]'),400)
 assert.equal(phone.run('model.played'),1)
 const command=phone.run("request('command',{token,action:'yes',rev:model.rev})")
 for(let i=0;i<50&&!pc.run('s.reveal');i++){await delay(20);await pc.run('syncPhone()')}
 assert.equal((await command).state.scores[0],500)
 await waitFor(()=>pc.run('!sending'))
 await pc.run("pairing('stop')")
 await phone.run('update()')
 assert.equal(phone.run('token'),null)
 assert.equal(pc.run('link'),null)
 await reopenPhone()
 assert.equal(phone.run('token'),null)
 assert.equal(pcStore.getItem('quizDisplay'),null)
 assert.equal(phoneStore.getItem('quizRemote'),null)
})

test('closing the very first board keeps the game and score',()=>{
 const first=client()
 for(const file of ['pack','game'])first.load(file)
 first.run("action('begin');s.scores[0]=300;draw()")
 const second=client(null,first.run('localStorage'))
 for(const file of ['pack','game'])second.load(file)
 assert.equal(second.run('lobby'),false)
 assert.equal(second.run('s.scores[0]'),300)
})

test('expired pairing is forgotten without deleting the game',async()=>{
 const first=client()
 for(const file of ['pack','game'])first.load(file)
 first.run("action('begin');s.scores[0]=700;draw()")
 const store=first.run('localStorage')
 const stale={until:Date.now()-1,token:crypto.randomUUID(),boot:crypto.randomUUID()}
 store.setItem('quizDisplay',JSON.stringify({until:stale.until,screen:crypto.randomUUID(),link:stale}))
 store.setItem('quizRemote',JSON.stringify(stale))
 const pc=client(null,store)
 for(const file of ['pack','game','bridge'])pc.load(file)
 assert.equal(pc.run('link'),null)
 assert.equal(pc.run('s.scores[0]'),700)
 assert.doesNotMatch(pc.node('#app').innerHTML,/href="\/phone"/)
 const phone=client(null,store)
 phone.load('phone')
 assert.equal(phone.run('token'),null)
})
