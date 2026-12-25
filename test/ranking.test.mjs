import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {assemble,previousX} from '../scripts/engagement.mjs'
import {shortlist,newsList} from '../scripts/selection.mjs'
import {rank,xItems,trendsX,searchX} from '../scripts/wire.mjs'
import {hour,mostViewed,rising,summarize,viral} from '../docs/ranking.js'
import {feedItems} from '../docs/feeds.js'
import {liveOverlay} from '../docs/live.js'
const now=Date.parse('2026-12-21T18:00Z')
const id=number=>String((BigInt(now-2*hour+number)-1288834974657n)<<22n)
function item(n,views,likes=1,at=now) {
  return {key:'x-'+id(n),url:'https://example.com/'+n,title:'Story '+n,source:'@News',
    posts:[{id:id(n),user:'News',when:now-2*hour+n,counts:[likes,0,0,0],views,sampled:at,via:'FxEmbed'}]}
}

test('the public chart and default desk put views first, with engagement breaking ties',()=>{
  const all=rank([item(1,4500,3),item(2,300,99),item(3,4500,5),item(4,undefined,101),item(5,0,1)],now)
  assert.deepEqual(mostViewed(all).map(i=>i.views),[4500,4500,300,0])
  assert.equal(viral(all)[0].key,item(4).key)
  assert.equal(all[0].key,item(3).key)
  assert.equal(shortlist(all,[])[0].key,all[0].key)
  assert.equal(newsList(shortlist(all,[]),{checked:now}).mostViewed[0].views,4500)
  const covered={keys:[all[0].key],sources:[['Source',all[1].url]],posts:['https://x.com/News/status/'+all[2].posts[0].id]}
  assert.equal(shortlist(all,[covered])[0].key,item(5).key)
})
test('repeated readings replace counts, new posts never inflate velocity, stale comparisons expire',()=>{
  const old=[item(1,100,1,now-hour/2)]
  const another={...item(2,600,10),url:item(1).url}
  const [a]=assemble([item(1,150,12),another,another],old,now)
  assert.equal(a.views,750)
  assert.equal(a.viewRate,100)
  assert.equal(a.compared,1)
  assert.equal(rising([a]).length,1)
  assert.equal(summarize(a,now+hour+1).viewRate,null)
  assert.equal(assemble([item(1,50)],old,now)[0].viewRate,0)
  const cross=item(1,200)
  cross.posts[0].via='X API'
  assert.equal(assemble([cross],old,now)[0].viewRate,null)
})
test('short polls accumulate to a valid measurement and missing views stay unknown',()=>{
  const early=item(1,1,0,now-hour/6)
  const mid=assemble([item(1,25,0,now-hour/12)],[early],now-hour/12)
  assert.equal(mid[0].viewRate,null)
  assert.equal(assemble([item(1,51,0)],mid,now)[0].viewRate,300)
  const [unknown]=rank([item(4,undefined)],now)
  assert.equal(unknown.views,null)
  assert.equal(mostViewed([unknown]).length,0)
})
test('window filters recalculate rank and a repeated post never counts twice across URLs',()=>{
  const old=item(2,8000,144)
  old.posts[0].id=String((BigInt(now-12*hour)-1288834974657n)<<22n)
  const [group]=rank([old,{...item(1,20),url:old.url},item(1,20)],now)
  assert.equal(group.views,8020)
  assert.equal(summarize(group,now,6).views,20)
  assert.equal(summarize(group,now,6).interactions,1)
  assert.equal(rank([old,{...item(1,20),url:old.url},item(1,20)],now).length,1)
})
test('official search includes native posts, preserves impressions, drops private, sensitive or repeated posts',async()=>{
  const token='sample-only'
  const api=async(url,opts)=>{
    const u=new URL(url)
    assert.equal(u.hostname,'api.x.com')
    assert.equal(opts.headers.Authorization,'Bearer '+token)
    assert.equal(u.href.includes(token),false)
    if (u.pathname==='/2/trends/by/woeid/1') return {ok:true,json:async()=>({data:[{trend_name:'Moon mission'},{trend_name:'" OR from:hijack'}]})}
    assert.match(u.searchParams.get('query'),/"Moon mission"/)
    assert.doesNotMatch(u.searchParams.get('query'),/hijack|has:links/)
    assert.match(u.searchParams.get('post.fields'),/public_metrics/)
    const post={id:id(1),author_id:'42',text:'Moon mission private body',public_metrics:{impression_count:1200}}
    return {ok:true,json:async()=>({includes:{users:[{id:'42',username:'News'},{id:'43',username:'Private',protected:true}]},
      data:[post,{...post,author_id:'43'},{...post,possibly_sensitive:true},{...post,referenced_tweets:[{type:'retweeted'}]}]})}
  }
  const trends=await trendsX(token,api)
  assert.deepEqual(trends,['Moon mission'])
  const items=await searchX(token,now,api,trends)
  assert.equal(items.length,1)
  assert.equal(items[0].url,'https://x.com/News/status/'+id(1))
  assert.ok(!JSON.stringify(items).includes('private body'))
  assert.equal(rank(items,now)[0].views,1200)
  assert.equal(rank(items,now)[0].measured,0)
  assert.deepEqual(xItems({data:[]},now),[])
})
test('public timeline reads only its own public posts and never exports a raw body or access token',()=>{
  const post={id:id(1),type:'status',author:{screen_name:'News'},text:'body not for publication',likes:6,reposts:2,replies:4,quotes:8,views:250,
    card:{title:'News headline',url:'https://example.com/article?access_token=secret'}}
  const items=feedItems({code:200,results:[post,{...post,possibly_sensitive:true},{...post,author:{screen_name:'other'}},{...post,reposted_by:{}},{...post,replying_to:{}}]},'News',now)
  assert.equal(items.length,1)
  assert.equal(items[0].url,'https://example.com/article')
  assert.equal(items[0].posts[0].views,250)
  assert.doesNotMatch(JSON.stringify(items),/secret|body not for publication/)
  assert.equal(assemble(items,[{...item(2,99999),key:'old-index'}],now).length,1)
})
test('wire headlines use topics, article titles or handles without media labels',()=>{
  const post={type:'status',author:{screen_name:'News'},views:250}
  const results=[{media:{photos:[{}]},text:'NASA'},
    {media:{videos:[{}]},text:'Starship'},{text:'London'},
    {article:{title:'Video Games in London'}},{media:{videos:[{}]}},{}]
    .map((data,n)=>({...post,...data,id:id(n)}))
  const items=feedItems({code:200,results},'News',now)
  assert.deepEqual(items.map(i=>i.title),['NASA','Starship','London','Video Games in London','@News','@News'])
  assert.equal(shortlist(rank(items,now),[]).length,items.length)
  const api=xItems({includes:{users:[{id:'1',username:'News'}]},data:[{id:id(9),author_id:'1'}]},now)
  assert.equal(api[0].title,'@News')
})
test('retained wire items lose only the old generated prefixes and keep their metrics',()=>{
  const old=['Photo · Paris','Video · Starship · Flight','Post · London','Video by @News','Post by @News','Photo Finish']
    .map((title,n)=>({...item(n,100-n),title}))
  const next=assemble([],old,now)
  assert.deepEqual(next.map(i=>i.title),['Paris','Starship · Flight','London','@News','@News','Photo Finish'])
  assert.deepEqual(next.map(i=>i.views),old.map(i=>i.posts[0].views))
  assert.equal(old[0].title,'Photo · Paris')
})
test('extra reader samples do not overwrite or double count the deployed snapshot',()=>{
  const [base]=rank([item(1,200,1,now-hour)],now)
  const fresh=item(1,310)
  const live={posts:new Map([[id(1),fresh.posts[0]]]),articles:new Map([[id(1),fresh]])}
  const [overlay]=liveOverlay([base],live,now)
  assert.equal(summarize(overlay,now).views,310)
  assert.equal(base.posts[0].views,200)
})
test('the bundled wire contains only X post IDs, public metrics, and links',async()=>{
  const wire=JSON.parse(await readFile('docs/wire.json'))
  assert.ok(wire.items.length)
  assert.equal(previousX(wire.items,wire.checked).length,wire.items.length)
  for(const i of wire.items) for (const post of i.posts) {
    assert.match(i.key,/^x-\d+$/)
    assert.ok(!('text' in post || 'raw_text' in post))
    assert.ok(!('views' in post) || Number.isSafeInteger(post.views))
  }
})

test('media posts remain discoverable if the standard timeline is unavailable',async()=>{
  const {discover}=await import('../scripts/engagement.mjs')
  const post={id:id(3),type:'status',author:{screen_name:'Reuters'},text:'New report from NASA. Read the full article.',
    views:700,media:{videos:[{}]},raw_text:{facets:[{type:'url',replacement:'https://example.org/story?utm_source=x'}]}}
  const fresh=await discover(async(tasks,url,accept)=>{
    const media=tasks.find(task=>url(task)==='https://api.fxtwitter.com/2/profile/Reuters/media')
    accept(media,{code:200,results:[post]})
  },now)
  assert.equal(fresh.length,1)
  assert.equal(fresh[0].url,'https://example.org/story')
  assert.equal(fresh[0].posts[0].views,700)
  assert.ok(!JSON.stringify(fresh).includes('Read the full article'))
  assert.equal(assemble([...fresh,...fresh],[],now)[0].views,700)
})
