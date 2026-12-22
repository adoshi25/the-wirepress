export function cleanUrl(input) {
  try {
    const u = new URL(input)
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || !u.hostname.includes('.') || u.port) return
    u.hash=''
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|taid$|s_cid$|cmpid$|at_medium$|at_campaign$|fbclid|gclid|ref$|smid|unlocked_article_code|st$|token|auth|access[-_]?token$|sharetype$)/i.test(key)) u.searchParams.delete(key)
    }
    u.searchParams.sort()
    return u.href
  } catch { return }
}
export function posted(id) {
  if (!/^\d{17,20}$/.test(id)) return NaN
  return Number((BigInt(id) >> 22n) + 1288834974657n)
}
// Pick a few names or tags to describe a native post without reproducing its text.
export function topics(text) {
  const names=(text||'').replace(/https?:\/\/\S+/g,' ').match(/(?:[#@][\p{L}\p{N}_]+|\b\p{Lu}[\p{L}\d.-]*(?: +(?:of +|the +)?\p{Lu}[\p{L}\d.-]*){0,3})/gu)||[]
  const unique=new Set(names.filter(t=>t.length>2 && t.length<=44 &&
    !/^(?:the|watch|listen|live|breaking|news|update|this|new|today|yesterday|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|what|how|read|exclusive|from|after|here|more|just|now|for|that|our|these|his|her|and|with|but|they|their|some|video|photo)$/i.test(t)))
  return [...unique].slice(0,3).join(' · ')
}
