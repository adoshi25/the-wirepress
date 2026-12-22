// One ranking implementation for the published wire, browser and newsroom.
export const hour = 3600000
export const validNumber = n => Number.isSafeInteger(n) && n >= 0
export const validCounts = c => Array.isArray(c) && c.length === 4 && c.every(validNumber)
const total = c => c.reduce((sum,n) => sum+n,0)
const weight = ([likes,reposts,quotes,replies]) => likes+3*reposts+3*quotes+2*replies

// Compare the same post from the same provider. Keep a baseline through frequent polls.
export function observation(post,reading) {
  const {user,id,when,via,sampled,views,counts} = reading
  const next = {user,id,when,via,sampled}
  if (validNumber(views)) next.views=views
  if (validCounts(counts)) next.counts=counts
  if (post?.id===id && post.via===via && post.sampled<=sampled) {
    const last={at:post.sampled,views:post.views,counts:post.counts}
    const base=sampled-post.sampled>=hour/6 ? last : post.prior || last
    if (base.at>=when && sampled-base.at<=6*hour) next.prior=base
  }
  return next
}

export function summarize(item,now,hours=48) {
  const posts=item.posts.filter(p=>p.when>now-hours*hour && p.when<=now).sort((a,b)=>b.when-a.when)
  if (!posts.length) return
  const accounts=new Set(posts.map(p=>p.user.toLowerCase())).size
  let score=0, measured=0, interactions=0, compared=0, pace=0, sampled=0, views=0, viewed=0
  for (const {when,counts,views:n,prior,sampled:at} of posts) {
    sampled=Math.max(sampled,at||0)
    const elapsed=(at-prior?.at)/hour
    const recent=elapsed>=1/6 && elapsed<=6 && at<=now && now-at<=hour && prior.at>=when
    if (validNumber(n)) {
      views+=n
      viewed++
      if (recent && validNumber(prior.views)) {
        compared++
        pace+=Math.max(0,n-prior.views)/elapsed
      }
    }
    if (!validCounts(counts)) continue
    measured++
    interactions+=total(counts)
    score+=weight(counts)/Math.pow(2+(now-when)/hour,0.72)
    if (recent && validCounts(prior.counts))
      score+=Math.max(0,weight(counts)-weight(prior.counts))/Math.max(0.5,elapsed)
  }
  return {...item,posts,latest:posts[0].when,accounts,measured,interactions,sampled,
    views:viewed?views:null,viewed,viewRate:compared?Math.round(pace):null,compared,score:Math.round(score*100)/100}
}
export const byDiscussion=(a,b)=>b.accounts-a.accounts || b.latest-a.latest
export const byViral=(a,b)=>b.score-a.score || byDiscussion(a,b)
export const byViews=(a,b)=>(b.views??-1)-(a.views??-1) || byViral(a,b)
export const mostViewed=items=>items.filter(i=>i.viewed).sort(byViews)
export const viral=items=>items.filter(i=>i.measured && i.interactions>0).sort(byViral)
export const rising=items=>items.filter(i=>i.viewRate>0).sort((a,b)=>b.viewRate-a.viewRate||byViews(a,b))

export function selectWire(items,limit=400) {
  const byReach=[...items].sort(byViews)
  if (items.length<=limit) return byReach
  const reserve=Math.floor(limit/5)
  const recent=[...items].sort((a,b)=>b.latest-a.latest).slice(0,reserve)
  return [...new Set([...recent,...viral(items).slice(0,reserve),...byReach])].slice(0,limit).sort(byViews)
}
