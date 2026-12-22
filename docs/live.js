import {base,feeds,timeline,fxPost,feedItems} from './feeds.js'
import {hour,observation,mostViewed} from './ranking.js'

// Keep the reader's extra observations in memory and the publication timestamp intact.
export function liveOverlay(items,live,now) {
  const byUrl=new Map(), ids=new Set()
  for (const item of items) {
    const posts=item.posts.map(p=>{
      ids.add(p.id)
      const newer=live.posts.get(p.id)
      return newer && newer.sampled>(p.sampled||0) ? newer : p
    })
    byUrl.set(item.url,{...item,posts})
  }
  for (const item of live.articles.values()) {
    const post=live.posts.get(item.posts[0].id)
    if (!post || ids.has(post.id) || post.when <= now-48*hour) continue
    ids.add(post.id)
    if (byUrl.has(item.url)) byUrl.get(item.url).posts.push(post)
    else byUrl.set(item.url,{...item,posts:[post]})
  }
  return [...byUrl.values()]
}

export function startLive(getItems,changed) {
  let timer,controller,stop=false,step=0,failures=0
  const state={posts:new Map(),articles:new Map(),status:'Checking FxEmbed…',stop(){
    stop=true
    clearTimeout(timer)
    controller?.abort()
  }}
  function accept(p,prev) {
    const known=state.posts.get(p.id)
    const old=known && known.sampled>(prev?.sampled||0) ? known : prev
    state.posts.set(p.id,old ? observation(old,p) : p)
  }
  async function tick() {
    if (stop) return
    if (document.hidden) {timer=setTimeout(tick,10000);return}
    const items=getItems()
    const top=mostViewed(items).slice(0,12).map(i=>i.posts.filter(p=>p.views!=null)
      .sort((a,b)=>b.views-a.views)[0]).filter(Boolean)
    const index=Math.floor(step/2)
    const post=step%2===0 && top.length ? top[index%top.length] : null
    const handle=feeds[index%feeds.length]
    step++
    controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),8000)
    let delay=8000
    try {
      const res=await fetch(post ? base+'status/'+post.id : timeline(handle,Math.floor(index/feeds.length)%2?'statuses':'media'),{
        credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal
      })
      if (res.status===429) delay=90000
      if (!res.ok) throw Error()
      const data=await res.json(), now=Date.now()
      if (data.code!==200) throw Error()
      if (post) {
        const hit=fxPost(data.status,now)
        if (!hit || post.id!==hit.id || post.user.toLowerCase()!==hit.user.toLowerCase()) throw Error()
        accept(hit,post)
      } else {
        const byId=new Map(items.flatMap(i=>i.posts.map(p=>[p.id,p])))
        for (const item of feedItems(data,handle,now)) {
          const p=item.posts[0]
          accept(p,byId.get(p.id))
          state.articles.set(p.id,item)
        }
      }
      for (const [id,p] of state.posts) if (now-p.when>=48*hour) {
        state.posts.delete(id)
        state.articles.delete(id)
      }
      failures=0
      state.status='FxEmbed · '+state.posts.size+(state.posts.size===1?' post':' posts')+' checked in this tab'
    } catch {
      if (++failures>=3) {
        state.status='Live checks delayed. Retrying in a minute.'
        delay=Math.max(60000,delay)
      }
    } finally {clearTimeout(timeout)}
    if (!stop) {
      changed()
      timer=setTimeout(tick,delay)
    }
  }
  tick()
  return state
}
