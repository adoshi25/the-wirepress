import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFile,writeFile,rename} from 'node:fs/promises'
import {searchX, trendsX} from './wire.mjs'
import {assemble,collector,discover,measure,previousX} from './engagement.mjs'
import {selectWire} from '../docs/ranking.js'
const target = 'docs/wire.json'
const now = Date.now()
const token=process.env.X_BEARER_TOKEN
let priorWire={items:[]}
try { priorWire=JSON.parse(await readFile(target,'utf8')) } catch {}
if (process.argv.includes('--previous-site')) {
  const repo = process.env.GITHUB_REPOSITORY
  if (repo && /^[\w.-]+\/[\w.-]+$/.test(repo)) {
    const [user, name] = repo.split('/')
    try {
      const response=await fetch('https://'+user+'.github.io/'+name+'/wire.json?t='+now,{signal:AbortSignal.timeout(12000)})
      if (response.ok) {
        const old = await response.json()
        if (Array.isArray(old.items) && previousX(old.items,now).length) priorWire=old
      }
    } catch { console.warn('Previous deployment unavailable. Using bundled edition.') }
  }
}
const ua='Wirepress/1.0 (+https://github.com/adoshi25/the-wirepress)'
async function get(url,seconds=8) {
  if (process.env.HTTPS_PROXY && !process.env.GITHUB_ACTIONS) {
    const {stdout}=await promisify(execFile)('curl',['-q','-sS','--max-time',String(seconds),'--user-agent',ua,'-w','\n%{http_code}',url],{maxBuffer:5000000})
    const status=Number(stdout.slice(-3))
    if (status!==200) throw Object.assign(Error('HTTP '+status),{status})
    return stdout.slice(0,-4)
  }
  const res=await fetch(url,{headers:{'User-Agent':ua},signal:AbortSignal.timeout(seconds*1000),redirect:'error'})
  if (!res.ok) throw Object.assign(Error('HTTP '+res.status),{status:res.status})
  return res.text()
}
const prior=previousX(priorWire.items,now)
let fresh=[], updates=new Map(), discovery
if (token) {
  let trends=[]
  if (!process.env.X_QUERY) {
    try { trends=await trendsX(token) }
    catch { console.warn('X trends unavailable. Using X recent search alone.') }
  }
  fresh=await searchX(token,now,fetch,trends)
  discovery=trends.length?'X trends and recent search':'X recent search'
} else {
  const batch=collector(async url=>JSON.parse(await get(url)))
  fresh=await discover(batch,now)
  updates=await measure(prior,fresh,batch,now)
  discovery=fresh.length?'Public X timelines via FxEmbed':'Existing X posts only · timeline discovery delayed'
}
const retained=token ? prior.filter(i=>i.posts.every(p=>p.via==='X API')) : prior
const items=selectWire(assemble(fresh,retained,now,updates))
if (!items.length) throw Error('No X posts in the past 48 hours. Preserving the previous deployment.')
const sources=[...new Set(items.flatMap(i=>i.posts.map(p=>p.via)))]
const lastDiscovery=fresh.length ? now : priorWire.lastDiscovery || priorWire.checked
const checked=fresh.length || updates.size ? now : Math.max(...items.flatMap(i=>i.posts.map(p=>p.sampled)))
await writeFile(target+'.tmp',JSON.stringify({checked,lastDiscovery,discovery,sources,items})+'\n')
await rename(target+'.tmp',target)
console.log(discovery, fresh.length,'results,',updates.size,'rechecked')
console.log(items.length,'stories,',items.filter(i=>i.viewed).length,'with views,',items.filter(i=>i.compared).length,'with repeat measurements')
