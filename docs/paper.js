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
  const start=Date.now()-hours*3600000
  return wire.items.flatMap(i=>{
    const posts=i.posts.filter(p=>p.when>start && p.when<=Date.now()+60000)
    if (!posts.length) return []
    const accounts=new Set(posts.map(p=>p.user.toLowerCase())).size
    const measured=posts.filter(p=>p.counts)
    const interactions=measured.reduce((n,p)=>n+p.counts.reduce((a,b)=>a+b,0),0)
    return [{...i,posts,accounts,measured:measured.length,interactions,latest:posts[0].when}]
  })
}
const latest=items=>[...items].sort((a,b)=>b.latest-a.latest)
const popular=items=>[...items].sort((a,b)=>b.accounts-a.accounts||b.latest-a.latest)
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
  const measured=items.filter(i=>i.measured)
  const top=(measured.length?measured:popular(items)).slice(0,5)
  return `<div class="trendhead"><h2>${icon}Trending on ${xmark}</h2><a href="#about" title="Ranking methodology">48 HR</a></div>
    <ol>${top.map((i,n)=>`<li><span class="num">${n+1}</span><div><a href="${esc(target(i))}">${esc(headline(i))}</a>
      <small>${i.measured?fmt(i.interactions)+' interactions':nAccounts(i)} <span>·</span> ${esc(age(i.latest))}</small></div></li>`).join('')}</ol>
      ${top.length?'':'<p>Awaiting new posts.</p>'}<a class="arrow" href="${measured.length?'#viral':'#popular'}">See all trends <span>→</span></a>`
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
function wireList(sort) {
  const items=active(+filter)
  const sorted=sort==='latest'?latest(items):sort==='viral'?items.filter(i=>i.measured):popular(items)
  const measured=wire.items.some(i=>i.measured)
  const count = new Set(items.flatMap(i=>i.posts.map(p=>p.id))).size
  return `<section class="inside"><div class="pagebar"><h1>The X Wire</h1><button class="reload" data-act="refresh">↻ Refresh</button></div>
  <p class="context">${esc(status())} · ${count} posts · ${esc(wire.sources?.filter(i=>i!=='Archive').join(' & ')||'Index unavailable')}</p>
  <div class="switch"><a href="#latest" class="${sort==='latest'?'current':''}">Latest</a><a href="#popular" class="${sort==='popular'?'current':''}">Most discussed</a>${measured?`<a href="#viral" class="${sort==='viral'?'current':''}">Viral</a>`:''}
  <select id="window" aria-label="Time window">${['6','12','24','48'].map(h=>`<option value="${h}" ${filter===h?'selected':''}>Past ${h} hours</option>`).join('')}</select></div>
  <p class="explain">${sort==='latest'?'Ordered by the newest linked X post in each story.':sort==='popular'?'Ranked by distinct X accounts linked to each story.':'Ranked by age-adjusted engagement on posts sampled through the X API.'} <a href="#about">How we count</a></p>
  ${sorted.slice(0,shown).map(i=>`<div class="item"><div class="when">${age(i.latest)}<small>${esc(i.source)}</small></div><div><h2><a href="#wire/${esc(i.key)}">${esc(headline(i))}</a></h2>
  <div class="meta">${nAccounts(i)} · ${i.posts.length} linked post${i.posts.length===1?'':'s'} ${i.measured?'· '+fmt(i.interactions)+' interactions':''} · ${link(postURL(i.posts[0]),'@'+i.posts[0].user)} ${storyFor(i)?` · <a href="${article(storyFor(i))}">Read our story →</a>`:''}</div></div></div>`).join('')||'<p class="empty">No matching discussions yet. Try a longer window.</p>'}
  ${sorted.length>shown?'<button class="more" data-act="more">Show more stories ↓</button>':''}</section>`
}
function postList(items){
  return `<div class="links">${items.map(p=>`<div>${link(postURL(p),'@'+p.user)}<small>${esc(time(p.when))}${p.counts?' · '+fmt(p.counts[0])+' likes · '+fmt(p.counts[1])+' reposts':''}</small></div>`).join('')}</div>`
}
function discussion(key){
  const item=active().find(i=>i.key===key)
  if(!item) return '<p class="empty">This discussion has left the 48-hour window. <a href="#latest">See the latest posts →</a></p>'
  const s=storyFor(item)
  return `<div class="inside"><a class="back" href="#latest">← The X Wire</a>${label('Discussion · '+item.source)}
  <h1>${esc(headline(item))}</h1><p class="context">${nAccounts(item)} · Latest post ${esc(time(item.latest))}</p>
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
  <details><summary>Related posts on X (${posts.length||s.posts.length})</summary>${posts.length?postList(posts):s.posts.map(u=>`<div>${link(u,'@'+u.split('/')[3])}</div>`).join('')}</details>
  <a class="back" href="#about">How this story was made →</a></div></article>`
}
function about(){
  return `<section class="inside about"><h1>Our Newsroom</h1><p class="dek">The Wirepress is an open-source, AI-written newspaper. Each story starts with a question raised by a public conversation.</p>
  <h2>Where the posts come from</h2><p>The X Wire follows publisher posts and article discussions collected from <a href="https://www.techmeme.com/">Techmeme</a> and <a href="https://mediagazer.com/">Mediagazer</a>. The sample leans toward technology and media. It covers neither every post nor every community on X. Follow the links to see the original posts in context.</p>
  <h2>What’s fresh, and what’s popular?</h2><p>The wire checks a rolling 48 hours. Each post’s X identifier gives its publication time. Latest uses the newest linked post. Most discussed counts each account once per story, even if it posted repeatedly. When direct X metrics are available, Viral weighs reposts, quotes, replies and likes and gives recent activity more weight. Neither ranking establishes that a claim is true.</p>
  <p>The public site requests a fresh collection every five minutes. Scheduling, indexing and network delays can make updates arrive later. This page checks for changes every 30 seconds. <b>${esc(status())}.</b></p>
  <h2>Who writes the stories?</h2><p>The front page is an edited edition, separate from the rolling list of links. Claude drafts features from reporting notes. Codex reviews the drafts against published sources and writes additional pieces. The illustrations are AI-generated. This is an independent project with no affiliation to X, the model providers or any other newspaper.</p>
  <p>The open-source newsroom also supports Grok for research. Bylines reflect the tools used on each piece. Grok is credited only when it contributed research.</p>
  <h2>Join the project</h2><p>Saved stories stay in this browser. You can <a href="https://github.com/adoshi25/the-wirepress">inspect the code</a>, fork the paper, or <a href="https://github.com/adoshi25/the-wirepress/issues">send us a correction</a> with a link to the article and supporting evidence.</p></section>`
}
function render(){
  const [r,id]=route().split('/')
  document.querySelectorAll('nav a').forEach(a=>{
    if(a.hash==='#'+(['popular','viral','wire'].includes(r)?'latest':r)) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  })
  const s=ed.stories.find(s=>s.slug===id)
  document.title=(r==='story'&&s? s.title+' | ':'')+'The Wirepress'
  let html
  if (r==='home') html=front()
  else if (['latest','popular','viral'].includes(r)) html=wireList(r)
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
    if(data.checked>=wire.checked)wire=data
    offline=false
  } catch {offline=true}
  if (manual) note(offline?'Network unavailable':wire.checked>before?'New wire loaded':'You have the latest published wire')
  if (!ed) return
  if (route()==='home' && $('#ticker')) {
    const items=active();$('#ticker').innerHTML=ticker(items);$('#trends').innerHTML=sidebar(items)
  } else if (['latest','popular','viral','about'].includes(route())&&!$('#search').open&&document.activeElement?.id!=='window')render()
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
