import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,access} from 'node:fs/promises'
import {indexItems,rank,xItems,searchX,windowMs,cleanUrl,posted} from '../scripts/wire.mjs'
const now=Date.parse('2026-12-19T05:00:00Z')
const id=t=>String((BigInt(t)-1288834974657n)<<22n)
const recent=id(now-30000)
const item={key:'x',title:'test',url:'https://example.org/story?utm_source=x',posts:[{id:recent,user:'writer'}]}
test('cutoff excludes old, future and malformed posts and never rounds a snowflake',()=>{
  assert.equal(posted(recent),now-30000)
  for(const value of [id(now-windowMs),id(now+1),'bad'])assert.deepEqual(rank([{...item,posts:[{id:value,user:'n'}]}],now),[])
})
test('one account gets one vote per story, repeated and tracked links collapse',()=>{
  const group=rank([item,item,{...item,url:'https://example.org/story',posts:[{user:'WRITER',id:id(now-1000)}]}],now)
  assert.equal(group.length,1);assert.equal(group[0].accounts,1);assert.equal(group[0].posts.length,2)
  assert.equal(group[0].latest,now-1000)
  assert.equal(cleanUrl('javascript:alert(1)'),undefined)
  assert.equal(cleanUrl('https://evil:123@foo.bar'),undefined)
})
test('publisher gift links are stripped of access tokens in new and retained wire items',()=>{
  const url='https://example.org/article?accessToken=example&sharetype=gift&access_token=another&id=5'
  assert.equal(cleanUrl(url),'https://example.org/article?id=5')
  assert.equal(rank([{...item,url}],now)[0].url,'https://example.org/article?id=5')
})
test('index adapters keep story boundaries and ignore share links',()=>{
 const block=(type,n)=>`<DIV CLASS="${type}" ID="261218p${n}"><A CLASS="ourh" HREF="https://example.org/${n}">Arts &amp; Science</A><SPAN CLASS="drhed">X:</SPAN>&nbsp;<span class="bls"><A HREF="https://x.com/news/status/${recent}">post</A></span><A HREF="https://x.com/share/status/${id(now)}">share</A>`
 const parsed=indexItems(block('item',1)+block('itc2',2),'Index')
 assert.equal(parsed.length,2);assert.equal(parsed[0].title,'Arts & Science');assert.equal(parsed[0].posts.length,1)
})
const response={includes:{users:[{id:'1',username:'reporter'}]},data:[{id:recent,author_id:'1',article:{title:'An X Article'},public_metrics:{like_count:11,retweet_count:2,quote_count:3,reply_count:4}}]}
test('native X Articles and external articles, sensitive posts and engagement',()=>{
 const linked={...response.data[0],id:id(now-3000),article:null,entities:{urls:[{expanded_url:'https://example.org/p',title:'Link'}]}}
 const items=xItems({...response,data:[...response.data,linked,{...linked,possibly_sensitive:true}]})
 const sorted=rank(items,now)
 assert.equal(sorted.length,2);assert.equal(sorted[0].interactions,20)
 assert.equal(items[1].url,'https://example.org/p')
 assert.equal(items[0].url,'https://x.com/reporter/status/'+recent)
 assert.ok(sorted[0].score>0)
})
test('direct search requests the exact start, authenticates privately and supports pagination',async()=>{
 let calls=0
 const old=process.env.X_PAGES
 process.env.X_PAGES='2'
 try {
 const out=await searchX('test-key',now,async(url,opts)=>{
   const params=new URL(url).searchParams
   assert.equal(Date.parse(params.get('start_time')),now-windowMs)
   assert.equal(opts.headers.Authorization,'Bearer test-key')
   assert.ok(!url.includes('test-key'))
   if (calls++)assert.equal(params.get('next_token'),'second')
   return {ok:true,json:async()=>({...response,meta:{next_token:'second'}})}
 })
 assert.equal(calls,2);assert.equal(rank(out,now).length,1)
 } finally {if(old===undefined)delete process.env.X_PAGES;else process.env.X_PAGES=old}
})
test('all edition articles have original copy, source links and available art',async()=>{
 const edition=JSON.parse(await readFile('docs/edition.json'))
 const slugs=new Set()
 for(const s of edition.stories) {
   assert.match(s.slug,/^[a-z0-9-]+$/);assert.ok(!slugs.has(s.slug));slugs.add(s.slug)
   assert.ok(s.sources.length&&s.body.length>=3&&s.posts.length)
   for(const [,url] of s.sources)assert.ok(cleanUrl(url))
   for(const p of s.posts)assert.match(p,/^https:\/\/x\.com\/\w+\/status\/\d+$/)
   if(s.art)await access('docs/assets/'+s.art)
 }
})
