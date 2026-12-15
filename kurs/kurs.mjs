const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}
const json=(v,status=200)=>Response.json(v,{status,headers})
async function authorized(req,env){
 try{
 const [a,b,s]=(req.headers.get('Cf-Access-Jwt-Assertion')||'').split('.')
 const decode=x=>Uint8Array.from(atob(x.replaceAll('-','+').replaceAll('_','/')),v=>v.charCodeAt(0))
 const parse=x=>JSON.parse(new TextDecoder().decode(decode(x)))
 const h=parse(a),p=parse(b),iss='https://raspy-union-a701.cloudflareaccess.com'
 if(h.alg!=='RS256'||p.iss!==iss||!Array.isArray(p.aud)||!p.aud.includes(env.AUD)||!(p.exp>Date.now()/1000)||p.nbf>Date.now()/1000||!p.email)return false
 const {keys}=await (await fetch(iss+'/cdn-cgi/access/certs')).json()
 const key=await crypto.subtle.importKey('jwk',keys.find(k=>k.kid===h.kid),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
 return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(a+'.'+b))
 }catch{return false}
}
const str=(v,max=100)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f]/.test(v)
const phone=v=>str(v,24)&&/^\+?[\d -]{6,23}$/.test(v)
function valid(c){
 return str(c.title)&&Number.isInteger(c.limit)&&c.limit>0&&c.limit<=200&&typeof c.open==='boolean'&&typeof c.info==='string'&&c.info.length<=1500&&(!c.open||str(c.info,1500))&&
 Array.isArray(c.days)&&c.days.length<=150&&c.days.every(([date,time,type,h],i)=>/^\d{4}-\d\d-\d\d$/.test(date)&&new Date(date).toISOString().startsWith(date)&&(!i||date>c.days[i-1][0])&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&['Fysisk','Digitalt'].includes(type)&&Number.isFinite(h)&&h>0&&h<=24)&&
 Array.isArray(c.people)&&c.people.length<=200&&c.people.every(([name,z,telCity,t,g,y,a])=>str(name)&&/^\d{4}$/.test(z)&&str(telCity)&&phone(t)&&['Kvinne','Mann'].includes(g)&&Number.isInteger(y)&&y>=1900&&y<=new Date().getFullYear()&&Array.isArray(a)&&a.length<=c.days.length&&a.every(v=>c.days.some(d=>d[0]===v)))
}
export default {async fetch(req,env){
 const url=new URL(req.url),admin=url.pathname==='/admin',db=env.DB
 if(!admin&&!['/','/norsk'].includes(url.pathname))return json('Ukjent side',404)
 if(admin&&!await authorized(req,env))return json('Logg inn på nytt',403)
 if(req.method==='GET')return page(admin)
 if(req.method!=='POST'||req.headers.get('Origin')!==url.origin||req.headers.get('Content-Type')!=='application/json')return json('Avvist',403)
 if(+req.headers.get('Content-Length')>(admin?800000:1024))return json('For stor forespørsel',413)
 try{
 const {action,id,c,rev,name,telephone,remove}=await req.json()
 if(!admin){
 if(action==='list')return json((await db.prepare("SELECT id,json_extract(data,'$.title') title,json_extract(data,'$.info') info,json_array_length(data,'$.people')>=json_extract(data,'$.limit') atCapacity FROM courses WHERE json_extract(data,'$.open')=1").all()).results)
 if(action!=='apply'||!str(name)||!phone(telephone)||!str(id))return json('Kontroller navn og telefon',400)
 const r=await db.prepare("INSERT OR IGNORE INTO requests(course,data) SELECT id,? FROM courses WHERE id=? AND json_extract(data,'$.open')=1").bind(JSON.stringify([name.trim(),telephone.trim()]),id).run()
 if(!r.meta.changes&&!await db.prepare("SELECT id FROM courses WHERE id=? AND json_extract(data,'$.open')=1").bind(id).first())return json('Påmeldingen er stengt',409)
 return json('Påmeldingen er mottatt. Vi tar kontakt om plass.')
 }
 if(action==='list'){
 const [courses,requests]=await db.batch([db.prepare('SELECT * FROM courses ORDER BY rowid DESC'),db.prepare('SELECT * FROM requests ORDER BY id')])
 return json({courses:courses.results,requests:requests.results})
 }
 if(action==='save'&&valid(c)){
 const key=id||crypto.randomUUID()
 const q=id?db.prepare('UPDATE courses SET data=?,rev=rev+1 WHERE id=? AND rev=?').bind(JSON.stringify(c),key,rev):db.prepare('INSERT INTO courses VALUES (?,1,?)').bind(key,JSON.stringify(c))
 const batch=[q]
 if(remove)batch.push(db.prepare('DELETE FROM requests WHERE course=? AND id=? AND changes()=1').bind(key,remove))
 const [r]=await db.batch(batch)
 return r.meta.changes?json(key):json('Kurset er endret i en annen fane. Last siden på nytt før du fortsetter.',409)
 }
 return json('Kontroller kurs, samlinger og deltakerfelt.',400)
 }catch{return json('Kunne ikke fullføre. Kontroller feltene og prøv igjen.',400)}
}}

