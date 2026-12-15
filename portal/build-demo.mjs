import {readFileSync,writeFileSync} from 'node:fs'
// Derive the entire public and private interface from the production module.
export function makeDemo(source,clientCode,serverCode){
 const cut=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i+1);if(i<0||j<0)throw Error('Missing section: '+a);return source.slice(i,j)}
 const common=cut('const headers=', 'async function authorized')+cut('const str=', 'const manifest=')
 const safe=common.replaceAll('await fetch(', 'await window.demoRequest(').replace(/if\('serviceWorker' in navigator\).*?\n/,'\n')
 if(safe.includes('await fetch(')||!safe.includes('function workspace')||!safe.includes('function front('))throw Error('Review portal compatibility')
 const bundle='(function(){\n'+safe+'\n'+cut('const css=', 'const logo=')+'\n'+clientCode+'\n})();'
 return cut('const asset=', 'export default')+cut('const logo=', 'const vippsPNG=')+'\nconst bundle='+JSON.stringify(bundle)+'\n'+serverCode
}
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
writeFileSync(new URL('demo.mjs',import.meta.url),makeDemo(read('site.mjs'),read('demo-client.js'),read('demo-http.js')))
