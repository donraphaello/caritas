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
const update={action:'save',id,c:{...c,days:[...c.days,['2099-01-01','18:00','Fysisk',2]],teachers:['teacher@example.org'],open:true,info:'Kursinfo'},rev:1}
assert.equal((await send('/frivillig?del=kurs',update)).status,200)
assert.equal((await send('/frivillig?del=kurs',update)).status,409)
const who='teacher@example.org',cp='/frivillig?del=kurs'
const signup=await send('/norsk',{action:'apply',id,person:['Example','0123','Oslo','00000000','Mann',1981,'student@example.org']})
assert.equal(signup.status,200)
const {code}=await signup.json()
const mine=(more={})=>send('/deltaker',{code,...more})
assert.equal((await (await mine()).json())[0].pending,true)
await send('/frivillig',{op:'roles',id:who,value:['teacher']})
const teacher=await dom(cp,who)
assert(teacher.querySelector('[data-act="approve:1"]'))
assert(!teacher.querySelector('#title')&&!teacher.querySelector('[data-act=reports]'))
assert(!(await (await send(cp,{action:'list'},who)).text()).includes('0123'))
assert.equal((await send(cp,update,who)).status,403)
assert.equal((await send(cp,{action:'approve',id,request:1,rev:2,when:'2026-12-01'},who)).status,200)
assert.equal((await send(cp,{action:'message',message:'Lekser',rev:3,id},who)).status,200)
assert.equal((await mine({id,date:'2099-01-01',absent:true})).status,200)
const students=await (await mine()).json()
assert.equal(students[0].messages[0].text,'Lekser')
assert.equal(students[0].absent.length,1)
assert(!JSON.stringify(students).includes('Testnavn'))
assert.equal((await mine({code:'f'.repeat(32)})).status,400)
assert(!(await (await send('/norsk',{action:'list'})).text()).includes('Lekser'))
const admin=await dom(cp)
admin.querySelector('[data-act=reports]').click()
assert(admin.querySelector('[data-act="attendance:0"]'))
assert.equal((await send('/bidra',{op:'volunteer',value:{name:'Vol',phone:'00000000',email:'vol@example.org',tasks:['Eldre'],languages:'Norsk'}})).status,200)
const people=await dom('/frivillig?del=personer')
const app=people.querySelector('form[data-op=applyReview]')
assert(app)
assert.equal((await send('/frivillig',{op:'applyReview',id:app.dataset.id,rev:1,value:{tasks:['Eldre']}})).status,200)
assert.equal(sql.prepare("SELECT count(*) n FROM portal_records WHERE key LIKE 'application:%'").get().n,0)
assert((await dom('/frivillig?del=personer')).querySelector('main').textContent.includes('✓'))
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
assert.equal((await save({...event,rev:1,value:{...event.value,scope:'public',signup:'on',history:'anonymous'}})).status,200)
assert((await dom('/')).querySelector('main').textContent.includes('Vakt'))
assert.equal((await save({op:'people',value:[['Test',editor,'']]})).status,200)
assert.equal((await save({op:'profile',value:[['Test',owner,'']]},editor)).status,400)
assert.equal((await send('/frivillig',null,'stranger@example.org')).status,403)
assert.equal((await send('/aktiviteter',{op:'guest',id:event.id,value:{name:'Gjest',email:'guest@example.org'}})).status,200)
assert((await dom('/frivillig?del=plan')).querySelector('main').textContent.includes('Gjest'))
assert.equal((await save({op:'tally',id:event.id,rev:1,value:{total:9}})).status,200)
await save({op:'roles',id:editor,value:['events']})
assert(!(await dom('/frivillig?del=plan',editor)).querySelector('main').textContent.includes('Gjest'))
assert.equal((await save({...event,rev:2},editor)).status,403)
sql.exec("UPDATE portal_records SET value=json_set(value,'$.until','2020-01-01') WHERE key LIKE 'guest:%'")
await worker.scheduled(null,{DB})
const saved=sql.prepare("SELECT value FROM portal_records WHERE key LIKE 'guest:%'").get().value
assert(!saved.includes('Gjest')&&JSON.parse(saved).count===1&&JSON.parse(saved).total===9)
const second=await send(cp,{action:'save',c:{...c,title:'Andre kurs',info:'Kurs',open:true,people:[],teachers:[]}})
const id2=await second.json()
assert.equal((await send('/norsk',{action:'apply',id:id2,person:['Example','0123','Oslo','00000000','Mann',1981,'student@example.org'],reuse:code})).status,200)
assert.equal((await (await mine()).json()).length,2)
assert.equal((await (await send(cp,{action:'list'},who)).json()).courses.length,1)
console.log('Portal tests OK')