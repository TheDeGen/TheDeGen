import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'

// Count the last 52 weeks of GitHub activity. Only request aggregates,
// never repository names or commit messages. Weeks begin on Monday UTC.
const day = 86400000
const end = new Date()
end.setUTCHours(0,0,0,0)
const start = +end - ((end.getUTCDay()+6)%7 + 51*7)*day
const weeks = Array.from({length:52},(_,i)=>new Date(start+7*i*day))
const fields = weeks.map((date,i)=>{
  const until = new Date(Math.min(+date+7*day-1000, +end+day-1000))
  return `w${i}: contributionsCollection(from:"${date.toISOString()}",to:"${until.toISOString()}"){
    totalCommitContributions contributionCalendar{totalContributions}
  }`
})
const query = `query { user(login:"TheDeGen"){ ${fields.join('\n')} } }`
const data = JSON.parse(execFileSync('gh',['api','graphql','-f','query='+query],{encoding:'utf8'}))
if(data.errors || !data.data?.user) throw Error('GitHub contribution lookup failed')
const series = weeks.map((date,i)=>{
  const w = data.data.user['w'+i]
  const commits = w.totalCommitContributions
  const total = w.contributionCalendar.totalContributions
  if(![commits,total].every(Number.isSafeInteger) || commits<0 || total<commits) throw Error('Inconsistent week '+i)
  return {date,commits,total}
})

const fmt = n => n.toLocaleString('en-US')
const label = date => date.toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}).toUpperCase()
const sum = key => series.reduce((n,w)=>n+w[key],0)
const cream = '#ffedca', orange = '#ff5729'
function plot(offset, key, title, color) {
  const max = Math.max(1,...series.map(w=>w[key]))
  const bars = series.map((w,i)=>{
    // Separate zero-based square-root scales keep quiet weeks visible.
    const h = +(77*Math.sqrt(w[key]/max)).toFixed(2)
    return `<rect x="${i*9}" y="${145-h}" width="6.8" height="${h}" rx="1.5"><title>Week of ${label(w.date)} · ${w[key]} ${title.toLowerCase()}</title></rect>`
  }).join('\n')
  return `<g transform="translate(${offset} 0)" fill="${color}">
  <text y="45" font-family="Arial,sans-serif" font-weight="700" font-size="37">${fmt(sum(key))}<tspan dx="15" fill="${cream}" font-family="monospace" font-weight="400" font-size="22" letter-spacing="1">${title}</tspan></text>
  <path d="M0 146H466M0 67H466" fill="none" stroke="#ffedca" stroke-opacity=".25" stroke-dasharray="2 5"/>
  ${bars}
  </g>`
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="200" viewBox="0 0 1080 200" role="img" aria-labelledby="title desc">
<title id="title">52 weeks on GitHub · ${fmt(sum('commits'))} commit contributions · ${fmt(sum('total'))} total contributions</title>
<desc id="desc">Weekly counts, including the current partial week. Each chart has its own square-root scale. Left shows GitHub commit contributions. Right includes all contributions visible on the public calendar.</desc>
<rect width="1080" height="200" rx="15" fill="#141311"/>
<path d="M540 24V151" stroke="#ffedca" stroke-opacity=".25"/>
${plot(38,'commits','COMMITS',orange)}
${plot(575,'total','TOTAL CONTRIBUTIONS',cream)}
<g fill="${cream}" font-size="18" font-family="monospace" letter-spacing="1">
<text x="38" y="180">52 WEEKS FROM ${label(weeks[0])} ${weeks[0].getUTCFullYear()}</text>
<text x="1042" y="180" text-anchor="end">SEPARATE SQUARE-ROOT SCALES</text>
</g>
</svg>\n`
writeFileSync(new URL('../assets/activity.svg',import.meta.url),svg)
