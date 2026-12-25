import {summarize,viral,byDiscussion,mostViewed,rising} from './ranking.js'
import {liveOverlay,startLive} from './live.js'
const $ = s => document.querySelector(s)
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const link = (url,label) => /^https?:\/\/[^\s]+$/i.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>` : esc(label)
const label = s => `<span class="label">${esc(s)}</span>`
const day = date => new Date(date+'T12:00Z').toLocaleDateString('en-US',{month:'long',weekday:'long',day:'numeric',year:'numeric',timeZone:'UTC'})
const time = ms => new Date(ms).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
const age = ms => { const m=Math.max(0,Math.floor((Date.now()-ms)/60000));return m<1?'just now':m<60?m+'m ago':Math.floor(m/60)+'h ago' }
const postURL = p => 'https://x.com/'+p.user+'/status/'+p.id
const bookmark = `<svg viewBox="0 0 24 24"><path d="M5 3h14v18l-7-5-7 5Z"/></svg>`
const xmark=`<svg class="xmark" viewBox="0 0 24 24" aria-label="X" role="img"><path d="M2 2h6l14 20h-6zM21 2l-8 9M3 22l8-9"/></svg>`
const icon = `<svg viewBox="0 0 24 24"><path d="M2 17 9 10l4 4 9-10m-7 0h7v7"/></svg>`
const fmt=n=>Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(n)
let saved=new Set()
try { saved=new Set(JSON.parse(localStorage.getItem('wirepress.saved')||'[]')) } catch {}
let ed,wire={checked:0,items:[]}, timer, filter='48', shown=18, offline=false
const wireRoutes=['latest','views','popular','viral','rising']
let live=null
const route=()=>location.hash.slice(1)||'home'
const storyFor=i=>ed.stories.find(s=>s.keys.includes(i.key))
const by=s=>`<span class="credit">By <b>${esc(s.by)}</b></span><span class="dot">·</span>${Math.max(1,Math.ceil(s.body.join(' ').split(/\s+/).length/200))} min read`
const save=s=>`<button class="save" data-act="save" data-slug="${esc(s.slug)}" aria-pressed="${saved.has(s.slug)}" aria-label="${saved.has(s.slug)?'Unsave':'Save'} story">${bookmark}<span>${saved.has(s.slug)?'Saved':'Save'}</span></button>`
const image=(s,lazy=true)=>s.art?`<img ${lazy?'loading="lazy"':'fetchpriority="high"'} src="assets/${esc(s.art)}" alt="${esc(s.alt)}" width="960" height="640">`:''
const article=s=>'#story/'+s.slug
const target=i=>storyFor(i)?article(storyFor(i)):'#wire/'+i.key
const headline=i=>storyFor(i)?.short || i.title
const nAccounts=i=>i.accounts+' '+(i.accounts===1?'account':'accounts')
function active(hours=48) {
  const now=Date.now()
  const items=live ? liveOverlay(wire.items,live,now) : wire.items
  return items.map(i=>summarize(i,now,hours)).filter(Boolean)
}
const latest=items=>[...items].sort((a,b)=>b.latest-a.latest)
const popular=items=>[...items].sort(byDiscussion)
const views=i=>i.viewed?fmt(i.views)+' views':'Views unavailable'
const speed=i=>i.viewRate>0?' · +'+fmt(i.viewRate)+' views/hr':''
const engagement=i=>i.measured?fmt(i.interactions)+' interactions':''
const coverage=i=>i.viewed+' of '+i.posts.length+' posts with views'
const detail=i=>[views(i)+speed(i),engagement(i),i.viewed<i.posts.length?coverage(i):''].filter(Boolean).join(' · ')
function status(){
  const delta=Date.now()-wire.checked
  return (offline?'Offline · ':delta>3600000?'Delayed · ':'')+(wire.checked?'Last checked '+time(wire.checked):'Wire unavailable')
}
function ticker(items) {
  const top=latest(items)[0]
  if (!top) return `<div class="ticker">${esc(status())} · No posts in the last 48 hours</div>`
  return `<div class="ticker"><a class="flash" href="#latest"><i></i>Latest on ${xmark}</a><span class="stamp" title="${esc(time(top.latest))}">${age(top.latest)}</span><a class="update" href="#wire/${esc(top.key)}">${esc(headline(top))}</a><a class="arrow" href="#latest"><span class="checked">${wire.checked?'Checked '+esc(age(wire.checked)):''}</span> All updates <span>→</span></a></div>`
}
function sidebar(items) {
  const measured=mostViewed(items)
  const top=(measured.length?measured:popular(items)).slice(0,5)
  return `<div class="trendhead"><h2>${icon}${measured.length?'Most viewed on':'Discussed on'} ${xmark}</h2><a href="#about" title="Ranking methodology">48 HR</a></div>
    <ol>${top.map((i,n)=>`<li><span class="num">${n+1}</span><div><a href="${esc(target(i))}">${esc(headline(i))}</a>
      <small>${measured.length?views(i):nAccounts(i)} <span>·</span> ${esc(age(i.latest))}</small></div></li>`).join('')}</ol>
      ${top.length?'':'<p>Awaiting new posts.</p>'}<a class="arrow" href="${measured.length?'#views':'#popular'}">See all trends <span>→</span></a>`
}
function card(s) {
  return `<article class="card"><a href="${article(s)}">${image(s)}${label(s.section)}<h2>${esc(s.title)}</h2><p>${esc(s.deck)}</p></a><div class="by">${by(s)}${save(s)}</div></article>`
}
function listing(s) {
  return `<article class="listing"><a href="${article(s)}">${label(s.section)}<h2>${esc(s.title)}</h2><p>${esc(s.deck)}</p></a>${save(s)}</article>`
}
function front(){
  const [lead,...others]=ed.stories
  const items=active()
  return `<div id="ticker">${ticker(items)}</div>
    <section class="cover">
    <div class="feature">
      <article class="lead"><a href="${article(lead)}"><div class="kicker">${label(lead.section)}</div><h1>${esc(lead.title)}</h1><p>${esc(lead.deck)}</p></a>
      <div class="by">${by(lead)}</div><a class="read" href="${article(lead)}">Read the story <span>→</span></a></article>
      <figure><a href="${article(lead)}">${image(lead,false)}</a><figcaption>Illustration by The Wirepress · AI-generated</figcaption></figure>
    </div>
    <aside id="trends">${sidebar(items)}</aside></section>
    <section class="cards">${others.slice(0,3).map(card).join('')}</section>
    <div class="subhead"><h2>More from this edition</h2><a href="#latest" class="arrow">The latest on X <span>→</span></a></div>
    <div class="columns">${others.slice(3).map(listing).join('')}</div>`
}
function wireRow(i) {
  const story=storyFor(i), title=story?.short || i.title
  const handleOnly=title===i.source
  const source=handleOnly?'':`<small>${esc(i.source)}</small>`
  const post=link(postURL(i.posts[0]),handleOnly?'View on X':'@'+i.posts[0].user)
  return `<div class="item"><div class="when">${age(i.latest)}${source}</div><div><h2><a href="#wire/${esc(i.key)}">${esc(title)}</a></h2>
  <div class="meta"><strong>${detail(i)}</strong>${i.posts.length>1?' · '+nAccounts(i):''} · ${post} ${story?` · <a href="${article(story)}">Read our story →</a>`:''}</div></div></div>`
}
function wireList(sort) {
  const items=active(+filter)
  const sorted=sort==='latest'?latest(items):sort==='views'?mostViewed(items):sort==='viral'?viral(items):sort==='rising'?rising(items):popular(items)
  const measured=new Set(items.flatMap(i=>i.posts.filter(p=>p.views!=null).map(p=>p.id))).size
  const explain={
    views:'Ranked by total reported views on distinct X posts for each link. Repeat views count. This is the newsroom’s first stop.',
    latest:'Newest linked post first. A new post can revisit an older event.',
    popular:'Each X account counts once per article, including its publisher.',
    viral:'We weigh likes, reposts, quotes and replies by age and give extra weight to recent gains.',
    rising:'New views per hour on the same posts, using readings at least ten minutes apart. Only recent comparisons appear here.'
  }
  const empty=sort==='views'?'No view counts available in this window. <a href="#latest">See the latest posts →</a>':sort==='rising'?'Waiting for repeat measurements showing growth. <a href="#viral">See viral stories →</a>':sort==='viral'?'No engagement data in this window yet. <a href="#popular">See discussion counts →</a>':'No matching discussions yet. Try a longer window.'
  const count = new Set(items.flatMap(i=>i.posts.map(p=>p.id))).size
  const accounts = new Set(items.flatMap(i=>i.posts.map(p=>p.user.toLowerCase()))).size
  return `<section class="inside"><div class="pagebar"><h1>The X Wire</h1><button class="reload" data-act="refresh">↻ Refresh</button></div>
  <p class="context">${esc(status())} · ${measured} of ${count} posts with views · ${accounts} account${accounts===1?'':'s'} · ${esc(wire.discovery || wire.sources?.join(' & ') || 'Source unavailable')}</p>
  <div class="switch wiretabs">${[['views','Most viewed'],['rising','Rising'],['viral','Viral'],['latest','Latest'],['popular','Most discussed']].map(([key,title])=>`<a href="#${key}" ${sort===key?'class="current" aria-current="page"':''}>${title}</a>`).join('')}
  <select id="window" aria-label="Time window">${['6','12','24','48'].map(h=>`<option value="${h}" ${filter===h?'selected':''}>Past ${h} hours</option>`).join('')}</select></div>
  <p class="explain">${explain[sort]} <a href="#about">How we count</a></p>
  <div class="livebar"><button data-act="live" aria-pressed="${!!live}"><i></i>${live?'Stop live checks':'Start live checks'}</button><small>${live?esc(live.status):'Check public feeds directly with FxEmbed in this tab.'}</small></div>
  ${sorted.slice(0,shown).map(wireRow).join('')||'<p class="empty">'+empty+'</p>'}
  ${sorted.length>shown?'<button class="more" data-act="more">Show more stories ↓</button>':''}</section>`
}
function postList(items){
  return `<div class="links">${items.map(p=>`<div>${link(postURL(p),'@'+p.user)}<small>${esc(time(p.when))}${p.views!=null?' · '+p.views.toLocaleString('en-US')+' views':''}${p.counts?' · '+fmt(p.counts[0])+' likes · '+fmt(p.counts[1])+' reposts · '+fmt(p.counts[2])+' quotes · '+fmt(p.counts[3])+' replies'+(p.sampled?' · '+esc(p.via)+' at '+esc(time(p.sampled)):''):''}</small></div>`).join('')}</div>`
}
function discussion(key){
  const item=active().find(i=>i.key===key)
  if(!item) return '<p class="empty">This discussion has left the 48-hour window. <a href="#latest">See the latest posts →</a></p>'
  const s=storyFor(item)
  return `<div class="inside"><a class="back" href="#latest">← The X Wire</a>${label(headline(item)===item.source?'Discussion':'Discussion · '+item.source)}
  <h1>${esc(headline(item))}</h1><p class="context">${nAccounts(item)} · Latest post ${esc(time(item.latest))}</p>
  <p class="context"><strong>${detail(item)}</strong>${item.compared?' · '+item.compared+' compared over time':''}</p>
  <div class="switch">${s?`<a href="${article(s)}">Read our story →</a>`:''}${link(item.url,'Original source')}</div>
  <h2>Posts on X</h2>${postList(item.posts)}</div>`
}
function reader(s) {
  const posts=active().filter(i=>s.keys.includes(i.key)).flatMap(i=>i.posts).sort((a,b)=>b.when-a.when)
  return `<article class="reader"><a class="back" href="#home">← Front page</a>
  ${label(s.section)}<h1>${esc(s.title)}</h1><p class="dek">${esc(s.deck)}</p>
  <div class="by">${by(s)}<span class="pubdate">${esc(day(s.date))}</span>${save(s)}<button class="share" data-act="share">Copy link ↗</button></div>
  ${s.art?`<figure>${image(s,false)}<figcaption>AI-generated editorial illustration by The Wirepress</figcaption></figure>`:''}
  <div class="copy">${s.body.map(p=>`<p>${esc(p)}</p>`).join('')}<div class="end">◆</div>
  <div class="evidence"><h2>Reporting & sources</h2>${s.sources.map(([title,url])=>`<div>${link(url,title)}</div>`).join('')}</div>
  ${s.signal?`<div class="evidence"><h2>Why we followed this story</h2><p>At ${esc(time(s.signal.checked))}, our sample included ${s.signal.viewed?Number(s.signal.views).toLocaleString('en-US')+' views across '+s.signal.viewed+' measured X post'+(s.signal.viewed===1?'':'s'):s.signal.accounts+' accounts discussing this link'}. <a href="#about">How we choose stories →</a></p></div>`:''}
  <details><summary>Related posts on X (${posts.length||s.posts.length})</summary>${posts.length?postList(posts):s.posts.map(u=>`<div>${link(u,'@'+u.split('/')[3])}</div>`).join('')}</details>
  <a class="back" href="#about">How this story was made →</a></div></article>`
}
function about(){
  return `<section class="inside about"><h1>Our Newsroom</h1><p class="dek">The Wirepress is an open-source, AI-written newspaper. Each story starts with a question raised by a public conversation.</p>
  <h2>What gets a story onto the front page?</h2>
  <p>We start with the <a href="#views">most viewed posts</a> in our 48-hour X sample. We also check which posts are gaining views fastest and attracting reactions. A high count gets a story considered. For publication, we look for a consequential new development and check the facts against reliable sources.</p>
  <h2>Which part of X do we see?</h2>
  <p>${wire.sources?.includes('X API')?'This wire uses X’s official API. It searches recent posts and can use worldwide trending topics to find candidates.':'This wire samples public X accounts through <a href="https://docs.fxembed.com/api/introduction/">FxEmbed</a>. It checks <a href="https://github.com/adoshi25/the-wirepress/blob/main/docs/feeds.js">a mix of publishers, public figures and institutions</a>. Some timelines can be unavailable.'} The sample includes article links and posts that stay on X. Its rankings describe our sample alone. <b>${esc(wire.discovery||'')}</b></p>
  <h2>How we count</h2>
  <p><a href="#views">Most viewed</a> adds the reported views on distinct posts sharing a link. A native post has its own count. X can count <a href="https://help.x.com/en/using-x/view-counts">repeat views</a>. These counts measure how often a post appeared on X. Article clicks are a separate metric. We flag partial coverage and leave missing counts out of the chart.</p>
  <p><a href="#rising">Rising</a> compares views on the same posts ten minutes to six hours apart. We sum positive gains per hour, using the same provider and a final reading within the last hour. A newly discovered post needs a second reading to qualify.</p>
  <p><a href="#viral">Viral</a> gives one point to a like, two to a reply and three to a repost or quote. Recent posts and fresh gains get extra weight. This score breaks ties in views. <a href="#popular">Most discussed</a> counts distinct accounts per link. <a href="#latest">Latest</a> uses the newest post time.</p>
  <p>The public wire requests an update every five minutes. GitHub and source delays can stretch that to hours. This tab checks the published wire every 30 seconds. Optional live checks contact FxEmbed directly while the tab is visible. Extra readings stay in your tab. <b>${esc(status())}.</b></p>
  <h2>Who writes the stories?</h2><p>The front page is an edited edition, separate from the rolling list of links. Claude drafts features from reporting notes. Codex reviews the drafts against published sources and writes additional pieces. The illustrations are AI-generated. This is an independent project with no affiliation to X, the model providers or any other newspaper.</p>
  <p>The open-source newsroom also supports Grok for research. Bylines reflect the tools used on each piece. Grok is credited only when it contributed research.</p>
  <h2>Join the project</h2><p>Saved stories stay in this browser. You can <a href="https://github.com/adoshi25/the-wirepress">inspect the code</a>, fork the paper, or <a href="https://github.com/adoshi25/the-wirepress/issues">send us a correction</a> with a link to the article and supporting evidence.</p></section>`
}
function render(){
  const [r,id]=route().split('/')
  document.querySelectorAll('nav a').forEach(a=>{
    if(a.hash==='#'+(['popular','rising','viral'].includes(r)?'views':r==='wire'?'latest':r)) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  })
  const s=ed.stories.find(s=>s.slug===id)
  document.title=(r==='story'&&s? s.title+' | ':'')+'The Wirepress'
  let html
  if (r==='home') html=front()
  else if (wireRoutes.includes(r)) html=wireList(r)
  else if (r==='wire') html=discussion(id)
  else if (r==='story'&&s) html=reader(s)
  else if (r==='about') html=about()
  else {
    const stories=ed.stories.filter(s=>r==='saved'?saved.has(s.slug):s.section.toLowerCase()===r)
    html=`<div class="inside"><h1>${r==='saved'?'Saved stories':esc(stories[0]?.section||'Section unavailable')}</h1>${stories.map(listing).join('')||'<p class="empty">No stories here yet. <a href="#home">Browse the front page →</a></p>'}</div>`
  }
  $('#main').innerHTML=html
}
function search(){
  const q=$('#query').value.trim().toLowerCase()
  const stories=ed.stories.filter(s=>[s.title,s.section,s.deck,...s.body].join(' ').toLowerCase().includes(q))
  const results=latest(active()).filter(i=>!storyFor(i)&&i.title.toLowerCase().includes(q))
  $('#results').innerHTML=stories.map(s=>`<a href="${article(s)}">${label(s.section)}${esc(s.title)}</a>`).join('')+results.slice(0,20).map(i=>`<a href="#wire/${esc(i.key)}">${label('X Wire')}${esc(i.title)}</a>`).join('')||'<p>No stories found. Try another term.</p>'
}
function note(text) {
  const n=$('#notice');n.textContent=text;clearTimeout(timer)
  timer=setTimeout(()=>n.textContent='',3000)
}
document.addEventListener('click',async e=>{
  if(e.target.closest('.skip')) { e.preventDefault();$('#main').focus();return }
  if (e.target.closest('#results a')) $('#search').close()
  const b=e.target.closest('[data-act]')
  if (!b || !ed) return
  switch(b.dataset.act){
    case 'save': {
      const id=b.dataset.slug
      if(saved.has(id)) saved.delete(id);else saved.add(id)
      try{ localStorage.setItem('wirepress.saved',JSON.stringify([...saved]));note(saved.has(id)?'Story saved':'Removed from saved stories') }catch{note('Saved for this session only')}
      if(route()==='saved')render()
      else b.outerHTML=save(ed.stories.find(s=>s.slug===id))
      break
    }
    case 'share':
      try {await navigator.clipboard.writeText(location.href);note('Link copied')}catch{prompt('Copy the story link',location.href)}
      break
    case 'search':$('#search').showModal();$('#query').value='';search();$('#query').focus();break
    case 'close':$('#search').close();break
    case 'more':shown+=18;render();break
    case 'live':
      if(live){live.stop();live=null}
      else live=startLive(()=>wire.items,()=>{
        if(wireRoutes.includes(route())&&!$('#search').open&&document.activeElement?.id!=='window')render()
        else if(route()==='home' && $('#ticker')) {
          const items=active();$('#ticker').innerHTML=ticker(items);$('#trends').innerHTML=sidebar(items)
        }
      })
      render()
      break
    case 'refresh':await update(true);break
  }
})
$('#query').addEventListener('input',search)
document.addEventListener('change',e=>{if(e.target.id==='window'){filter=e.target.value;shown=18;render()}})
window.addEventListener('hashchange',()=>{if(ed){shown=18;render();scrollTo(0,0);$('#main').focus({preventScroll:true})}})
async function load(file){
  const response=await fetch(file,{cache:'no-store'})
  if(!response.ok) throw Error('Unavailable')
  return response.json()
}
async function update(manual=false){
  const before=wire.checked
  try {
    const data=await load('wire.json?t='+Math.floor(Date.now()/30000))
    if(ed && data.checked>before) {
      const next=await load('edition.json?t='+data.checked).catch(()=>null)
      if(next?.number>ed.number) {
        ed=next
        masthead()
        if(route()==='home')render()
      }
    }
    if(!Array.isArray(data.items))throw Error()
    if(data.checked>=wire.checked)wire={...data,items:data.items.filter(i=>/^x-\d+$/.test(i.key))}
    offline=false
  } catch {offline=true}
  if (manual) note(offline?'Network unavailable':wire.checked>before?'New wire loaded':'You have the latest published wire')
  if (!ed) return
  if (route()==='home' && $('#ticker')) {
    const items=active();$('#ticker').innerHTML=ticker(items);$('#trends').innerHTML=sidebar(items)
  } else if ([...wireRoutes,'about'].includes(route())&&!$('#search').open&&document.activeElement?.id!=='window')render()
}
async function boot(){
  const [edition]=await Promise.all([load('edition.json'),update()])
  ed=edition
  masthead()
  render()
  const poll=async()=>{if(!document.hidden)await update();setTimeout(poll,wire.sources?.includes('X stream')?5000:30000)}
  setTimeout(poll,wire.sources?.includes('X stream')?5000:30000)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()})
}
boot().catch(()=>$('#main').innerHTML='<p class="empty">Could not load this edition. <a href="./">Try again</a></p>')

function masthead(){
  $('#date').innerHTML='<strong>'+day(ed.date)+'</strong><span>Vol. I &nbsp; · &nbsp; No. '+String(ed.number).padStart(2,'0')+'</span>'
}
