import {cleanUrl} from './wire.mjs'
import {byViews,rising,viral} from '../docs/ranking.js'

export function shortlist(items,stories) {
  const keys=new Set(stories.flatMap(s=>s.keys))
  const urls=new Set(stories.flatMap(s=>s.sources.map(([,url])=>cleanUrl(url))))
  const ids=new Set(stories.flatMap(s=>s.posts.map(url=>url.split('/').at(-1))))
  const titles=new Set()
  return [...items].sort(byViews).filter(item=>{
    const title=item.title===item.source ? '' : item.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
    if (!/^x-\d+$/.test(item.key) || keys.has(item.key) || urls.has(item.url) ||
      titles.has(title) || item.posts.some(p=>ids.has(p.id))) return false
    if (title) titles.add(title)
    for (const p of item.posts) ids.add(p.id)
    return true
  })
}
export function selectionSignal(item,checked) {
  const {accounts,interactions,measured,views,viewed,viewRate,sampled}=item
  return {checked,accounts,posts:item.posts.length,measured,views,viewed,viewRate,sampled,
    ...(measured?{interactions}:{}),providers:[...new Set(item.posts.map(p=>p.via).filter(Boolean))]}
}
export function newsList(queue,raw) {
  const tips=queue.slice(0,20).map(i=>({key:i.key,title:i.title,url:i.url,score:i.score,
    ...selectionSignal(i,raw.checked),latest:new Date(i.latest).toISOString()}))
  const top=items=>items.slice(0,5).map(({key,title,url,views,viewRate,interactions})=>({key,title,url,views,viewRate,interactions}))
  return {checked:new Date(raw.checked).toISOString(),sources:raw.sources,discovery:raw.discovery,
    mostViewed:tips.filter(i=>i.viewed),rising:top(rising(queue)),viral:top(viral(queue))}
}
