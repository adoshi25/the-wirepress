import {cleanUrl,posted,topics} from '../docs/links.js'
import {byViews,hour,observation,summarize} from '../docs/ranking.js'
export {cleanUrl,posted}
export const windowMs=48*hour

// Use article titles or topic metadata for link labels. Never mirror post text.
export function xItems(response,now=Date.now(),trends=[]) {
  const authors=new Map((response.includes?.users||[]).filter(u=>!u.protected).map(u=>[u.id,u.username]))
  const items=[]
  for (const p of response.data||[]) {
    const user=authors.get(p.author_id)
    const when=posted(p.id)
    if (typeof p.id!=='string' || !/^\w{1,15}$/.test(user||'') || !(when<=now && when>now-windowMs) ||
        p.possibly_sensitive || p.referenced_tweets?.some(t=>['retweeted','replied_to'].includes(t.type))) continue
    const native=p.article?.title || (typeof p.article_title==='string' && p.article_title)
    const link=p.entities?.urls?.find(l=>{
      const u=cleanUrl(l.unwound_url||l.expanded_url)
      return u && !/(^|\.)(twitter\.com|x\.com|t\.co)$/i.test(new URL(u).hostname)
    })
    const url=!native && link ? cleanUrl(link.unwound_url||link.expanded_url) : 'https://x.com/'+user+'/status/'+p.id
    const topic=trends.find(t=>p.text?.toLowerCase().includes(t.toLowerCase())) ||
      p.entities?.annotations?.[0]?.normalized_text || p.entities?.hashtags?.[0]?.tag || topics(p.text)
    const label=native || link?.title || (topic ? topic+' · @'+user : link ? new URL(url).hostname+' · @'+user : 'Post by @'+user)
    if (typeof label!=='string') continue
    const title=label.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim().slice(0,130)
    const m=p.public_metrics||{}
    const counts=['like_count','retweet_count','quote_count','reply_count'].map(k=>m[k])
    const post=observation(null,{id:p.id,user,when,counts,views:m.impression_count,via:'X API',sampled:now})
    items.push({key:'x-'+p.id,url,source:'@'+user,title,posts:[post]})
  }
  return items
}

// A post may recur across queries, pages and provider snapshots. Count its views once.
export function rank(groups,now=Date.now()) {
  const merged=new Map(), seen=new Map()
  for (const item of groups) {
    const url=cleanUrl(item.url)
    if (!url || !item.title || !Array.isArray(item.posts)) continue
    for (const p of item.posts) {
      const when=posted(p.id)
      if (!(when<=now && when>now-windowMs) || !/^\w{1,15}$/.test(p.user||'')) continue
      const group=seen.get(p.id) || merged.get(url) ||
        {key:item.key,title:item.title,url,source:item.source,posts:new Map()}
      const old=group.posts.get(p.id)
      if (!old || (p.sampled||0)>=(old.sampled||0)) group.posts.set(p.id,{...p,when})
      merged.set(group.url,group)
      seen.set(p.id,group)
    }
  }
  return [...merged.values()].map(g=>summarize({...g,posts:[...g.posts.values()]},now)).sort(byViews)
}

export const fields={
  'post.fields':'created_at,public_metrics,entities,article,article_title,possibly_sensitive,author_id,referenced_tweets',
  'user.fields':'username,protected',expansions:'author_id'
}
async function request(url,token,api) {
  const res=await api(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000),redirect:'error'})
  if (!res.ok) throw Error('X API HTTP '+res.status)
  const json=await res.json()
  if (!json.data && json.errors?.length) throw Error('X returned an error')
  return json
}

export async function trendsX(token,api=fetch) {
  const data=await request('https://api.x.com/2/trends/by/woeid/1?max_trends=30&trend.fields=trend_name',token,api)
  return [...new Set((data.data||[]).map(t=>t.trend_name)
    .filter(t=>typeof t==='string' && /^[#＃]?[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'’-]{1,42}$/u.test(t)))]
}

export async function searchX(token,now,api=fetch,trends=[]) {
  const terms=['news','breaking','research','launch','"x.com/i/article"']
  for (const topic of trends) {
    if (terms.join(' OR ').length+topic.length>440) break
    terms.push('"'+topic+'"')
  }
  const query=process.env.X_QUERY || '('+terms.join(' OR ')+') -is:retweet -is:reply'
  const limit=Math.min(10,Math.max(1,Math.floor(Number(process.env.X_PAGES)||1)))
  const results=[]
  let next
  for (let page=0;page<limit;page++) {
    const params=new URLSearchParams({...fields,query,sort_order:'relevancy',max_results:'100',
      start_time:new Date(now-windowMs).toISOString(),end_time:new Date(now-30000).toISOString()})
    if (next) params.set('next_token',next)
    const json=await request('https://api.x.com/2/tweets/search/recent?'+params,token,api)
    results.push(...xItems(json,now,trends))
    next=json.meta?.next_token
    if (!next) break
  }
  return results
}
