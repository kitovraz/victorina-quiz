import {server} from './server.js'
import {once} from 'node:events'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
test('QR invitation',()=>{
const make=runInNewContext(readFileSync('public/qr.js','utf8')+';makeQR')
assert.match(make('https://victorina-quiz.onrender.com/phone#'+crypto.randomUUID()),/<svg/)
})
test('anonymous game, pairing, isolated screens, command, disconnect',async t=>{

server.listen(0,'127.0.0.1')
await once(server,'listening')
t.after(()=>server.close())
const base='http://127.0.0.1:'+server.address().port,screen=crypto.randomUUID()
const health=await fetch(base+'/health',{method:'HEAD'})
assert.equal(health.status,200)
assert.equal(health.headers.get('x-quiz-revision'),process.env.RENDER_GIT_COMMIT||null)
for(const p of ['/','/phone','/qr.js','/images/0.webp','/voice/1.wav']){
let r=await fetch(base+p);assert.equal(r.status,200,p)
assert.match(r.headers.get('cache-control'),/no-cache|no-store/)
await r.arrayBuffer()}
async function post(p,b){let r=await fetch(base+'/quiz-api/'+p,{method:'POST',headers:{'content-type':'application/json',origin:base},body:JSON.stringify(b)});if(!r.ok)throw Error(p+' '+r.status+' '+(await r.text()).slice(0,120));return r.json()}
let {invite}=await post('invite',{screen})
try{
let {token,code}=await post('join',{invite})
assert.deepEqual(await post('current',{token}),{code})
assert.deepEqual(await post('status',{screen:crypto.randomUUID()}),{})
assert((await post('allow',{screen,code})).paired)
await post('sync',{screen,state:{rev:'r',view:'board'}})
assert.equal((await post('current',{token})).state.rev,'r')
let result=post('command',{token,action:'open:1',rev:'r'}).catch(e=>({error:e.message}))
for(let i=0;i<10;i++){await new Promise(r=>setTimeout(r,200));let {command}=await post('sync',{screen});if(command){assert.equal(command.action,'open:1');await post('sync',{screen,ack:{id:command.id},state:{rev:'r2',view:'question'}});break}}
assert.equal((await result).state.rev,'r2')
await post('stop',{screen})
await assert.rejects(post('current',{token}),/403/)
}finally{await post('stop',{screen})}

})
