import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFile,writeFile,rename} from 'node:fs/promises'
import {indexItems, rank, searchX} from './wire.mjs'
const target = 'docs/wire.json'
const now = Date.now()
const snapshots = process.env.SNAPSHOT_DIR
let previous = []
try { previous = JSON.parse(await readFile(target,'utf8')).items } catch {}
if (process.argv.includes('--previous-site')) {
  const repo = process.env.GITHUB_REPOSITORY
  if (repo && /^[\w.-]+\/[\w.-]+$/.test(repo)) {
    const [user, name] = repo.split('/')
    try {
      const response=await fetch('https://'+user+'.github.io/'+name+'/wire.json?t='+now,{signal:AbortSignal.timeout(12000)})
      if (response.ok) {
        const old = await response.json()
        if (Array.isArray(old.items)) previous=old.items
      }
    } catch { console.warn('Previous deployment unavailable. Using bundled edition.') }
  }
}
async function readIndex(name, file, url) {
  let html
  if (snapshots) html=await readFile(snapshots+'/'+file+'.html','utf8')
  else {
    const ua='Wirepress/1.0 (+https://github.com/adoshi25/the-wirepress)'
    if (process.env.HTTPS_PROXY && !process.env.GITHUB_ACTIONS) {
      // Support Macs where the system TLS trust store or proxy differs from Node's.
      const {stdout}=await promisify(execFile)('curl',['-q','-fsSL','--max-time','25','--user-agent',ua,url],{maxBuffer:4000000})
      html=stdout
    } else {
      const res=await fetch(url,{headers:{'User-Agent':ua},signal:AbortSignal.timeout(20000)})
      if (!res.ok) throw new Error(name+' HTTP '+res.status)
      html=await res.text()
    }
  }
  const items=indexItems(html,name)
  if (!items.length) throw new Error('No discussions from '+name)
  return items
}
const jobs = {
  Techmeme:readIndex('Techmeme','tech','https://www.techmeme.com/'),
  Mediagazer:readIndex('Mediagazer','media','https://mediagazer.com/')
}
if (snapshots) jobs.Archive=readIndex('Techmeme','prior','')
if (process.env.X_BEARER_TOKEN) jobs.X=searchX(process.env.X_BEARER_TOKEN,now)
const batches = await Promise.allSettled(Object.values(jobs))
const fresh=[], sources=[]
for (const [i,batch] of batches.entries()) {
  if (batch.status==='fulfilled') {
    sources.push(Object.keys(jobs)[i])
    fresh.push(...batch.value)
  } else console.warn(Object.keys(jobs)[i],batch.reason.message)
}
if (!rank(fresh,now).length) throw new Error('No recent data. Preserving previous edition.')
// Refresh known story links, expire stale entries, and keep items that rolled off the front page.
const seen=new Set(fresh.filter(i=>i.source!=='X').map(i=>i.key))
const retained=previous.filter(i=>!seen.has(i.key) && (i.source!=='X' || sources.includes('X')))
const items=rank([...fresh.filter(i=>i.source!=='X'),...retained,...fresh.filter(i=>i.source==='X')],now).slice(0,400)
await writeFile(target+'.tmp', JSON.stringify({checked:now,sources,items})+'\n')
await rename(target+'.tmp',target)
console.log(items.length,'stories,',new Set(items.flatMap(i=>i.posts.map(p=>p.id))).size,'distinct X posts via',sources.join(', '))
