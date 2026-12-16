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
const update={action:'save',id,c:{...c,limit:2,days:[...c.days,['2099-01-01','18:00','Fysisk',2]],teachers:['teacher@example.org'],open:true,info:'Kursinfo'},rev:1}
assert.equal((await send('/frivillig?del=kurs',update)).status,200)
assert.equal((await send('/frivillig?del=kurs',update)).status,409)
const who='teacher@example.org',cp='/frivillig?del=kurs'
const signup=await send('/norsk',{action:'apply',id,person:['Example','0123','Oslo','00000000','Mann',1981,'student@example.org']})
assert.equal(signup.status,200)
const {code}=await signup.json()
const mine=(more={})=>send('/deltaker',{code,...more})
assert.equal((await (await mine()).json())[0].pending,undefined)
await send('/frivillig',{op:'roles',id:who,value:['teacher']})
const teacher=await dom(cp,who)
assert(!teacher.querySelector('[data-act="approve:1"]'))
assert(!teacher.querySelector('#title')&&!teacher.querySelector('[data-act=reports]'))
assert(!(await (await send(cp,{action:'list'},who)).text()).includes('0123'))
assert.equal((await send(cp,update,who)).status,403)
assert.equal((await send(cp,{action:'approve',id,request:1,rev:3},who)).status,403)
assert.equal((await send(cp,{action:'message',message:'Lekser',rev:3,id},who)).status,200)
assert.equal((await mine({id,date:'2099-01-01',absent:true})).status,200)
const students=await (await mine()).json()
assert.equal(students[0].messages[0].text,'Lekser')
assert.equal(students[0].absent.length,1)
assert(!JSON.stringify(students).includes('Testnavn'))
assert.equal((await mine({code:'f'.repeat(32)})).status,400)
assert(!(await (await send('/norsk',{action:'list'})).text()).includes('Lekser'))
const calls=[]
globalThis.fetch=async (url,opts)=>{
 assert.equal(url,'https://api.brevo.com/v3/smtp/email')
 const p=JSON.parse(opts.body)
 calls.push(p)
 return Response.json({messageIds:p.messageVersions.map((v,i)=>String(i))},{status:201})
}
const post=(path,b,user=owner)=>worker.fetch(new Request(origin+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'Content-Length':String(JSON.stringify(b).length)},body:JSON.stringify(b)}),{DB,user,OWNER:owner,BREVO_API_KEY:'fake'})
const msg={action:'message',message:'Test',notify:true,id,rev:5}
assert.equal((await post(cp,msg,who)).status,200)
assert.equal((await post(cp,msg,who)).status,409)
assert.equal(calls.length,1)
assert(calls[0].messageVersions.some(m=>m.to[0].email==='student@example.org'))
assert((await (await mine({id,muted:true})).json())[0].muted)
await post(cp,{...msg,rev:7},who)
assert(!calls[1]?.messageVersions.some(m=>m.to[0].email==='student@example.org'))
for(const email of ['a@example.org','b@example.org','c@example.org']){
 sql.prepare("INSERT INTO staff(email,roles) VALUES (?, '[]')").run(email)
 sql.prepare("INSERT INTO directory(name,email) VALUES ('Test',?)").run(email)
 sql.prepare("INSERT INTO portal_records(key,value) VALUES (?,?)").run('profile:'+email,JSON.stringify({tasks:['Norskkurs']}))
}
sql.prepare("INSERT INTO portal_records(key,value) VALUES (?,?)").run('mute:c@example.org',JSON.stringify({muted:true}))
const gp={op:'groupPost',id:'Norskkurs',rev:0,value:{title:'Gruppe',text:'Privat test',notify:'on'}}
assert.equal((await post('/frivillig',gp,who)).status,403)
const first=await post('/frivillig',gp)
assert.equal(first.status,200)
assert.match((await first.json()).status,/mottatt 2/)
assert.equal((await post('/frivillig',gp)).status,409)
assert.deepEqual(calls.at(-1).messageVersions,[{to:[{email:'a@example.org'}]},{to:[{email:'b@example.org'}]}])
assert(!calls.at(-1).to)
assert(!(await (await send('/frivillig',null,who)).text()).includes('Privat test'))
assert(!(await (await send('/frivillig')).text()).includes('Privat test'))
assert((await (await send('/frivillig',null,'a@example.org')).text()).includes('Privat test'))
assert.equal((await post('/frivillig',{...gp,id:'*'})).status,200)
assert.deepEqual(calls.at(-1).messageVersions.map(v=>v.to[0].email).sort(),['a@example.org','b@example.org',who,owner].sort())
globalThis.fetch=async()=>new Response('',{status:401})
assert.match((await (await post('/frivillig',{...gp,rev:1})).json()).status,/avviste/)
console.log('Brevo mock tests OK')
