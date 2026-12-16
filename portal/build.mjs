import {readFileSync,writeFileSync} from 'node:fs'
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n')
const source=read('site.mjs')
function cut(a,b){
 const i=source.indexOf(a), j=source.indexOf(b,i+1)
 if(i<0||j<0)throw Error('Mangler del i site.mjs: '+a)
 return source.slice(i,j)
}
const common=cut('const headers=', 'async function authorized')+cut('const str=', 'const manifest=')
const safe=common.replace(/async function notifyGroup[\s\S]*?(?=const everyone=)/,"async function notifyGroup(db,key,list){return 'Demo · '+recipients(list).length+' mottakere. Ingen e-post sendt.'}\n")
 .replaceAll('await fetch(', 'await window.demoRequest(')
 .replace(/^ if\('serviceWorker' in navigator\).*?\n/m,'')
 .replace('guest?location.pathname','guest?window.demoRoute.pathname')
 .replace('location.assign(data)','window.demoGo(data)')
 .replace('src="/vipps.png"','')
if(/\bfetch\(|BREVO_API_KEY|api\.brevo\.com|serviceWorker/.test(safe)||!safe.includes('function workspace'))throw Error('Kontroller demokoden')
const bundle='(function(){\n'+safe+cut('const css=', 'const logo=')+read('demo-client.js')+'})();'
const js='window.demoRoute=new URL(location.href)\nwindow.demoGo=value=>location.assign(value);\n'+bundle
const worker=cut('const asset=', 'export default')+cut('const logo=', 'const vippsPNG=')+'\nconst bundle='+JSON.stringify(js)+'\n'+read('demo-http.js')
writeFileSync(new URL('demo.mjs',import.meta.url),worker)
const logo=JSON.parse(cut('const logo=', 'const ico=').slice('const logo='.length))
const html=read('demo-shell.txt')+bundle.replace('src="/logo.webp"','src="data:image/webp;base64,'+logo+'"')+'</script></body></html>'
writeFileSync(new URL('Caritas-v6.html',import.meta.url),html)
