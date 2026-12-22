// Public X timelines through FxEmbed when direct X API search is unconfigured.
import {cleanUrl,posted,topics} from './links.js'
import {hour,observation,validCounts,validNumber} from './ranking.js'
export const feeds=['AP','Reuters','BBCWorld','AJEnglish','NPR','guardian','business','WSJ',
  'nature','ScienceMagazine','NASA','NatGeo','TheVerge','Variety','THR','AP_Sports','espn','BBCSport',
  'SpaceX','USGS','UN','NobelPrize','OpenAI','AnthropicAI','GoogleDeepMind','FIFAcom','NBA','Olympics',
  'NASAWebb','BBCBreaking','UNICEF','WHO','premierleague','FabrizioRomano','NFL','Billboard',
  'RollingStone','MrBeast','karpathy','sama','elonmusk','sundarpichai','WhiteHouse','POTUS']
export const base='https://api.fxtwitter.com/2/'
export const timeline=(handle,kind='statuses')=>base+'profile/'+handle+'/'+(kind==='statuses'?'statuses?count=20':kind)

export function fxPost(status,now) {
  const user=status?.author?.screen_name
  const id=status?.id
  const when=posted(id)
  if (typeof id!=='string' || !/^\w{1,15}$/.test(user||'') || !(when<=now && when>now-48*hour) ||
    status.possibly_sensitive || status.author.protected || status.type!=='status') return
  const counts=[status.likes,status.reposts,status.quotes,status.replies]
  const views=status.views
  if (validCounts(counts) || validNumber(views))
    return observation(null,{id,user,when,counts,views,via:'FxEmbed',sampled:now})
}

export function feedItems(data,handle,now) {
  const out=[]
  if (data?.code!==200 || !Array.isArray(data.results)) return out
  for (const status of data.results) {
    const post=fxPost(status,now)
    if (!post || post.user.toLowerCase()!==handle.toLowerCase() || status.replying_to || status.reposted_by) continue
    const native=status.article?.title
    const external=status.raw_text?.facets?.find(f=>f.type==='url' && f.replacement?.startsWith('https://'))
    const card=cleanUrl(status.card?.url || external?.replacement)
    const linked=!native && card?.startsWith('https://') && !/(^|\.)(x\.com|twitter\.com|t\.co)$/i.test(new URL(card).hostname)
    const url=linked ? card : 'https://x.com/'+post.user+'/status/'+post.id
    const tag=status.raw_text?.facets?.find(f=>f.type==='hashtag')?.display
    const kind=status.media?.videos?.length ? 'Video' : status.media?.photos?.length ? 'Photo' : 'Post'
    const subject=tag || topics(status.text)
    const title=native || (linked && status.card?.title) || (subject ? kind+' · '+subject : kind+' by @'+post.user)
    if (typeof title!=='string') continue
    const label=title.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()
    if (!label) continue
    out.push({key:'x-'+post.id,url,title:label.length>116 ? label.slice(0,114).replace(/\s+\S*$/,'')+'…' : label,
      source:'@'+post.user,posts:[post]})
  }
  return out
}
