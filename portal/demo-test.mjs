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
let v=await view('/')
assert(v.text.includes('Finn norskkurs')&&v.text.includes('Språkkafé')&&v.text.includes('Aktuelt'))
assert(!v.text.includes('Planlegging for norsklærerne'))
v=await view('/norsk')
assert.equal(v.doc.querySelectorAll('form').length,2)
assert(v.text.includes('venteliste'))
const p='/frivillig',course=p+'?del=kurs'
assert.equal((await v.call('/norsk',{action:'apply',id:'kurs-1',person:['Test','0151','Oslo','00000000','Mann',1981,'test@example.org']})).status,200)
v=await view(p)
assert(v.text.includes('5 på venteliste')&&v.text.includes('Planlegging for norsklærerne'))
v=await view(course)
assert.equal(v.doc.querySelectorAll('tbody tr').length,14)
assert.equal(v.doc.querySelectorAll('[data-person]').length,168)
const list=await (await v.call(course,{action:'list'})).json()
let x=list.courses[0],c=JSON.parse(x.data);c.title='Eksempel lagret'
assert.equal((await v.call(course,{action:'save',id:x.id,c,rev:1})).status,200)
assert((await view(course)).text.includes('Eksempel lagret'))
for(const part of ['personer','minside','plan','nett','tilgang','rediger&id=page:start','rediger&id=post:new','rediger&id=event:new','vakter'])assert((await view(p+'?del='+part)).doc.querySelector('main h1'))
v=await view(p+'?del=vakter',1)
assert(v.text.includes('Mine vakter'))
const id=session.state.contents[0].id
assert.equal((await v.call(p,{op:'shift',id,state:'join'})).status,200)
assert.equal((await v.call(p,{op:'shift',id,state:'join'})).status,400)
assert.equal((await v.call(course,{action:'list'})).status,403)
v=await view(p,3)
assert.equal((await v.call(p,{op:'content',id:'page:start',value:{title:'Byttet tittel'},state:'live',rev:0})).status,200)
assert((await view('/')).text.includes('Byttet tittel'))
v=await view(course,2)
assert(!v.doc.querySelector('#title')&&!v.doc.querySelector('[data-act="reports"]'))
assert.equal((await (await v.call(course,{action:'list'})).json()).courses.length,2)
v=await view('/deltaker')
assert.equal((await v.call('/deltaker',{code:'1'.repeat(32)})).status,200)
session=null
assert(!(await view('/')).text.includes('Byttet tittel'))
console.log('Demo OK: public, admin, courses, shifts, posts, roles, isolation')