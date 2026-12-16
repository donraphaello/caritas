import {JSDOM} from 'jsdom'
import assert from 'node:assert/strict'
import worker from './demo.mjs'
const origin='https://caritas-demo.katolsk.workers.dev'
const get=async(path)=>process.argv.includes('--live')?fetch(origin+path):worker.fetch(new Request(origin+path))
const source=await (await get('/demo.js')).text()
const key='caritas-demo-2026-v6'
let session
async function view(path,role=0){
 const html=await (await get(path)).text()
 const {window:w}=new JSDOM(html,{url:origin+path,runScripts:'dangerously',beforeParse(w){Object.defineProperty(w,'crypto',{value:crypto});Object.assign(w,{Response,Request,Blob,TextEncoder,TextDecoder});w.confirm=()=>true;w.alert=msg=>{throw Error(msg)}}})
 if(session){session.role=role;w.sessionStorage.setItem(key,JSON.stringify(session))}
 w.eval(source);await new Promise(r=>setTimeout(r,35))
 const doc=w.document
 assert(doc.querySelector('main'),path+' '+doc.body.textContent.slice(0,110))
 session=JSON.parse(w.sessionStorage.getItem(key))
 const call=async(p,b)=>{const res=await w.demoRequest(p,{body:JSON.stringify(b)});session=JSON.parse(w.sessionStorage.getItem(key));return res}
 return {w,doc,text:doc.querySelector('main').textContent,call}
}
const p='/frivillig'
let v=await view(p)
const target=v.doc.querySelector('#postDialog select[name=target]')
assert.equal(target.value,'')
assert(target.querySelector('option[value="*"]'))
assert(target.querySelector('option[value="Norskkurs"]'))
assert(v.text.includes('Nye lærebøker'))
const msg={op:'groupPost',id:'*',rev:0,value:{title:'Felles',text:'Alle kan se denne'}}
assert.equal((await v.call(p,msg)).status,200)
assert.equal((await v.call(p,msg)).status,409)
v=await view(p,1)
assert(v.text.includes('Alle kan se denne'))
assert(!v.doc.querySelector('#compose'))
assert.equal((await v.call(p,msg)).status,403)
v=await view(p+'?del=personer')
const search=v.doc.querySelector('#findPerson'), group=v.doc.querySelector('#groupFilter')
const rows=Array.from(v.doc.querySelectorAll('details.person'))
assert(rows.length>1)
group.value='Norskkurs'
group.dispatchEvent(new v.w.Event('change'))
assert(rows.some(r=>r.hidden)&&rows.some(r=>!r.hidden))
for(const r of rows)assert.equal(!r.hidden,JSON.parse(r.dataset.groups).includes(group.value))
search.value='ZZZ-ingen-treff'
search.dispatchEvent(new v.w.Event('input'))
assert(rows.every(r=>r.hidden))
assert((await view(p+'?del=prosjekter')).doc.querySelector('#categories'))
v=await view(p+'?del=kurs')
assert.match(v.doc.querySelector('.dates time').textContent,/^\d\d\.\d\d\.\d{4} kl\. \d\d:\d\d/)
assert(!(await view('/bidra')).doc.querySelector('.gift img'))
assert(!source.includes('api.brevo.com'))
console.log('Board, recipient choices, filters, projects, dates and demo isolation OK')