function workbook(c,attendance){
 const fields=['Navn','Postnummer','Poststed','Telefon','Kjønn','Fødselsår']
 const rows=attendance?[
 [null,'name','zip','city','phoneNumber','gender','yearOfBirth'],
 ...['date','time','type','hours'].map((key,i)=>[key,...(i===3?fields:Array(6).fill(null)),['Dato','Starttid','Hvordan er samlingen gjennomført?','Timer'][i],...c.days.map(d=>i===0?d[0].split('-').reverse().join('.'):d[i])])
 ]:[fields]
 for(const p of c.people)rows.push(attendance?[0,...p.slice(0,6),null,...c.days.map(d=>p[6].includes(d[0])?'x':null)]:p.slice(0,6))
 const name=attendance?'Fremmøte':'Deltakere'
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 function col(n){return n?col(Math.floor((n-1)/26))+String.fromCharCode(65+(n-1)%26):''}
 const ns='http://schemas.openxmlformats.org/',sheet=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships'
 const link=(type,target)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>'
 const widths=attendance?[0,28,12,16,18,11,12,34,...c.days.map(()=>13)]:[28,13,16,18,12,12]
 return zip({
 '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':link('officeDocument','xl/workbook.xml'),
 'xl/workbook.xml':'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="'+name+'" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheet+'"><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'" ht="'+(attendance&&!i?0:21)+'" customHeight="1">'+r.map((v,j)=>v==null?'':'<c r="'+col(j+1)+(i+1)+'" t="'+(typeof v==='number'?'n':'str')+'"><v>'+esc(v)+'</v></c>').join('')+'</row>').join('')+'</sheetData></worksheet>'
 })
}
// Store uncompressed OOXML parts with CRC32 and a central directory.
function zip(files){
 const enc=new TextEncoder(),parts=[],dir=[]
 const u=n=>[n&255,n>>>8&255],l=n=>[...u(n),...u(n>>>16)]
 let offset=0
 for(const [path,xml] of Object.entries(files)){
 const n=enc.encode(path),b=enc.encode(xml);let crc=-1
 for(const v of b){crc^=v;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 const h=[...u(20),...l(0),...u(0),...u(33),...l(~crc),...l(b.length),...l(b.length),...u(n.length),...u(0)]
 const start=Uint8Array.from([...l(0x04034b50),...h,...n])
 parts.push(start,b);dir.push(...l(0x02014b50),...u(20),...h,...l(0),...u(0),...l(0),...l(offset),...n)
 offset+=start.length+b.length
 }
 const end=Uint8Array.from([...dir,...l(0x06054b50),...l(0),...u(parts.length/2),...u(parts.length/2),...l(dir.length),...l(offset),...u(0)])
 return new Blob([...parts,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
async function client(admin){
 const $=id=>document.getElementById(id),main=$('main')
 const e=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 async function api(action,body={}){
 const r=await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body})})
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Logg inn igjen i en ny fane før du lagrer.')
 const data=await r.json();if(!r.ok)throw Error(data);return data
 }
 window.onunhandledrejection=ev=>alert(ev.reason.message)
 const field=(label,id,v='',attr='')=>'<label>'+label+'<input id="'+id+'" value="'+e(v)+'" '+attr+'></label>'
 const btn=(label,action,secondary=true)=>'<button type="button" class="'+(secondary?'light':'')+'" data-act="'+action+'">'+label+'</button>'
 if(!admin){
 const courses=await api('list')
 main.innerHTML='<h1>Norskkurs</h1>'+(courses.length?courses.map((c,i)=>'<form><h2>'+e(c.title)+'</h2><p>'+e(c.info)+'</p>'+(c.atCapacity?'<strong>Fullt · venteliste</strong>':'')+'<div class="line">'+field('Fullt navn','n'+i,'','required maxlength="100" autocomplete="name"')+field('Telefon','t'+i,'','required type="tel" autocomplete="tel"')+'</div><p>Caritas Hønefoss bruker navn og telefon for å følge opp påmeldingen. Du får beskjed om plass.</p><button>'+(c.atCapacity?'Sett meg på venteliste':'Meld meg på')+'</button></form>').join(''):'<p>Ingen kurs er åpne for påmelding akkurat nå.</p>')
 document.querySelectorAll('form').forEach((f,i)=>f.onsubmit=async ev=>{ev.preventDefault();f.querySelector('button').disabled=true;try{f.textContent=await api('apply',{id:courses[i].id,name:$('n'+i).value,telephone:$('t'+i).value})}finally{if(f.querySelector('button'))f.querySelector('button').disabled=false}})
 return
 }
 let list,requests,c,id,rev,dirty=false,busy=false,remove=null
 const labels=['Navn','Postnummer','Poststed','Telefon','Kjønn','Fødselsår']
 window.onbeforeunload=ev=>{if(dirty){ev.preventDefault();ev.returnValue=true}}
 async function load(key){
 const data=await api('list');list=data.courses;requests=data.requests;openCourse(key??list[0]?.id)
 }
 function openCourse(key){
 const row=list.find(x=>x.id===key)
 id=row?.id;rev=row?.rev;remove=null;dirty=false
 c=row?JSON.parse(row.data):{title:'',info:'',limit:15,open:false,days:[],people:[]}
 render()
 }
 function changed(){dirty=true;$('status').textContent='Ulagrede endringer'}
 function render(){
 const queue=requests.filter(q=>q.course===id&&q.id!==remove)
 main.innerHTML='<div class="line"><select id="course"><option value="">Nytt kurs</option>'+list.map(x=>'<option value="'+e(x.id)+'" '+(x.id===id?'selected':'')+'>'+e(JSON.parse(x.data).title)+'</option>').join('')+'</select>'+btn('+ Nytt kurs','new')+'<a href="/norsk" target="_blank">Se påmeldingssiden ↗</a></div>'+
 '<div class="bar"><b id="status">'+(dirty?'Ulagrede endringer':id?'Lagret':'Nytt kurs')+'</b>'+btn('Lagre kurs','save',false)+'</div>'+
 '<h1>'+e(c.title||'Nytt norskkurs')+'</h1><div class="line">'+field('Kursnavn og semester','title',c.title,'maxlength="100"')+field('Plasser','limit',c.limit,'type="number" min="1" max="200"')+'</div>'+
 '<details '+(c.open?'open':'')+'><summary>Påmelding · '+(c.open?'åpen':'stengt')+'</summary><label>Offentlig kursinformasjon med tid, sted, kontakt og personvern<textarea id="info" maxlength="1500">'+e(c.info)+'</textarea></label><label><input type="checkbox" id="publish" '+(c.open?'checked':'')+'> Åpne påmelding på /norsk ved lagring</label><p>Ved full kapasitet kan man melde seg på venteliste. Alle forespørsler behandles manuelt.</p></details>'+
 (queue.length?'<h2>Påmeldinger ('+queue.length+')</h2>'+queue.map(q=>'<div class="line">'+e(JSON.parse(q.data).join(' · '))+' '+btn('Fyll ut deltaker','accept:'+q.id)+btn('Fjern','reject:'+q.id)+'</div>').join(''):'')+
 '<h2>Samlinger ('+c.days.length+')</h2><div class="line">'+field('Dato','date','','type="date"')+field('Start','time',c.days.at(-1)?.[1]||'17:00','type="time"')+field('Timer','hours',c.days.at(-1)?.[3]||2,'type="number" step=".25" min=".25"')+'<select id="type"><option>Fysisk</option><option>Digitalt</option></select>'+btn('Legg til','day')+btn('Flere datoer','dates')+'</div><div class="line">'+c.days.map(([date,t,m,h],i)=>btn(date.split('-').reverse().join('.')+' · '+t+' · '+h+' t · '+m+' ×','delday:'+i)).join('')+'</div>'+
 '<h2>Deltakere og oppmøte ('+c.people.length+'/'+c.limit+')</h2><div class="line">'+btn('+ Deltaker','add')+btn('Lim inn fra Excel','paste')+'</div>'+
 '<div class="scroll"><table><thead><tr><th>Navn</th><th>Timer</th>'+c.days.map(d=>'<th>'+d[0].slice(5).split('-').reverse().join('.')+'</th>').join('')+'</tr></thead><tbody>'+c.people.map((p,i)=>'<tr><td>'+btn(e(p[0]),'edit:'+i)+'</td><td id="sum'+i+'">'+sum(p)+'</td>'+c.days.map(([date],j)=>'<td><input aria-label="'+e(p[0]+' '+date)+'" type="checkbox" data-person="'+i+'" data-day="'+j+'" '+(p[6].includes(date)?'checked':'')+'></td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
 '<h2>Rapportering til KStud</h2><p>Kontroller alle datoer. Tom rute betyr fravær. Lagre før nedlasting.</p><div class="line">'+btn('1. Deltakere.xlsx','people')+btn('2. Fremmote.xlsx','attendance')+'</div>'
 $('course').onchange=ev=>{if(!dirty||confirm('Forkaste ulagrede endringer?'))openCourse(ev.target.value);else ev.target.value=id||''}
 }
 function sum(p){return c.days.reduce((a,d)=>a+(p[6].includes(d[0])?d[3]:0),0)}
 main.oninput=({target:t})=>{
 if(t.dataset.person!=null){const i=t.dataset.person,p=c.people[i],d=c.days[t.dataset.day][0];p[6]=t.checked?[...p[6],d]:p[6].filter(x=>x!==d);$('sum'+i).textContent=sum(p)}
 else if(['title','info','limit','publish'].includes(t.id)){c[t.id==='publish'?'open':t.id]=t.id==='limit'?Number(t.value):t.id==='publish'?t.checked:t.value}
 else return
 changed()
 }
 function editor(p=[],index=-1,q=null,paste=false){
 const dlg=$('dialog')
 dlg.innerHTML='<form><h2>'+(paste?'Lim inn Excel-rader':'Deltaker')+'</h2>'+(paste?'<p>Kopier disse seks kolonnene uten overskrift. Én rad per deltaker.</p><b>'+labels.join(' · ')+'</b><textarea id="rows" required></textarea>':labels.map((l,i)=>i===4?'<label>Kjønn<select id="p4" required><option value="">Velg</option>'+['Kvinne','Mann'].map(g=>'<option '+(g===p[4]?'selected':'')+'>'+g+'</option>').join('')+'</select></label>':field(l,'p'+i,p[i],'required')).join(''))+'<div class="line"><button>Bruk</button>'+btn('Avbryt','cancel')+(index>=0?btn('Slett','delete'):'')+'</div></form>'
 dlg.querySelector('[data-act=cancel]').onclick=()=>dlg.close()
 if(index>=0)dlg.querySelector('[data-act=delete]').onclick=()=>{if(confirm('Fjerne deltaker med alt oppmøte?')){c.people.splice(index,1);dlg.close();render();changed()}}
 dlg.querySelector('form').onsubmit=ev=>{
 ev.preventDefault()
 const rows=paste?$('rows').value.trim().split(/\r?\n/).map(x=>x.split('\t')):[labels.map((_,i)=>$('p'+i).value)]
 const next=c.people.slice()
 for(const [j,row] of rows.entries()){
 const a=row.map(s=>s.trim());a[5]=Number(a[5]);a.push(p[6]||[])
 if(row.length!==6||!valid({title:'Kurs',limit:200,open:false,info:'',days:c.days,people:[a]}))return alert('Kontroller rad '+(j+1)+'. Bruk firesifret postnummer, telefon, Kvinne eller Mann og firesifret fødselsår.')
 if(next.some((b,k)=>k!==index&&b[0].toLowerCase()===a[0].toLowerCase()&&b[5]===a[5]))return alert('Samme navn og fødselsår finnes allerede på rad '+(j+1))
 if(index>=0)next[index]=a;else next.push(a)
 }
 if(next.length>c.limit&&!confirm('Overskride kapasiteten?'))return
 c.people=next;if(q)remove=q;dlg.close();render();changed()
 }
 dlg.showModal()
 }
 main.onclick=async ev=>{
 if(!ev.target.dataset.act||busy)return
 const [a,s]=ev.target.dataset.act.split(':'),i=Number(s)
 if(a==='new'){if(!dirty||confirm('Forkaste ulagrede endringer?'))openCourse();return}
 if(a==='save'){
 if(!valid(c))return alert('Kontroller kursnavn, kapasitet og eventuelt offentlig kursinformasjon.')
 if(c.open&&!JSON.parse(list.find(x=>x.id===id)?.data||'{}').open&&!confirm('Publisere kurset og åpne for påmelding nå?'))return
 busy=true;main.inert=true
 try{const key=await api('save',{id,c,rev,remove});await load(key)}finally{busy=false;main.inert=false}
 return
 }
 if(a==='dates'){
 const raw=prompt('Skriv eller lim inn datoene som dd.mm.åååå, adskilt med mellomrom eller linjeskift. Starttid, gjennomføringsform og timer hentes fra feltene.')
 if(!raw)return
 const dates=raw.trim().split(/[\s,;]+/).map(v=>v.split('.').reverse().map(n=>n.padStart(2,'0')).join('-'))
 const days=[...c.days,...dates.map(d=>[d,$('time').value,$('type').value,+$('hours').value])].sort()
 try{if(!valid({title:'Test',open:false,limit:10,info:'',days,people:[]}))throw Error()}catch{return alert('Kontroller datoer og eventuelle duplikater. Bruk dd.mm.åååå.')}
 c.days=days
 }else if(a==='day'){
 const d=[$('date').value,$('time').value,$('type').value,+$('hours').value]
 if(!d[0]||!d[1]||d[3]<=0||d[3]>24||c.days.some(x=>x[0]===d[0]))return alert('Kontroller dato, tid og timer. Én samling per dato.')
 c.days.push(d);c.days.sort()
 }else if(a==='delday'){
 if(!confirm('Fjerne samlingen og alt tilhørende oppmøte?'))return
 const date=c.days.splice(i,1)[0][0];for(const p of c.people)p[6]=p[6].filter(v=>v!==date)
 }else if(a==='edit'||a==='add'||a==='paste')return editor(c.people[i],a==='edit'?i:-1,null,a==='paste')
 else if(a==='accept'||a==='reject'){
 if(remove)return alert('Lagre før neste påmelding.')
 const [name,t]=JSON.parse(requests.find(q=>q.id===i).data)
 if(a==='accept')return editor([name,'','',t],-1,i)
 if(!confirm('Fjerne påmeldingen ved neste lagring?'))return
 remove=i
 }else{
 if(dirty||!id||!c.people.length||!c.days.length)return alert('Legg inn deltakere og samlinger og lagre kurset først.')
 const link=document.createElement('a');link.href=URL.createObjectURL(workbook(c,a==='attendance'));link.download='KStud_'+c.title.replace(/[^\p{L}\d-]+/gu,'_')+'_'+(a==='attendance'?'Fremmote':'Deltakere')+'.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);return
 }
 render();changed()
 }
 await load()
}
function page(admin){
 return new Response(`<!doctype html><html lang="nb"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Caritas Hønefoss · Norskkurs</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#fffdf4;color:#302526;font:17px/1.45 Aptos,Arial,sans-serif}header,main{width:min(94%,${admin?1100:680}px);margin:auto;padding:24px 0}header,.bar,.line{display:flex;gap:12px;flex-wrap:wrap;align-items:center}header,.bar{justify-content:space-between;border-bottom:1px solid #ded7cc}h1,h2{font:normal 2.6em Georgia,serif;color:#610808;margin:24px 0 16px}h2{font-size:1.65em}a,summary{color:#610808;cursor:pointer}input,select,textarea,button{font:inherit;padding:9px 13px;border:1px solid #cbbfb6;border-radius:6px;max-width:100%;background:white;color:inherit}input,textarea,label{display:block;width:100%}label{margin:6px 0;flex:1;min-width:min(170px,100%)}textarea{height:125px}input[type=checkbox]{display:inline-block;vertical-align:middle;width:22px;height:22px;accent-color:#610808}button{background:#610808;color:white;border-color:transparent;cursor:pointer}.light{color:#610808;background:white;border-color:#d6c8bf}button:hover{background:#480017;color:white}.line,details{margin:12px 0}.line{align-items:end}.bar{position:sticky;top:0;z-index:3;background:#fffdf4;padding:10px 0}form,dialog{background:white;padding:20px;border-radius:10px;border:1px solid #ded7cc;margin-bottom:16px}dialog{padding:0;width:min(94%,550px);margin:auto}dialog form{margin:0}dialog::backdrop{background:#29080866}.scroll{overflow:auto;max-height:65vh}table{width:100%;border-spacing:0;background:white}td,th{padding:7px;text-align:center;border-bottom:1px solid #eee}th{position:sticky;top:0;background:#f9e4da;z-index:1}td:first-child,th:first-child{position:sticky;left:0;background:white;text-align:left}th:first-child{z-index:2}td button.light{border:none;text-align:left;text-decoration:underline}p{white-space:pre-line;overflow-wrap:anywhere}
</style><header><img width="165" src="data:image/webp;base64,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" alt="Caritas Hønefoss">${admin?'<a href="/cdn-cgi/access/logout">Logg ut</a>':'Norsk'}</header><main id="main">Henter kurs …</main><dialog id="dialog"></dialog><script>${admin?['const str='+str.toString()+';', 'const phone='+phone.toString()+';',valid,workbook,zip].map(fn=>fn.toString()).join('\n'):''}
(${client.toString()})(${admin}).catch(err=>document.getElementById('main').textContent=err.message)</script></html>`,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
}