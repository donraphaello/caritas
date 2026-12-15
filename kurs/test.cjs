const fs=require('fs'),X=require('exceljs'),assert=require('assert/strict')
const src=fs.readFileSync('kurs.mjs','utf8').replace('export default','const worker=')
const {page,workbook,valid,worker}=new Function(src+';return {page,workbook,valid,worker}')()
;(async()=>{
for(const a of [true,false]){
let html=await page(a).text()
new Function(html.split('<script>')[1].split('</script>')[0])
const c={title:'A1',open:false,info:'',limit:12,days:[['2026-12-01','17:00','Fysisk',2],['2026-12-08','17:00','Fysisk',2]],people:[['Ø & Å','0123','Oslo','+4700000000','Mann',1980,['2026-12-08']]]}
assert(valid(c))
let w=new X.Workbook;await w.xlsx.load(Buffer.from(await workbook(c,a).arrayBuffer()))
const s=w.worksheets[0];console.log(s.name,s.getRow(a?6:2).values)
assert.equal(s.getCell(a?'C6':'B2').value,'0123')
if(a){assert.equal(s.getCell('I6').value,null);assert.equal(s.getCell('J6').value,'x');assert.equal(s.getCell('J2').value,'08.12.2026')}
}
console.log((await worker.fetch(new Request('https://example.org/admin'),{})).status)
})()
const {JSDOM}=require('jsdom')
const db=new (require('node:sqlite').DatabaseSync)(':memory:')
db.exec(`CREATE TABLE courses(id TEXT PRIMARY KEY, rev INTEGER, data TEXT NOT NULL);
CREATE TABLE requests(id INTEGER PRIMARY KEY, course TEXT, data TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(course,data));`)
const DB={prepare(sql){let p=db.prepare(sql),args=[];return {sql,bind(...a){args=a;return this},all(){return {results:p.all(...args)}},first(){return p.get(...args)},run(){return {meta:p.run(...args)}}}},batch(arr){return arr.map(p=>p.sql.startsWith('SELECT')?p.all():p.run())}}
const local=new Function(src.replace('!await authorized(req,env)','false')+';return worker')()
const origin='https://example.org'
const send=(path,body)=>local.fetch(new Request(origin+path,{method:'POST',body:JSON.stringify(body),headers:{Origin:origin,'Content-Type':'application/json'}}),{DB})
;(async()=>{
const dom=new JSDOM(await page(true).text(),{url:origin+'/admin',runScripts:'dangerously',beforeParse(w){w.fetch=(path,opts)=>send(path,JSON.parse(opts.body));w.confirm=()=>true;w.prompt=()=>'01.12.2026 08.12.2026';w.alert=msg=>{throw Error(msg)}}})
const w=dom.window,d=w.document,tick=()=>new Promise(r=>setTimeout(r,30))
await tick()
function input(id,v){let el=d.getElementById(id);el.value=v;el.dispatchEvent(new w.Event('input',{bubbles:true}))}
function click(a){d.querySelector('[data-act="'+a+'"]').click()}
input('title','Test');click('dates');click('save');await tick()
assert.equal(db.prepare('SELECT count(*) n FROM courses').get().n,1)
let row=db.prepare('SELECT * FROM courses').get(),c=JSON.parse(row.data)
assert.equal(c.days.length,2)
c.open=true;c.info='Test'
const save={action:'save',id:row.id,rev:1,c}
assert.equal((await send('/admin',save)).status,200)
assert.equal((await send('/admin',save)).status,409)
assert.equal((await (await send('/norsk',{action:'list'})).json()).length,1)
assert.equal((await send('/norsk',{action:'apply',id:row.id,name:'Test',telephone:'00000000'})).status,200)
assert.equal((await send('/admin',{...save,rev:2,remove:1})).status,200)
assert.equal(db.prepare('SELECT count(*) n FROM requests').get().n,0)
console.log('Integration OK')
})()