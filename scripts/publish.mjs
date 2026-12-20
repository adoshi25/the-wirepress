import {access,readFile,writeFile,rename} from 'node:fs/promises'
import {cleanUrl} from './wire.mjs'
const [filename,...args]=process.argv.slice(2)
if (!filename || !args.includes('--reviewed'))throw Error('Review the sources and copy, then pass a draft path and --reviewed.')
const story=JSON.parse(await readFile(filename,'utf8'))
const edition=JSON.parse(await readFile('docs/edition.json','utf8'))
if(!/^[a-z0-9-]+$/.test(story.slug)||edition.stories.some(s=>s.slug===story.slug))throw Error('Use a unique, simple slug.')
if(!story.sources?.length||!story.sources.every(([name,url])=>name&&cleanUrl(url))||!story.posts?.length||
  !story.posts.every(url=>/^https:\/\/x\.com\/\w+\/status\/\d+$/.test(url))||!story.keys?.length||
  !Array.isArray(story.body)||story.body.length<3||
  ![story.title,story.short,story.section,story.by,story.deck,...story.body].every(v=>typeof v==='string'&&v.trim())||
  !/^\d{4}-\d{2}-\d{2}$/.test(story.date))throw Error('Incomplete story or source data.')
if (story.art) {
  if(!/^[\w-]+\.webp$/.test(story.art)||!story.alt)throw Error('Check artwork and alt text')
  await access('docs/assets/'+story.art)
}
if(args.includes('--lead')&&!story.art)throw Error('Choose an illustrated story for the lead.')
edition.stories.splice(args.includes('--lead')?0:4,0,story)
edition.date=new Date().toLocaleDateString('sv-SE',{timeZone:'Pacific/Honolulu'})
edition.number++
await writeFile('docs/edition.json.tmp',JSON.stringify(edition,null,2)+'\n')
await rename('docs/edition.json.tmp','docs/edition.json')
console.log('Local edition updated. Test and preview before pushing.')
