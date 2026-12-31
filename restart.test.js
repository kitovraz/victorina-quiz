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
function client(api){
 const nodes={}
 const node=id=>nodes[id]??={dataset:{},addEventListener(){},close(){this.open=false},
  querySelectorAll(){return Array.from(this.innerHTML.matchAll(/data-a="([^"]+)"/g),m=>({dataset:{a:m[1]}}))}}
 const storage=()=>({getItem(k){return this[k]??null},setItem(k,v){this[k]=v},removeItem(k){delete this[k]}})
 const context=createContext({fetch:api,AbortController,AbortSignal,crypto,structuredClone,navigator:{},Audio:class{paused=true},
  setInterval(){},setTimeout(){},clearTimeout(){},clearInterval(){},addEventListener(){},scrollTo(){},
  sessionStorage:storage(),localStorage:storage(),location:{hash:''},history:{replaceState(){}},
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
 const pc=client(api),phone=client(api)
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
 await host.stop()
 host=await start()
 await phone.run('update()')
 assert.match(phone.node('remote').innerHTML,/автоматически/)
 await pc.run('syncPhone()')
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
})
