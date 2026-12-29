import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {DatabaseSync} from 'node:sqlite'
import {relay} from './relay.js'

const sql = new DatabaseSync(':memory:')
sql.exec(readFileSync(new URL('./schema.sql', import.meta.url),'utf8'))
const db = {
  prepare(statement) {
    const q=sql.prepare(statement)
    return {bind:(...args)=>({first:()=>q.get(...args),run:()=>q.run(...args)})}
  },
  batch(queries){for(const query of queries)query.run()}
}
setInterval(()=>sql.prepare('DELETE FROM rooms WHERE expires<=?').run(Date.now()),60000).unref()
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',wav:'audio/wav',webp:'image/webp',txt:'text/plain'}
const aliases=new Map([['/','/index.html'],['/phone','/phone.html']])
export const server=createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  const fail=status=>res.writeHead(status).end()
  try {
    const path=req.url.split('?')[0]
    if(['GET','HEAD'].includes(req.method)){
      if(path==='/health'){
        if(process.env.RENDER_GIT_COMMIT)res.setHeader('X-Quiz-Revision',process.env.RENDER_GIT_COMMIT)
        return res.end('ok')
      }
      const file=aliases.get(path)||path
      if(!/^\/(index\.html|phone\.html|key\.html|style\.css|qr-license\.txt|(game|bridge|pack|phone|qr|print)\.js|images\/\d+\.webp|voice\/(test|\d+)\.wav)$/.test(file))return fail(404)
      const data=await readFile(new URL('./public'+file,import.meta.url))
      if(/\.(webp|wav)$/.test(file))res.setHeader('Cache-Control','public,no-cache')
      return res.writeHead(200,{'Content-Type':types[file.split('.').pop()],'Content-Length':data.length}).end(data)
    }
    if(req.method!=='POST'||!path.startsWith('/quiz-api/'))return fail(404)
    const origin=req.headers.origin
    if(!origin||new URL(origin).host!==req.headers.host||!/^https?:/.test(origin))return fail(403)
    let body=''
    req.setEncoding('utf8')
    for await(const part of req){body+=part;if(body.length>16000)return fail(413)}
    const reply=await relay(new Request(origin+path,{method:'POST',headers:{'content-type':req.headers['content-type']||''},body}),db)
    res.writeHead(reply.status,Object.fromEntries(reply.headers)).end(await reply.text())
  }catch(e){fail(e.code==='ENOENT'?404:400)}
})
if(import.meta.main)server.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('Quiz online'))

