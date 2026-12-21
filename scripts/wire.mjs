// The wire only stores links, compact topic labels, timestamps and aggregate counts.
export const windowMs = 48 * 3600000
const entities = {amp:'&',quot:'"',apos:"'",nbsp:' ',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”',ndash:'–',mdash:'—',hellip:'…',euro:'€',pound:'£',lt:'<',gt:'>'}
function plain(str) {
  return str.replace(/<[^>]*>/g, '').replace(/&(#\d+|\w+);/g, (_,name) =>
    name[0] === '#' ? String.fromCharCode(+name.slice(1)) : entities[name] || ' '
  ).replace(/\s+/g,' ').trim()
}
export function cleanUrl(input) {
  try {
    const u = new URL(input)
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || !u.hostname.includes('.') || u.port) return
    u.hash=''
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref$|smid|unlocked_article_code|st$|token|auth|access[-_]?token$|sharetype$)/i.test(key)) u.searchParams.delete(key)
    }
    u.searchParams.sort()
    return u.href
  } catch { return }
}
export function posted(id) {
  if (!/^\d{17,20}$/.test(id)) return NaN
  return Number((BigInt(id) >> 22n) + 1288834974657n)
}
export function indexItems(html, source) {
  const items = []
  // Both indexes use a stable story id. Split on individual articles, not whole columns.
  const sections = html.split(/<DIV CLASS="(?:itc2|item)" ID="(?=\d{6}p\d+")/i).slice(1)
  for (let section of sections) {
    section = section.split(/<DIV (?:ID="(?:sponsor|footer|rightcol)|CLASS="(?:mitem|spon|rcol)|id="botcol)/i)[0]
    const key = source + '-' + section.split('"')[0]
    const head = section.match(/<A CLASS="ourh" HREF="([^"]+)">([\s\S]*?)<\/A>/i)
    if (!head) continue
    const url = cleanUrl(plain(head[1]))
    if (!url) continue
    // Take the index's X discussion row only. Ignore generic share buttons.
    const row = section.match(/<SPAN CLASS="drhed">(?:Twitter|X):<\/SPAN>(?:&nbsp;|\s)*<span class="bls">([\s\S]*?)<\/span>/i)
    const links = row?.[1] || section.split(/<DIV CLASS="(?:dlq|mlinks|minor|footer)|<H2[ >]/i)[0]
    const posts = []
    // A publisher's own dated X link can be the first public signal of a story.
    const publisher = section.match(/twurl="https?:\/\/(?:x|twitter)\.com\/(\w{1,15})\/status\/(\d{17,20})"/i)
    if (publisher) posts.push({user:publisher[1],id:publisher[2]})
    for (const [,user,id] of links.matchAll(/HREF="https?:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w{1,15})\/status\/(\d{17,20})/gi)) {
      if (!posts.some(p=>p.id===id)) posts.push({id,user})
    }
    if (!posts.length) continue
    const title = plain(head[2]).split(/;\s| — /)[0]
    items.push({key,url,source,title:title.length>112?title.slice(0,110).replace(/\s\S*$/,'')+'…':title,posts})
  }
  return items
}
export function xItems(response) {
  const authors = new Map((response.includes?.users || []).map(u=>[u.id,u.username]))
  const items = []
  for (const p of response.data || []) {
    const user = authors.get(p.author_id)
    if (!user || !/^\w{1,15}$/.test(user) || !Number.isFinite(posted(p.id)) || p.possibly_sensitive) continue
    const native = p.article?.title || p.article_title
    const link = p.entities?.urls?.find(l=>{
      const u = cleanUrl(l.unwound_url || l.expanded_url)
      return u && !/(^|\.)(twitter\.com|x\.com|t\.co)$/i.test(new URL(u).hostname)
    })
    if (!link && !native) continue
    const url = native ? 'https://x.com/'+user+'/status/'+p.id : cleanUrl(link.unwound_url || link.expanded_url)
    const title = native || link?.title || new URL(url).hostname + ' · Shared article'
    const m = p.public_metrics || {}
    const counts = ['like_count','retweet_count','quote_count','reply_count'].map(k=>Math.max(0,Number(m[k])||0))
    items.push({key:'x-'+p.id,url,source:'X',title:plain(title).slice(0,140),posts:[{user,id:p.id,counts}]})
  }
  return items
}
export function rank(groups, now=Date.now()) {
  const merged = new Map()
  for (const item of groups) {
    const url=cleanUrl(item.url)
    if (!url || !item.title || !Array.isArray(item.posts)) continue
    const group = merged.get(url) || {key:item.key,title:item.title,url,source:item.source,posts:new Map()}
    for (const p of item.posts) {
      const when=posted(p.id)
      if (!(when<=now && when>now-windowMs) || !/^\w{1,15}$/.test(p.user)) continue
      group.posts.set(p.id,{...group.posts.get(p.id),...p,when})
    }
    if (group.posts.size) merged.set(url,group)
  }
  const result=[]
  for (const g of merged.values()) {
    const posts=[...g.posts.values()].sort((a,b)=>b.when-a.when)
    const latest=posts[0].when
    const accounts=new Set(posts.map(p=>p.user.toLowerCase())).size
    const measured=posts.filter(p=>p.counts)
    const interactions=measured.reduce((n,p)=>n+p.counts.reduce((total,value)=>total+value,0),0)
    const score=measured.reduce((total,p)=>{
      const [likes,reposts,quotes,replies]=p.counts
      const age=(now-p.when)/3600000
      return total+(likes+3*reposts+3*quotes+2*replies)/Math.pow(2+age,0.72)
    },0)
    result.push({...g,posts,accounts,latest,interactions,measured:measured.length,score:Math.round(score*100)/100})
  }
  return result.sort((a,b)=>b.score-a.score||b.accounts-a.accounts||b.latest-a.latest)
}
export const fields = {
  'post.fields':'created_at,public_metrics,entities,article,article_title,possibly_sensitive,author_id',
  'user.fields':'username', expansions:'author_id'
}
export async function searchX(token, now, api=fetch) {
  const query = process.env.X_QUERY || '(news OR launch OR research OR breaking OR analysis OR "x.com/i/article") has:links lang:en -is:retweet -is:reply'
  const end = new Date(now-30000).toISOString()
  const limit = Math.min(10, Math.max(1,Number(process.env.X_PAGES || 1)))
  const results = []
  let next
  for (let page=0; page<limit; page++) {
    const params = new URLSearchParams({...fields,query,sort_order:'relevancy',max_results:'100',
      start_time:new Date(now-windowMs).toISOString(),end_time:end})
    if (next) params.set('next_token',next)
    const response = await api('https://api.x.com/2/tweets/search/recent?'+params,{
      headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(25000),redirect:'error'
    })
    if (!response.ok) throw new Error('X recent search HTTP '+response.status)
    const json=await response.json()
    if (!json.data && json.errors?.length) throw new Error('X returned an error')
    results.push(...xItems(json))
    next=json.meta?.next_token
    if (!next) break
  }
  return results
}
