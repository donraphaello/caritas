import assert from 'node:assert/strict'
import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {JSDOM} from 'jsdom'
const sql=new DatabaseSync(':memory:')
sql.exec(fs.readFileSync('schema.sql','utf8'))
const DB={prepare(s){const stmt=sql.prepare(s);let args=[];return {s,bind(...v){args=v;return this},first(){return stmt.get(...args)},all(){return {results:stmt.all(...args)}},run(){return {meta:stmt.run(...args)}}}},batch(b){return b.map(x=>x.s.startsWith('SELECT')?x.all():x.run())}}
const src=fs.readFileSync('site.mjs','utf8').replace('export default','const worker=')
const init=s=>new Function(s+';return {worker,workbook,readKstud}')()
const {worker,workbook,readKstud}=init(src.replace('await authorized(req,env)','env.user'))
const origin='https://example.org',owner='test@example.org'
const send=(path,body,user=owner)=>worker.fetch(new Request(origin+path,body?{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'Content-Length':String(JSON.stringify(body).length)},body:JSON.stringify(body)}:{}),{DB,user,OWNER:owner})
assert.equal((await init(src).worker.fetch(new Request(origin+'/frivillig'),{DB})).status,403)
async function dom(path,user=owner){
 const res=await send(path,null,user)
 assert.equal(res.status,200,path)
 const w=new JSDOM(await res.text(),{runScripts:'dangerously',url:origin+path,beforeParse(w){w.HTMLDialogElement.prototype.close=function(){this.open=false};w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.fetch=(p,r)=>send(p,JSON.parse(r.body),user);w.alert=m=>{throw Error(m)};w.confirm=()=>true;w.prompt=()=>'01.12.2026 08.12.2026'}}).window
 await new Promise(r=>setTimeout(r,30));let d=w.document
 assert(d.querySelector('h1'),path+' missing title '+d.querySelector('main')?.textContent.slice(0,80))
 return d
}
for(let p of ['/','/bidra','/kontakt','/aktiviteter','/norsk','/frivillig',...['nett','kurs','minside','vakter','personer','plan','tilgang','rediger&id=post:new','rediger&id=page:start','rediger&id=event:new'].map(x=>'/frivillig?del='+x)])await dom(p)
const d=await dom('/frivillig?del=kurs')
d.querySelector('#title').value='Test A1';d.querySelector('#title').dispatchEvent(new d.defaultView.Event('input',{bubbles:true}))
d.querySelector('[data-act=dates]').click()
d.querySelector('[data-act=paste]').click()
d.querySelector('#rows').value='Testnavn\t0123\tOslo\t00000000\tMann\t1990'
d.querySelector('#dialog form button').click()
d.querySelector('[data-person]').click()
d.querySelector('[data-act=save]').click()
await new Promise(r=>setTimeout(r,50))
let {id,data}=sql.prepare('SELECT * FROM courses').get(),c=JSON.parse(data)
assert.equal(c.days.length,2);assert.equal(c.people[0][6][0],'2026-12-01')
for(let a of [true,false]){
 globalThis.DOMParser=d.defaultView.DOMParser
 const imported=await readKstud(workbook(c,a))
 assert.equal(imported.people[0][1],'0123')
 assert.equal(imported.days.length,a?2:0)
 const X=(await import('exceljs')).default
 const w=new X.Workbook;await w.xlsx.load(Buffer.from(await workbook(c,a).arrayBuffer()))
 const s=w.worksheets[0];assert.equal(s.getCell(a?'C6':'B2').value,'0123')
 if(a){assert.equal(s.getCell('I6').value,'x');assert.equal(s.getCell('J6').value,null)}
}
const update={action:'save',id,c:{...c,open:true,info:'Kursinfo'},rev:1}
assert.equal((await send('/frivillig?del=kurs',update)).status,200)
assert.equal((await send('/frivillig?del=kurs',update)).status,409)
assert.equal((await send('/norsk',{action:'apply',id,name:'Example',telephone:'00000000'})).status,200)
assert(!(await (await send('/norsk',{action:'list'})).text()).includes('Testnavn'))
assert((await dom('/')).querySelector('main').textContent.includes('Test A1'))
assert((await dom('/norsk')).querySelector('form'))
const save=(o,u)=>send('/frivillig',o,u)
const editor='ed@example.org'
assert.equal((await save({op:'roles',id:editor,value:['web']})).status,200)
assert.equal((await send('/frivillig?del=kurs',{action:'list'},editor)).status,403)
assert.equal((await send('/frivillig?del=personer',null,editor)).status,403)
const edit={op:'content',id:'page:start',rev:0,state:'draft',value:{title:'Ny tittel',body:'Info'}}
assert.equal((await save(edit,editor)).status,200)
assert(!(await dom('/')).querySelector('main').textContent.includes('Ny tittel'))
assert.equal((await save({...edit,rev:1,state:'live'},editor)).status,403)
assert.equal((await save({...edit,rev:1,state:'live'})).status,200)
assert((await dom('/')).querySelector('main').textContent.includes('Ny tittel'))
let event={op:'content',id:'event:'+crypto.randomUUID(),rev:0,state:'live',value:{title:'Vakt',date:'2099-01-01',time:'12:00',slots:1,place:'Test',scope:'team'}}
assert.equal((await save(event)).status,200)
assert(!(await dom('/')).querySelector('main').textContent.includes('Vakt'))
const join={op:'shift',id:event.id,state:'join'}
assert.equal((await save(join)).status,200);assert.equal((await save(join,editor)).status,400)
assert.equal((await save({...event,rev:1,value:{...event.value,scope:'public'}})).status,200)
assert((await dom('/')).querySelector('main').textContent.includes('Vakt'))
assert.equal((await save({op:'people',value:[['Test',editor,'']]})).status,200)
assert.equal((await save({op:'profile',value:[['Test',owner,'']]},editor)).status,400)
assert.equal((await send('/frivillig',null,'stranger@example.org')).status,403)
console.log('Portal tests OK')