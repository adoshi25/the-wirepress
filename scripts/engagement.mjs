import {setTimeout as sleep} from 'node:timers/promises'
import {base,feeds,feedItems,fxPost,timeline} from '../docs/feeds.js'
import {hour,observation} from '../docs/ranking.js'
import {rank} from './wire.mjs'

// Fixed request budget, limited concurrency and a hard deadline. Respect throttling.
export function collector(read, deadline=Date.now()+75000) {
  let stopped=false, failures=0
  return async function batch(list, url, accept) {
    let index=0
    async function worker() {
      while (!stopped && index < list.length && Date.now() < deadline) {
        const key=list[index++]
        try {
          const data=await read(url(key))
          if (data?.code===429) stopped=true
          else if (data?.code===200) accept(key,data)
          else failures++
        } catch (error) {
          if (error.status===429) stopped=true
          failures++
        }
        await sleep(400)
      }
    }
    await Promise.all(Array.from({length:4},worker))
    if (stopped || failures) console.warn('FxEmbed partial coverage:',failures,'failed requests',stopped?'(throttled)':'')
  }
}

export async function discover(batch,now) {
  // The media and standard timelines can be available independently.
  const results=new Map()
  const tasks=feeds.flatMap(handle=>['media','statuses'].map(kind=>({handle,kind})))
  await batch(tasks,({handle,kind})=>timeline(handle,kind),(task,data)=>{
    results.set(task,feedItems(data,task.handle,now))
  })
  return tasks.flatMap(task=>results.get(task)||[])
}

// Only posts discovered from X itself can carry forward into a new wire.
export function previousX(items,now) {
  const previous=rank(items.filter(i=>/^x-\d{17,20}$/.test(i.key) &&
    i.posts.every(p=>['FxEmbed','X API'].includes(p.via))),now)
  // Older snapshots carry generated media labels for up to 48 hours.
  for (const item of previous) {
    item.title=item.title.replace(/^(?:Photo|Video|Post)(?: · | by (?=@\w+$))/, '')
  }
  return previous
}

export async function measure(previous,fresh,batch,now) {
  const seen=new Set(fresh.flatMap(i=>i.posts.map(p=>p.id)))
  const due=previous.flatMap(i=>i.posts).filter(p=>!seen.has(p.id) && p.via==='FxEmbed' && now-p.sampled>=hour/6)
  const queue=[...new Set([...due.slice(0,20),...due.sort((a,b)=>a.sampled-b.sampled)])].slice(0,80)
  const updates=new Map()
  await batch(queue,p=>base+'status/'+p.id,(p,data)=>{
    const hit=fxPost(data.status,now)
    if (hit && hit.id===p.id && hit.user.toLowerCase()===p.user.toLowerCase()) updates.set(p.id,hit)
  })
  return updates
}

export function assemble(fresh,previous,now,updates=new Map()) {
  const known=previousX(previous,now)
  const prior=new Map(known.flatMap(i=>i.posts.map(p=>[p.id,p])))
  const readings=new Map(updates)
  for (const item of fresh) for (const p of item.posts) readings.set(p.id,p)
  const groups=rank([...known,...fresh],now)
  return rank(groups.map(i=>({...i,posts:i.posts.map(p=>{
    const next=readings.get(p.id)
    return next ? observation(prior.get(p.id),next) : p
  })})),now)
}
