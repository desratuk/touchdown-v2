// Compile only the project's own guide. A packaged app and an offline reader each get one file.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { marked } from 'marked'

const pages = [
  ['README', 'Start here'],
  ['first-panel', 'First panel'],
  ['more-panels', 'Multi-screen layouts'],
  ['broadcast', 'Connect devices'],
  ['cockpit', 'Live dashboards'],
  ['games', 'Game setup'],
  ['editor', 'Editor reference'],
]
const slug = (text) =>
  text
    .replace(/<[^>]*>/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/ +/g, '-')
const anchors = new Set()
const refs = new Set()
function section(name) {
  const article = readFileSync('docs/' + name + '.md', 'utf8')
  const html = marked
    .parse(article)
    .replace(/<h([1-4])>(.*?)<\/h\1>/g, (_, level, text) => {
      const key = level === '1' ? name : name + '-' + slug(text)
      if (anchors.has(key)) throw Error('Duplicate heading ' + key)
      anchors.add(key)
      return '<h' + level + ' id="' + key + '">' + text + '</h' + level + '>'
    })
    .replace(
      /src="([a-z0-9-]+\.png)"/g,
      (_, image) =>
        'loading="lazy" src="data:image/png;base64,' + readFileSync('docs/' + image).toString('base64') + '"',
    )
    .replace(
      /href="([a-z0-9-]+\.json)"/g,
      (_, file) =>
        'download="' +
        file +
        '" href="data:application/json;base64,' +
        readFileSync('docs/' + file).toString('base64') +
        '"',
    )
    .replaceAll('href="../README.md', 'href="https://github.com/desratuk/touchdown-v2')
    .replace(/href="(?:([A-Za-z0-9-]+)\.md)?(#[a-z0-9-]+)?"/g, (_, page, fragment) => {
      const key = (page || name) + (fragment ? '-' + fragment.slice(1) : '')
      refs.add(key)
      return 'href="#' + key + '"'
    })
  return '<article>' + html + '<a class="top" href="#top">Back to contents ↑</a></article>'
}
const contents = pages.map(([key, title]) => '<a href="#' + key + '">' + title + '</a>').join('')
const chapters = pages.map(([key]) => section(key)).join('\n')
for (const ref of refs) if (!anchors.has(ref)) throw Error('Broken guide link to ' + ref)
const output = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'">
<title>Touchdown · User guide</title><style>
*{box-sizing:border-box}body{margin:0;background:#101417;color:#e3e9ed;font:16px/1.65 system-ui,sans-serif;display:grid;grid-template-columns:248px minmax(0,1fr)}
nav{background:#171d20;border-right:1px solid #313e44;position:sticky;top:0;height:100vh;padding:35px 22px;overflow:auto}
nav strong{display:block;color:#5ce5bc;font-size:25px;letter-spacing:-1px}nav small{display:block;margin:4px 0 20px;color:#bac7cf}
nav a,.top{display:block;text-decoration:none;font-weight:550;border-radius:6px;margin:3px 0;padding:8px 10px;font-size:15px}
nav a{color:#e3e9ed}nav a:hover,nav a:focus{background:#263d39;color:#7ef1d0}
main{width:100%;max-width:1050px;margin:auto;padding:12px clamp(18px,5vw,76px) 90px}
a{color:#73e7c5;text-underline-offset:3px}article{padding:24px 0 40px;border-bottom:1px solid #34505a}
article>p:first-child{font-size:14px;color:#94a3ad}h1,h2,h3{line-height:1.25;letter-spacing:-.03em;scroll-margin-top:26px}
h1{font-size:clamp(30px,4vw,46px);margin-top:22px}h2{font-size:25px;margin-top:42px}h3{font-size:20px;margin-top:28px}
h2:target,h3:target{color:#7cf7d4}li{margin-bottom:10px}li>p{margin:6px 0}strong{color:#fff}
table{display:block;overflow:auto;border-spacing:0;border-collapse:collapse;width:100%;font-size:15px}
td,th{padding:10px 13px;text-align:left;border:1px solid #33434a;vertical-align:top}
thead{background:#203432;color:#83e2c5}tbody tr:nth-child(odd){background:#171f23}
img{display:block;max-width:100%;margin:22px auto;border:1px solid #35444a;border-radius:9px;height:auto}
code{font-size:.9em;padding:.13em .35em;border-radius:4px;background:#28363c;overflow-wrap:anywhere}
pre,blockquote{padding:16px 20px;margin:16px 0;background:#192629;border-left:3px solid #5ce5bc;overflow:auto}
@media(max-width:830px){body{display:block}nav{position:static;height:auto;padding:20px}nav a{display:inline-block}nav small{margin:2px 0 8px}}
@media print{body{display:block;background:white;color:#111;font-size:11pt}main{padding:0;max-width:none}nav,.top{display:none}article+article{break-before:page}a,strong{color:inherit}table{display:table;font-size:9pt}tr,img{break-inside:avoid}td,th{padding:4pt}h2,h3{break-after:avoid}thead,tbody tr:nth-child(odd),pre,code{color:#111;background:#eee}}
</style></head>
<body id="top"><nav aria-label="Contents"><strong>Touchdown</strong><small>User guide · Offline edition</small>${contents}</nav>
<main>${chapters}</main></body></html>`
mkdirSync('dist', { recursive: true })
writeFileSync('ui/guide.html', output)
writeFileSync('dist/Touchdown-User-Guide.html', output)
console.log('Built offline guide with ' + pages.length + ' chapters and ' + anchors.size + ' headings.')
