// Run on a persistent host with a preconfigured X filtered-stream rule.
import {readFile,writeFile,rename} from 'node:fs/promises'
import {setTimeout as sleep} from 'node:timers/promises'
import {selectWire} from '../docs/ranking.js'
import {assemble,previousX} from './engagement.mjs'
import {fields,xItems} from './wire.mjs'
import {Readable} from 'node:stream'
import {createInterface} from 'node:readline'
const token=process.env.X_BEARER_TOKEN
if (!token) throw Error('Set X_BEARER_TOKEN on the server before running the stream.')
const headers={Authorization:'Bearer '+token}
const endpoint='https://api.x.com/2/tweets/search/stream'
const rules=await fetch(endpoint+'/rules',{headers,redirect:'error',signal:AbortSignal.timeout(15000)})
if(!rules.ok || !(await rules.json()).data?.length) throw Error('An accessible X filtered stream with at least one existing rule is required.')
const path='docs/wire.json'
let wire=JSON.parse(await readFile(path,'utf8'))
wire.items=previousX(wire.items,Date.now()).filter(i=>i.posts.every(p=>p.via==='X API'))
let delay=2000
for (;;) {
  let timer
  try {
    const controller=new AbortController()
    const deadline=()=>{clearTimeout(timer);timer=setTimeout(()=>controller.abort(),45000)}
    deadline()
    const result=await fetch(endpoint+'?'+new URLSearchParams(fields),{headers,redirect:'error',signal:controller.signal})
    if(!result.ok){
      if([400,401,403].includes(result.status)) {console.error('Check X stream access and fields',result.status);process.exit(1)}
      if(result.status===429)delay=Math.max(delay,60000)
      throw Error('Stream HTTP '+result.status)
    }
    const lines=createInterface({input:Readable.fromWeb(result.body),crlfDelay:Infinity})
    let pending=[]
    for await(const line of lines){
      deadline()
      if(line.trim()){
        const msg=JSON.parse(line)
        if(msg.data)pending.push(...xItems({...msg,data:[msg.data]}))
      }
      const now=Date.now()
      if(now-wire.checked<(pending.length?3000:60000))continue
      const items=selectWire(assemble(pending,wire.items,now))
      wire={checked:now,items,sources:['X API','X stream'],discovery:'X filtered stream'}
      pending=[]
      await writeFile(path+'.tmp',JSON.stringify(wire))
      await rename(path+'.tmp',path)
      delay=2000
    }
  } catch(e) { console.warn('Stream interrupted:',e.message) }
  finally {clearTimeout(timer)}
  await sleep(delay)
  delay=Math.min(300000,delay*2)
}
