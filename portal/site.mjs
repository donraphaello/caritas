const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; img-src 'self' data:; manifest-src 'self'; worker-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}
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
 return (await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(a+'.'+b)))?p.email.trim().toLowerCase():false
 }catch{return false}
}
const str=(v,max=100)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f]/.test(v)
const phone=v=>str(v,24)&&/^\+?[\d -]{6,23}$/.test(v)
function valid(c){
 return str(c.title)&&Number.isInteger(c.limit)&&c.limit>0&&c.limit<=200&&typeof c.open==='boolean'&&typeof c.info==='string'&&c.info.length<=1500&&(!c.open||c.info.trim().length>0)&&
 Array.isArray(c.days)&&c.days.length<=150&&c.days.every(([date,time,type,h],i)=>/^\d{4}-\d\d-\d\d$/.test(date)&&new Date(date).toISOString().startsWith(date)&&(!i||date>c.days[i-1][0])&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&['Fysisk','Digitalt'].includes(type)&&Number.isFinite(h)&&h>0&&h<=24)&&
 Array.isArray(c.people)&&c.people.length<=200&&c.people.every(([name,z,telCity,t,g,y,a])=>str(name)&&/^\d{4}$/.test(z)&&str(telCity)&&phone(t)&&['Kvinne','Mann'].includes(g)&&Number.isInteger(y)&&y>=1900&&y<=new Date().getFullYear()&&Array.isArray(a)&&a.length<=c.days.length&&a.every(v=>c.days.some(d=>d[0]===v)))
}


async function readKstud(file){
 // Read the first worksheet locally. Limit compressed, expanded and cell sizes.
 const fail=()=>{throw Error('Velg en KStud-fil (.xlsx) med arket Deltakere eller Fremmøte. Kontroller format og verdier.') }
 if(!file||file.size>5e6||file.size<22)fail()
 const buf=await file.arrayBuffer(),v=new DataView(buf)
 const short=i=>v.getUint16(i,true),long=i=>v.getUint32(i,true)
 let end=buf.byteLength-22
 while(end>=0&&long(end)!==0x06054b50)end--
 if(end<0||short(end+10)>500)fail()
 const parts=new Map(),dec=new TextDecoder()
 for(let i=0,p=long(end+16);i<short(end+10);i++){
 if(long(p)!==0x02014b50)fail()
 const name=dec.decode(buf.slice(p+46,p+46+short(p+28)))
 parts.set(name,p);p+=46+short(p+28)+short(p+30)+short(p+32)
 }
 async function xml(key){
 const p=parts.get('xl/'+key+'.xml')
 if(p===undefined||long(p+24)>5e6)fail()
 const at=long(p+42),start=at+30+short(at+26)+short(at+28)
 if(start+long(p+20)>buf.byteLength)fail()
 let stream=new Blob([buf.slice(start,start+long(p+20))]).stream()
 if(short(p+10)===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
 else if(short(p+10)!==0)fail()
 const reader=stream.getReader(),raw=new Uint8Array(long(p+24));let size=0
 for(;;){const {done,value}=await reader.read();if(done)break
 if(size+value.length>raw.length){await reader.cancel();fail()}
 raw.set(value,size);size+=value.length}
 const s=dec.decode(raw)
 if(size!==raw.length||/<!DOCTYPE|<!ENTITY/i.test(s))fail()
 const doc=new DOMParser().parseFromString(s,'application/xml')
 if(doc.getElementsByTagName('parsererror').length)fail()
 return doc
 }
 const nodes=(el,key)=>Array.from(el.getElementsByTagNameNS('*',key))
 const shared=parts.has('xl/sharedStrings.xml')?nodes(await xml('sharedStrings'),'si').map(x=>x.textContent):[]
 const cells=nodes(await xml('worksheets/sheet1'),'c')
 if(cells.length>50000)fail()
 let rows=[],last=0
 for(const cell of cells){
 const [,letters,num]=/^([A-Z]+)(\d+)$/.exec(cell.getAttribute('r'))||[]
 const i=Number(num)-1,j=Array.from(letters||'').reduce((n,k)=>n*26+k.charCodeAt(0)-64,0)-1
 const type=cell.getAttribute('t')
 let value=(type==='inlineStr'?cell.textContent:nodes(cell,'v')[0]?.textContent||'').trim()
 if(!value)continue
 if(!(i>=0&&i<205&&j>=0&&j<158)||nodes(cell,'f').length)fail()
 if(type==='s')value=shared[Number(value)]
 if(typeof value!=='string')fail()
 ;(rows[i]??=[])[j]=value
 last=Math.max(last,j)
 }
 const att=rows[0]?.[1]==='name'&&rows[1]?.[0]==='date'
 const offset=att?5:1
 if(['Navn','Postnummer','Poststed','Telefon','Kjønn','Fødselsår'].some((k,j)=>rows[offset-1]?.[j+(att?1:0)]!==k))fail()
 const days=[],people=[],seen=new Set()
 if(att)for(let j=8;j<=last;j++){
 const date=rows[1][j]?.split('.').reverse().join('-')
 if(!date)fail()
 days.push([date,rows[2][j],rows[3][j],Number(rows[4][j]?.replace(',','.'))])
 }
 for(let i=offset;i<rows.length;i++){
 const row=rows[i]
 if(!row)continue
 const a=Array.from({length:6},(_,j)=>row[j+(att?1:0)]||'')
 a[5]=Number(a[5])
 const key=a[0].toLowerCase()+'|'+a[5]
 if(seen.has(key))throw Error('Mulig dobbeltføring i rad '+(i+1)+'. Kontroller navn og fødselsår.')
 seen.add(key)
 const attended=[]
 days.forEach(([d],j)=>{if(row[j+8]){if(row[j+8].toLowerCase()!=='x')fail();attended.push(d)}})
 a.push(attended)
 if(!valid({title:'Import',limit:200,info:'',open:false,people:[a],days}))throw Error('Kontroller rad '+(i+1)+' og datoene i Excel-filen. Alle seks personfeltene må være fylt ut.')
 people.push(a)
 }
 if(!people.length||people.length>200)fail()
 return {days,people}
}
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
 const r=await fetch(admin?'/frivillig?del=kurs':'/norsk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body})})
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Logg inn igjen i en ny fane før du lagrer.')
 const data=await r.json();if(!r.ok)throw Error(data);return data
 }
 window.onunhandledrejection=ev=>alert(ev.reason.message)
 const field=(label,id,v='',attr='')=>'<label>'+label+'<input id="'+id+'" value="'+e(v)+'" '+attr+'></label>'
 const btn=(label,action,secondary=true)=>'<button type="button" class="'+(secondary?'light':'')+'" data-act="'+action+'">'+label+'</button>'
 if(!admin){
 const courses=await api('list')
 main.innerHTML='<p><a class="light" href="/deltaker">Allerede påmeldt? Åpne kurssiden</a></p>'+(courses.length?courses.map((c,i)=>'<details class="coursebox"><summary>'+e(c.title)+' · '+(c.atCapacity?'Venteliste':'Mer info og påmelding')+'</summary><p>'+e(c.info)+'</p><form><div class="line">'+field('Fullt navn','n'+i,'','required autocomplete="name"')+field('E-post','e'+i,'','type="email" required autocomplete="email"')+field('Telefon','t'+i,'','type="tel" required autocomplete="tel"')+'</div><div class="line">'+field('Postnummer','z'+i,'','required pattern="[0-9]{4}" inputmode="numeric"')+field('Poststed','p'+i,'','required')+field('Fødselsår','y'+i,'','required type="number" min="1900" max="'+new Date().getFullYear()+'"')+'<label>Kjønn<select id="g'+i+'" required><option value="">Velg</option><option>Kvinne</option><option>Mann</option></select></label></div><details><summary>Har du en adgangskode fra et annet kurs?</summary>'+field('Bruk samme kode og e-post for å samle kursene','reuse'+i,'','autocomplete="off"')+'</details><p>Caritas Hønefoss bruker opplysningene til kursadministrasjon, kontakt og rapportering til KStud. Du får en personlig adgangskode. Ta vare på den.</p><button>'+(c.atCapacity?'Sett meg på venteliste':'Meld meg på')+'</button></form></details>').join(''):'<p>Ingen kurs er åpne for påmelding akkurat nå.</p>')
 main.querySelectorAll('form').forEach((f,i)=>f.onsubmit=async ev=>{ev.preventDefault();f.inert=true;try{
 const person=['n','z','p','t','g','y','e'].map(k=>$(k+i).value.trim());person[5]=Number(person[5])
 const {code,pending}=await api('apply',{id:courses[i].id,person,reuse:$('reuse'+i).value.trim()})
 f.innerHTML='<h3>'+(pending?'Du står på venteliste':'Du har fått plass')+'</h3><p>Ta vare på adgangskoden til kurssiden. Ikke del den med andre.</p>'+field('Din personlige kode','code'+i,code,'readonly')+'<div class="line"><button type="button" class="light">Kopier koden</button><a href="/deltaker#'+code+'">Åpne kurssiden</a></div>'
 f.querySelector('button').onclick=async ev=>{try{await navigator.clipboard.writeText(code);ev.target.textContent='Kopiert'}catch{$('code'+i).select()}}
 }finally{f.inert=false}})
 return
 }
 let manager=false,report=false
 const tabs=()=>'<div class="line tabs">'+list.map((r,i)=>btn(e(JSON.parse(r.data).title),'switch:'+i,r.id!==id||report)).join('')+(manager?btn('+ Nytt kurs','new')+btn('KStud-rapporter','reports',!report):'')+'</div>'
 function reports(){
 const sorted=list.map((r,i)=>({v:JSON.parse(r.data),i})).sort((a,b)=>(a.v.days.at(-1)?.[0]||'9999').localeCompare(b.v.days.at(-1)?.[0]||'9999'))
 main.innerHTML=tabs()+'<h1>KStud-rapporter</h1><div class="scroll"><table><tr><th>Sluttdato</th><th>Kurs</th><th>Deltakere</th><th>Fremmøte</th></tr>'+sorted.map(({v,i})=>'<tr><td>'+(v.days.at(-1)?.[0].split('-').reverse().join('.')||'–')+'</td><td>'+e(v.title)+'</td><td>'+btn('Deltakere.xlsx','people:'+i)+'</td><td>'+btn('Fremmote.xlsx','attendance:'+i)+'</td></tr>').join('')+'</table></div>'
 }
 let list,requests,c,id,rev,dirty=false,busy=false,remove=null
 const labels=['Navn','Postnummer','Poststed','Telefon','Kjønn','Fødselsår']
 window.onbeforeunload=ev=>{if(dirty){ev.preventDefault();ev.returnValue=true}}
 async function load(key){
 const data=await api('list');manager=data.admin;report=false;list=data.courses;if(!manager&&!list.length){main.innerHTML='<p>Ingen kurs er tildelt deg.</p>';return}requests=data.requests;openCourse(key??list[0]?.id)
 }
 function openCourse(key){
 const row=list.find(x=>x.id===key)
 id=row?.id;rev=row?.rev;remove=null;dirty=false
 c=row?JSON.parse(row.data):{title:'',info:'',limit:15,open:false,days:[],people:[],teachers:[]}
 render()
 }
 function changed(){dirty=true;$('status').textContent='Ulagrede endringer'}
 function schedule(days){
  if(!days.length)return 'Ingen samlinger planlagt'
  const [first,time,,hours]=days[0],last=days.at(-1)[0]
  const day=d=>new Date(d+'T12:00:00Z')
  const year=first.slice(0,4)!==last.slice(0,4)
  const date=d=>day(d).toLocaleDateString('nb-NO',{day:'numeric',month:'long',...(year?{year:'numeric'}:{}),timeZone:'UTC'})
  const weekday=d=>day(d).getUTCDay()
  const regular=days.every(([d,t,,h])=>weekday(d)===weekday(first)&&t===time&&h===hours)
  const start=Number(time.slice(0,2))*60+Number(time.slice(3)),end=start+Math.round(hours*60)
  const clock=m=>Math.floor(m/60)%24+(m%60?':'+String(m%60).padStart(2,'0'):'')
  const range='kl. '+clock(start)+'–'+clock(end)
  if(days.length===1)return date(first)+' '+range
  const weekly=regular&&days.every(([d],i)=>!i||day(d)-day(days[i-1][0])===604800000)
  const name=['Søndager','Mandager','Tirsdager','Onsdager','Torsdager','Fredager','Lørdager'][weekday(first)]
  return (weekly?name+' '+range:days.length+' samlinger'+(regular?' '+range:''))+' fra '+date(first)+' til '+date(last)
 }
 function render(){
 const queue=requests.filter(q=>q.course===id&&q.id!==remove)
 main.innerHTML=tabs()+
 '<div class="bar"><b id="status">'+(dirty?'Ulagrede endringer':id?'Lagret':'Nytt kurs')+'</b>'+btn(manager?'Lagre kurs':'Lagre oppmøte','save',false)+'</div>'+
 '<h1>'+e(c.title||'Nytt norskkurs')+'</h1><p class="schedule">'+e(schedule(c.days))+'</p>'+ 
 (manager?'<details '+(!id?'open':'')+'><summary>Kursinformasjon og kursholdere</summary><div class="line">'+field('Kursnavn og semester','title',c.title,'maxlength="100"')+field('Plasser','limit',c.limit,'type="number" min="1" max="200"')+'</div>'+field('Kursholdere · e-postadresser adskilt med komma','teachers',(c.teachers||[]).join(', '))+'<small>Gi kursholderne tilgang til Frivillig med rollen Kursholder.</small></details>'+
 '<details><summary>Påmelding · '+(c.open?'åpen':'stengt')+'</summary><label>Offentlig kursinformasjon med tid, sted, kontakt og personvern<textarea id="info" maxlength="1500">'+e(c.info)+'</textarea></label><label><input type="checkbox" id="publish" '+(c.open?'checked':'')+'> Åpne påmelding på /norsk ved lagring</label><p>Nye deltakere får plass med én gang hvis det er ledig og ingen venter. Ellers går de til ventelisten.</p></details>':'')+
 (queue.length?'<details '+(manager&&c.people.length<c.limit?'open':'')+'><summary>Venteliste ('+queue.length+')</summary><p>'+(manager?'Gi plass i rekkefølge og kontakt deltakeren selv. Det sendes ingen automatisk beskjed.':'Kursadministrator følger opp ventelisten.')+'</p>'+queue.map((q,i)=>{const a=JSON.parse(q.data);return '<div class="row"><div>'+ (i+1)+'. '+e(a[0])+(manager?'<small> · '+e([a[3],a[7]].join(' · '))+'</small>':'')+'</div>'+(manager?'<div class="line">'+(!i&&c.people.length<c.limit?btn('Gi plass','approve:'+q.id):'')+btn('Fjern','reject:'+q.id)+'</div>':'')+'</div>'}).join('')+'</details>':'')+
 '<details id="sessions"><summary>Samlinger ('+c.days.length+')</summary>'+(manager?'<div class="line">'+field('Dato','date','','type="date"')+field('Start','time',c.days.at(-1)?.[1]||'17:00','type="time"')+field('Timer','hours',c.days.at(-1)?.[3]||2,'type="number" step=".25" min=".25"')+'<select id="type"><option>Fysisk</option><option>Digitalt</option></select>'+btn('Legg til','day')+btn('Flere datoer','dates')+'</div>':'')+
 '<ul class="dates">'+c.days.map(([d,t,m,h],i)=>'<li><time>'+e(d.split('-').reverse().join('.'))+' kl. '+e(t)+'</time><span>'+e(h)+' t · '+e(m)+'</span>'+(manager?btn('Fjern','delday:'+i):'')+'</li>').join('')+'</ul>'+'</details>'+ 
 '<h2>Deltakere og oppmøte ('+c.people.length+')</h2>'+(manager?'<div class="line">'+btn('+ Deltaker','add')+btn('Lim inn fra Excel','paste')+(!c.people.length?btn('Importer KStud-fil','xlsx')+'<input hidden style="display:none" type="file" id="file" accept=".xlsx">':'')+'</div>':'')+
 '<div class="scroll"><table><thead><tr><th>Navn</th><th>Timer</th>'+c.days.map(d=>'<th>'+d[0].slice(5).split('-').reverse().join('.')+'</th>').join('')+'</tr></thead><tbody>'+c.people.map((p,i)=>'<tr><td>'+(manager?btn(e(p[0]),'edit:'+i):e(p[0]))+'</td><td id="sum'+i+'">'+sum(p)+'</td>'+c.days.map(([date],j)=>'<td>'+(p[9]?.includes(date)?'<strong title="Meldt fravær">Fravær</strong>':'')+'<input aria-label="'+e(p[0]+' '+date)+'" type="checkbox" data-person="'+i+'" data-day="'+j+'" '+(p[6].includes(date)?'checked':'')+'></td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
 (id?'<h2>Kursmeldinger og lekser</h2><p>Bare for deltakere med plass og kursansvarlige.</p><textarea id="message" maxlength="2000" placeholder="Skriv til gruppen"></textarea><label><input type="checkbox" id="notify" checked> Send også e-post til godkjente deltakere med varsling</label>'+btn('Legg ut melding','message',false)+(c.messages||[]).map(m=>'<article><small>'+e(m.date)+'</small><p>'+e(m.text)+'</p></article>').join(''):'')
 if($('file'))$('file').onchange=async ev=>{
 const file=ev.target.files[0];ev.target.value=''
 if(!file)return
 const target=c
 try{
 const data=await readKstud(file)
 if(c!==target||c.people.length)return
 if(data.days.length&&c.days.length&&JSON.stringify(data.days)!==JSON.stringify(c.days))return alert('Filen har andre samlinger. Bruk et nytt kurs for å unngå å overskrive datoene.')
 if(!confirm('Importere '+data.people.length+' deltakere'+(data.days.length?' og '+data.days.length+' samlinger med oppmøte':'')+'? Kontroller opplysningene før du lagrer.'+(data.people.length>c.limit?' Antallet overstiger kapasiteten.':'')))return
 c.people=data.people;if(data.days.length)c.days=data.days;render();changed()
 }catch(err){alert(err.message)}
 }
 }
 function sum(p){return c.days.reduce((a,d)=>a+(p[6].includes(d[0])?d[3]:0),0)}
 main.oninput=({target:t})=>{
 if(t.dataset.person!=null){const i=t.dataset.person,p=c.people[i],d=c.days[t.dataset.day][0];p[6]=t.checked?[...p[6],d]:p[6].filter(x=>x!==d);$('sum'+i).textContent=sum(p)}
 else if(t.id==='teachers'){c.teachers=t.value.split(/[,; ]+/).filter(Boolean).map(x=>x.toLowerCase())}
 else if(['title','info','limit','publish'].includes(t.id)){c[t.id==='publish'?'open':t.id]=t.id==='limit'?Number(t.value):t.id==='publish'?t.checked:t.value}
 else return
 changed()
 }
 function editor(p=[],index=-1,q=null,paste=false){
 const dlg=$('dialog')
 dlg.innerHTML='<form method="dialog"><h2>'+(paste?'Lim inn Excel-rader':'Deltaker')+'</h2>'+(paste?'<p>Kopier disse seks kolonnene uten overskrift. Én rad per deltaker.</p><b>'+labels.join(' · ')+'</b><textarea id="rows" required></textarea>':labels.map((l,i)=>i===4?'<label>Kjønn<select id="p4" required><option value="">Velg</option>'+['Kvinne','Mann'].map(g=>'<option '+(g===p[4]?'selected':'')+'>'+g+'</option>').join('')+'</select></label>':field(l,'p'+i,p[i],'required')).join('')+field('E-post','pmail',p[7]||'','type="email"'))+'<div class="line"><button>Bruk</button>'+btn('Avbryt','cancel')+(index>=0?btn('Ny adgangskode','renew:'+index)+btn('Slett','delete'):'')+'</div></form>'
 dlg.querySelector('[data-act=cancel]').onclick=()=>dlg.close()
 if(index>=0)dlg.querySelector('[data-act^=renew]').onclick=ev=>{
  if(dirty)return alert('Lagre kurset først.')
  
  dlg.close();main.onclick(ev)
 }
 if(index>=0)dlg.querySelector('[data-act=delete]').onclick=()=>{if(confirm('Fjerne deltaker med alt oppmøte?')){c.people.splice(index,1);dlg.close();render();changed()}}
 dlg.querySelector('form').onsubmit=ev=>{
 ev.preventDefault()
 const rows=paste?$('rows').value.trim().split(/\r?\n/).map(x=>x.split('\t')):[labels.map((_,i)=>$('p'+i).value)]
 const next=c.people.slice()
 for(const [j,row] of rows.entries()){
 const a=row.map(s=>s.trim());a[5]=Number(a[5]);a.push(p[6]||[])
 if(row.length!==6||!valid({title:'Kurs',limit:200,open:false,info:'',days:c.days,people:[a]}))return alert('Kontroller rad '+(j+1)+'. Bruk firesifret postnummer, telefon, Kvinne eller Mann og firesifret fødselsår.')
 a.push(paste?'':$('pmail').value.trim().toLowerCase())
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
 if(['switch','reports'].includes(a)){
 if(dirty&&!confirm('Forkaste ulagrede endringer?'))return
 if(a==='reports'){report=true;reports()}else await load(a==='switch'?list[i].id:id)
 return
 }

 if(['message','approve','reject','renew'].includes(a)){
 if(dirty)return alert('Lagre oppmøtet og endringer først.')
 if(a==='reject'&&!confirm('Fjerne personen fra ventelisten?'))return
 if(a==='renew'&&!confirm('Bytte adgangskode bare for dette kurset? Endringer i deltakervinduet lagres ikke. Kontroller identiteten først. Gi koden direkte til deltakeren.'))return
 if(a==='message'&&$('notify').checked&&!confirm('Publisere og sende e-post til kurset?'))return
 const r=await api(a,{notify:a==='message'&&$('notify').checked,id,rev,request:i,index:i,message:$('message')?.value})
 if(r.status)alert(r.status)
 if(r.code)prompt('Ny adgangskode. Kopier og gi til deltakeren.',r.code)
 await load(id);return
 }
 if(a==='xlsx')return $('file').click()
 if(a==='new'){if(!dirty||confirm('Forkaste ulagrede endringer?'))openCourse();return}
 if(a==='save'){
 if(!manager){await api('attendance',{id,rev,c:c.people.map(p=>p[6])});await load(id);return}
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
 else if(report&&manager&&['people','attendance'].includes(a)){
 const c=JSON.parse(list[i].data)
 if(!c.days.length||!c.people.length)return alert('Kurset mangler samlinger eller deltakere.')
 const link=document.createElement('a');link.href=URL.createObjectURL(workbook(c,a==='attendance'));link.download='KStud_'+c.title.replace(/[^\p{L}\d-]+/gu,'_')+'_'+(a==='attendance'?'Fremmote':'Deltakere')+'.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);return
 }
 render();changed();if(['day','dates','delday'].includes(a))$('sessions').open=true
 }
 await load()
}

const titles={teacher:'Kursholder · tildelte kurs',courses:'Kursadministrator og KStud',people:'Personer',events:'Aktiviteter og vakter',web:'Nettsider og innlegg',publish:'Publisere sider og innlegg'}
const publicPages={
 start:['Forside','Velkommen til Caritas Hønefoss','Vil du lære norsk, bli kjent med andre eller få hjelp til å finne fram i hverdagen? Kom innom oss i Vesterngata 5B.',''],
 norsk:['Norskkurs','Lær norsk hos oss','Vi har norskkurs for nybegynnere og for deg som kan litt fra før. På språktrening øver vi på å snakke norsk sammen.',''],
 aktiviteter:['Aktiviteter','Dette skjer hos oss','Her finner du kommende samlinger og aktiviteter i Hønefoss.',''],
 bidra:['Bidra','Vil du bidra?','Du kan gi en gave eller bli med som frivillig. Begge deler gjør det mulig å holde kurs, gi veiledning og skape møteplasser i Hønefoss.',''],
 kontakt:['Om oss','Caritas Hønefoss','Caritas er Den katolske kirkes bistandsorganisasjon og en del av et verdensomspennende humanitært nettverk. Arbeidet vårt springer ut av Kirkens kall til nestekjærlighet og solidaritet. Hos oss er alle velkomne, uavhengig av tro og bakgrunn.',"Caritas Hønefoss ble etablert høsten 2023 for å støtte flyktninger, innvandrere og arbeidsinnvandrere i Ringeriksregionen. Vi begynte med norskundervisning. Siden har flere frivillige kommet til, og i dag kan du også få veiledning, delta på temakvelder og bli med på tur.\n\n## Norsk i hverdagen\nNoen kommer til oss for å lære sine første ord på norsk. Andre kan mye allerede, men savner noen å snakke med. Vi har både norskkurs og uformell språktrening. Vi har også hatt egne norskgrupper for polsktalende.\n\n## Veiledning og arbeid\nHar du fått et brev du ikke forstår, eller lurer du på hvor du kan få hjelp? Vi kan se på det sammen. Mange av spørsmålene vi får, handler om arbeid, bolig, rettigheter og offentlige tjenester.\n\nHøsten 2026 arbeidet unge jobbsøkere med sin egen CV i UngJOBBFOKUS. Vi arrangerte også temakvelden «Trygg kropp, trygge grenser».\n\n## Et sted å møtes\nPå Frivillighetens hus driver vi sammen med flere menigheter en kafé før matutdelingen. Hver uke møtes folk her over en kopp kaffe.\n\nGjennom «Fra erfaring til fellesskap» drar eldre og frivillige på tur sammen. Høsten 2026 gikk turene blant annet til Kistefos og Hadeland Glassverk.\n\n## Besøk oss\nDu finner oss i legesenteret ved siden av St. Teresia kirke, Vesterngata 5B, 3513 Hønefoss. Vi har åpent tirsdag, onsdag og torsdag kl. 12–16."]
}
const e=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Oslo'}).format(new Date())
const fmt=v=>new Date(v.slice(0,10)+'T12:00:00Z').toLocaleDateString('nb-NO',{day:'numeric',month:'long',year:'numeric'})
const validMail=v=>str(v,200)&&!/[;,<>]/.test(v)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const bad=(msg='Kontroller feltene og prøv igjen.')=>json(msg,400)
const denied=()=>json('Du har ikke tilgang til denne funksjonen.',403)
const stale=()=>json('Innholdet er endret. Last siden på nytt før du fortsetter.',409)
const pathFor=k=>k==='start'?'/':'/'+k
const part=id=>id.split(':')[0]
const permitted=(u,id)=>part(id)==='event'?u.can('events'):u.can('web')
const openSQL="SELECT id,json_extract(data,'$.title') title,json_extract(data,'$.info') info,(json_array_length(data,'$.people')>=json_extract(data,'$.limit') OR EXISTS (SELECT 1 FROM requests WHERE course=courses.id)) atCapacity FROM courses WHERE json_extract(data,'$.open')=1 ORDER BY rowid DESC"
const teaching=(c,u)=>u.can('courses')||c.teachers?.includes(u.email)
const allCourses=async db=>(await db.prepare('SELECT * FROM courses ORDER BY rowid DESC').all()).results.map(r=>({...JSON.parse(r.data),...r}))
const allRequests=async db=>(await db.prepare('SELECT * FROM requests ORDER BY id').all()).results
const digest=async key=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))),n=>n.toString(16).padStart(2,'0')).join('')
const fresh=()=>crypto.randomUUID().replaceAll('-','')
const courseWrite=(db,r,c)=>db.prepare('UPDATE courses SET data=?,rev=rev+1 WHERE id=? AND rev=?').bind(JSON.stringify(c),r.id,r.rev)

function recipients(list){
 return [...new Set(list.filter(v=>typeof v==='string'&&validMail(v)&&!/[\r\n]/.test(v)).map(v=>v.trim().toLowerCase()))]
}
async function notifyGroup(db,key,list,title,text){
 const to=recipients(list)
 if(!to.length)return 'Ingen aktuelle e-postadresser.'
 if(db.local)return 'Demo · '+to.length+' mottakere. Ingen e-post sendt.'
 if(!key)return 'E-post er ikke konfigurert.'
 try{
 const res=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(12000),headers:{'api-key':key,'Content-Type':'application/json'},body:JSON.stringify({
 sender:{name:'Caritas Hønefoss',email:'honefoss@caritas.no'},
 replyTo:{email:'honefoss@caritas.no'},subject:'Caritas Hønefoss · '+title.replace(/[\r\n]/g,' ').slice(0,120),
 textContent:text+'\n\nCaritas Hønefoss\nDu kan endre e-postvarsler på kurssiden eller under Min side.',
 messageVersions:to.map(email=>({to:[{email}]}))
 })})
 if(!res.ok)return 'Brevo avviste utsendingen ('+res.status+').'
 const result=await res.json()
 if((result.messageIds?.length??(result.messageId?1:0))===to.length)return 'Brevo har mottatt '+to.length+' e-poster.'
 }catch{}
 return 'Ukjent e-poststatus. Sjekk Brevo før ny utsending.'
}
const everyone='*'
const canPost=u=>u.can('people')||(u.can('web')&&u.can('publish'))
async function volunteerBoard(db,u,posts){
 const c=await catalogue(db),mine=(await rec(db,'profile:'+u.email)).tasks||[]
 const boards=new Map((await prefix(db,'board:')).map(r=>[r.key.slice(6),r]))
 const targets=[{id:everyone,label:'Alle innloggede'},...c.items.filter(g=>!g.hidden)]
 const feed=posts.map(r=>({time:Date.parse(r.updated.replace(' ','T')+'Z'),html:news(r)}))
 for(const g of targets){
  if(g.id!==everyone&&!mine.includes(g.id))continue
  for(const p of boards.get(g.id)?.posts||[]){
   const tag=g.id===everyone?'':'<span class="tag">'+e(g.label)+'</span>'
   feed.push({time:Date.parse(p.at||p.date),html:'<article><small>'+fmt(p.date)+'</small>'+tag+'<h3>'+e(p.title||'Beskjed til gruppen')+'</h3><p class="message">'+e(p.text)+'</p></article>'})
  }
 }
 if(!feed.length&&!canPost(u))return ''
 let out='<section class="board"><div class="split"><h2>Oppslagstavle</h2>'
 if(canPost(u)){
  const options=targets.filter(g=>g.id===everyone||u.can('people')).map(g=>'<option data-rev="'+(boards.get(g.id)?.version||0)+'" value="'+e(g.id)+'">'+e(g.label)+'</option>').join('')
  out+='<button type="button" id="compose">Nytt oppslag</button><dialog id="postDialog" aria-labelledby="postTitle">'+form('groupPost')+'<h2 id="postTitle">Nytt oppslag</h2><label>Synlig for<select name="target" required><option value="">Velg mottakere</option>'+options+'</select></label>'+input('Overskrift','title','','required maxlength="120"')+area('Melding','text','','required maxlength="2000" rows="5"')+'<label class="check"><input type="checkbox" name="notify"> Send også e-post til mottakere med varsling</label><div class="line">'+btn('Publiser')+'<button type="button" class="light" id="cancelPost">Avbryt</button></div></form></dialog>'
 }
 return out+'</div>'+feed.sort((a,b)=>b.time-a.time).map(x=>x.html).join('')+'</section>'
}
async function groupPost(db,u,id,value,rev,key){
 if(!canPost(u)||id!==everyone&&!u.can('people'))return denied()
 const c=await catalogue(db)
 const group=id===everyone?{label:'Alle innloggede'}:c.items.find(g=>!g.hidden&&g.id===id)
 if(!group||!str(value.title,120)||typeof value.text!=='string'||!value.text.trim()||value.text.length>2000)return bad('Kontroller mottakere, overskrift og melding.')
 const b=await rec(db,'board:'+id)
 if(b.version!==rev)return stale()
 const title=value.title.trim(),text=value.text.trim(),mail=value.notify==='on'
 let list=[]
 if(mail){
  if(!key&&!db.local)return bad('E-post er ikke konfigurert.')
  const members=new Set((await prefix(db,'profile:')).filter(p=>p.tasks?.includes(id)).map(p=>p.key.slice(8)))
  const muted=new Set((await prefix(db,'mute:')).filter(p=>p.muted).map(p=>p.key.slice(5)))
  const staff=(await db.prepare('SELECT * FROM staff ORDER BY email').all()).results
  list=recipients([...staff.map(p=>p.email),u.ownerMail]).filter(m=>(id===everyone||members.has(m))&&!muted.has(m))
  if(list.length>1000)return bad('For mange mottakere for én utsending.')
 }
 const post={date:today(),at:new Date().toISOString(),title,text}
 if(!await putWithGroups(db,'board:'+id,{posts:[post,...(b.posts||[])].slice(0,50)},rev,c))return stale()
 return json({status:'Publisert for '+group.label+'. '+(mail?await notifyGroup(db,key,list,title,text):'Ingen e-post sendt.')})
}

async function student(req,db){
 const {code,id,date,absent,muted}=await req.json()
 if(!/^[a-f0-9]{32}$/.test(code))return bad('Kontroller adgangskoden.')
 const hash=await digest(code),mine=[]
 for(const r of await allCourses(db)){
 const c=JSON.parse(r.data),p=c.people.find(a=>a[8]===hash)
 if(!p)continue
 if(typeof muted==='boolean'&&id===r.id){
 p[10]=muted
 if(!(await courseWrite(db,r,c).run()).meta.changes)return stale()
 }else if(date&&id===r.id){
 if(!c.days.some(a=>a[0]===date)||date<today())return bad()
 p[9]=(p[9]||[]).filter(d=>d!==date)
 if(absent)p[9].push(date)
 if(!(await courseWrite(db,r,c).run()).meta.changes)return stale()
 }
 mine.push({id:r.id,muted:!!p[10],title:c.title,name:p[0],days:c.days.filter(d=>d[0]>=today()),messages:c.messages||[],absent:p[9]||[]})
 }
 for(const row of await allRequests(db)){
 if(JSON.parse(row.data)[8]!==hash)continue
 const pending=(await allCourses(db)).find(r=>r.id===row.course)
 if(pending)mine.push({pending:true,title:pending.title})
 }
 return mine.length?json(mine):bad('Fant ingen aktiv påmelding for denne koden.')
}
async function courseAPI(req,db,u,keyMail){
 const {action,id,c,rev,person,request,message,index,reuse,notify}=await req.json()
 if(!u){
 if(action==='list')return json((await db.prepare(openSQL).all()).results)
 if(action!=='apply'||!Array.isArray(person)||person.length!==7||!validMail(person[6])||!str(id))return bad()
 const a=[...person.slice(0,6),[],person[6].trim().toLowerCase()]
 if(!valid({title:'Kurs',limit:1,info:'',open:false,days:[],people:[a]}))return bad('Kontroller alle feltene, også telefon og firesifret postnummer.')
 const code=reuse||fresh()
 if(!/^[a-f0-9]{32}$/.test(code))return bad('Kontroller den personlige koden.')
 const hash=await digest(code)
 if(reuse){
 const matches=p=>p[8]===hash&&p[7]===a[7]
 const prev=(await allCourses(db)).filter(r=>r.people.some(matches))
 const pending=(await allRequests(db)).filter(r=>matches(JSON.parse(r.data)))
 if(!prev.length&&!pending.length)return bad('Koden og e-postadressen stemmer ikke overens.')
 if(prev.some(r=>r.id===id)||pending.some(r=>r.course===id))return bad('Denne koden er allerede påmeldt kurset.')
 }
 a.push(hash)
 // Both paths compare the course revision. A concurrent last seat forces a fresh decision.
 for(let attempt=0;attempt<4;attempt++){
  const row=(await allCourses(db)).find(r=>r.id===id)
  if(!row?.open)return bad('Påmelding er stengt.')
  const course=JSON.parse(row.data)
  const waiting=(await allRequests(db)).filter(r=>r.course===id)
  const duplicate=p=>p[0].trim().toLocaleLowerCase('nb')===a[0].toLocaleLowerCase('nb')&&p[5]===a[5]||p[8]===hash
  if(course.people.some(duplicate)||waiting.some(r=>duplicate(JSON.parse(r.data))))return bad('Påmeldingen kunne ikke registreres. Kontakt oss hvis du allerede har meldt deg på.')
  if(waiting.length||course.people.length>=course.limit){
   const result=await db.prepare("INSERT OR IGNORE INTO requests(course,data) SELECT id,? FROM courses WHERE id=? AND rev=? AND json_extract(data,'$.open')=1 AND NOT EXISTS (SELECT 1 FROM requests WHERE course=? AND ((lower(trim(json_extract(data,'$[0]')))=lower(?) AND json_extract(data,'$[5]')=?) OR json_extract(data,'$[8]')=?))").bind(JSON.stringify(a),id,row.rev,id,a[0].trim(),a[5],hash).run()
   if(result.meta.changes)return json({code,pending:true})
  }else{
   course.people.push(a)
   if((await courseWrite(db,row,course).run()).meta.changes)return json({code,pending:false})
  }
 }
 return stale()

 }
 const admin=u.can('courses')
 const rows=(await allCourses(db)).filter(r=>teaching(r,u))
 const r=rows.find(x=>x.id===id)
 if(action==='list'){
 const requests=(await allRequests(db)).filter(a=>rows.some(x=>x.id===a.course)).map(a=>({...a,data:JSON.stringify(JSON.parse(a.data).slice(0,admin?8:1))}))
 const courses=rows.map(r=>{
 const v=JSON.parse(r.data)
 const people=v.people.map(p=>admin?[...p.slice(0,7),p[7]||'',!!p[8],p[9]||[]]:[p[0],null,null,null,null,null,p[6],null,null,p[9]||[]])
 return {id:r.id,rev:r.rev,data:JSON.stringify(admin?{...v,people}:{title:v.title,days:v.days,people,messages:v.messages||[]})}
 })
 return json({admin,courses,requests})
 }
 if(action==='save'&&admin){
 if(!valid(c)||!Array.isArray(c.teachers)||!c.teachers.every(validMail)||c.people.some(p=>p[7]&&!validMail(p[7])))return bad()
 const old=r?JSON.parse(r.data):null
 if(id&&!old)return denied()
 c.messages=old?.messages||[]
 c.people=c.people.map(p=>{
 const prev=old?.people.find(x=>x[0]===p[0]&&x[5]===p[5]&&(x[7]||'')===(p[7]||''))
 return [...p.slice(0,8),...(p.length<8?[null]:[]),prev?.[8]||null,prev?.[9]||[],!!prev?.[10]]
 })
 const key=id||crypto.randomUUID()
 const stmt=id?courseWrite(db,{id,rev},c):db.prepare('INSERT INTO courses VALUES (?,1,?)').bind(key,JSON.stringify(c))
 return (await stmt.run()).meta.changes?json(key):stale()
 }
 if(!r||action==='save')return denied()
 if(r.rev!==rev)return stale()
 const v=JSON.parse(r.data)
 if(action==='attendance'){
 if(!Array.isArray(c)||c.length!==v.people.length)return bad()
 v.people.forEach((p,i)=>p[6]=c[i])
 if(!valid(v))return bad()
 }else if(action==='message'){
 if(typeof message!=='string'||!message.trim()||message.length>2000)return bad()
 if(notify===true&&!keyMail&&!db.local)return bad('E-post er ikke konfigurert.')
 v.messages=[{text:message.trim(),date:today()},...(v.messages||[])].slice(0,50)
 if(!(await courseWrite(db,r,v).run()).meta.changes)return stale()
 const list=v.people.filter(p=>!p[10]).map(p=>p[7])
 return json({status:'Publisert. '+(notify===true?await notifyGroup(db,keyMail,list,v.title,message.trim()):'Bare på veggen.')})
 }else if(action==='renew'&&admin&&Number.isInteger(index)&&v.people[index]){
 const code=fresh();v.people[index][8]=await digest(code)
 return (await courseWrite(db,r,v).run()).meta.changes?json({code}):stale()
 }else if(admin&&(action==='approve'||action==='reject')){
 const a=(await allRequests(db)).find(x=>x.course===id&&x.id===request)
 if(!a)return stale()
 const p=JSON.parse(a.data)
 if(action==='approve'){
 if(v.people.length>=v.limit)return bad('Kurset er fullt. Administrator må eventuelt øke kapasiteten.')
 if(v.people.some(x=>x[0].toLowerCase()===p[0].toLowerCase()&&x[5]===p[5]))return bad('Deltakeren finnes allerede. Kontroller dobbelt påmelding.')
 if((await allRequests(db)).find(x=>x.course===id)?.id!==request)return bad('Gi plass til den første på ventelisten først.')
 v.people.push(p)
 }
 const result=await db.batch([courseWrite(db,r,v),db.prepare('DELETE FROM requests WHERE course=? AND id=? AND changes()=1').bind(id,request)])
 return result[0].meta.changes?json(id):stale()
 }else return denied()
 return (await courseWrite(db,r,v).run()).meta.changes?json(id):stale()
}

// The original six keys stay stable when the displayed names change.
const defaults=[
 ['Norskkurs','Norskkurs'],['Språkkafé','Norsktrening'],['Veiledning','Veiledning'],
 ['Matutdeling','Matutdeling'],['Eldre','Eldreaktiviteter'],
 ['Jobbhjelp','UngJOBBFOKUS'],['Temakvelder','Temakvelder'],['Praktisk hjelp','Praktisk hjelp']
].map(([id,label])=>({id,label,hidden:false}))
const groups=defaults.map(x=>x.id)
const interests=['Undervise i norsk','Øve på norsk sammen','Gi veiledning','Kafé før matutdeling','Arrangere eldretreff','Hjelpe folk i jobb','Lage arrangementer','Praktisk hjelp og kjøring']
const checks=(items,name,a=[])=>'<div class="checks">'+items.map(t=>'<label class="check"><input name="'+name+'" type="checkbox" '+(a.includes(t.id)?'checked':'')+' value="'+e(t.id)+'"><span>'+e(t.label)+'</span></label>').join('')+'</div>'
const interestFields=()=>'<fieldset><legend>Hva vil du bidra med som frivillig?</legend><p>Velg gjerne flere. Du kan også beskrive andre måter du vil hjelpe på nedenfor.</p>'+checks(interests.map(label=>({id:label,label})),'interests')+'</fieldset>'
const catalogueKey='settings:volunteer-groups'
async function catalogue(db){
 const stored=await rec(db,catalogueKey)
 if(!stored.version)return {version:0,items:defaults.map(x=>({...x}))}
 const old=['Kafé før matutdeling','Aktiviteter for eldre','Temakvelder og arrangementer','Praktisk hjelp og transport']
 for(const g of stored.items){
  const label=defaults.find(d=>d.id===g.id)?.label
  if(old.includes(g.label)&&label&&!stored.items.some(x=>x.label===label))g.label=label
 }
 return stored
}
const pick=(v,c)=>[...new Set(Array.isArray(v.tasks)?v.tasks:[])].filter(k=>c.items.some(x=>x.id===k))
const groupNames=(ids,c)=>ids?.map(k=>c.items.find(x=>x.id===k)?.label||'Tidligere kategori').join(', ')||''
const listGroups=(c,a=[])=>checks(c.items.filter(g=>!g.hidden||a.includes(g.id)),'tasks',a)
function groupEditor(c,profiles,apps){
 const row=(g,i)=>{
 const n=[...profiles.values()].filter(p=>p.tasks?.includes(g.id)).length
 const pending=apps.filter(p=>p.wishes?.includes(g.id)).length
 const move=(v,t,disabled)=>'<button class="light" aria-label="'+t+' '+e(g.label)+'" title="'+t+'" value="'+v+'" '+(disabled?'disabled':'')+'>'+(v==='up'?'↑':'↓')+'</button>'
 return form('category',g.id,c.version)+'<div class="groupRow"><div><label><span class="muted">'+n+' tilknyttet'+(pending?' · '+pending+' søknader':'')+'</span><input name="label" aria-label="Kategorinavn" required maxlength="60" value="'+e(g.label)+'"></label><div class="choices"><label><input name="visible" type="checkbox" '+(!g.hidden?'checked':'')+'> Aktiv</label></div></div><div class="controls">'+btn('Lagre')+move('up','Flytt opp',i===0)+move('down','Flytt ned',i===c.items.length-1)+(!n&&!pending?btn('Slett','delete','light'):'')+'</div></div></form>'
 }
 return '<section id="categories"><p>Aktive oppgaver kan tildeles i Personer og brukes som mottakergrupper på tavlen. Deaktivering skjuler gruppen og oppslagene. Tidligere tildelinger beholdes.</p>'+form('category','new',c.version)+'<div class="line">'+input('Nytt prosjekt eller ny oppgave','label','','required maxlength="60"')+btn('Opprett','create')+'</div></form>'+c.items.map(row).join('')+'</section>'
}
async function editGroup(db,u,id,v,rev,state){
 if(!u.can('people'))return denied()
 const c=await catalogue(db)
 if(c.version!==rev)return stale()
 const items=c.items,pos=items.findIndex(x=>x.id===id)
 if(state==='delete'){
 if(pos<0)return bad()
 if((await prefix(db,'profile:')).some(p=>p.tasks?.includes(id))||(await prefix(db,'application:')).some(p=>p.wishes?.includes(id)))return bad('Denne kategorien er fremdeles i bruk.')
 items.splice(pos,1)
 }else{
 const label=typeof v.label==='string'?v.label.trim().replace(/\s+/g,' '):''
 if(!str(label,60)||label.toLowerCase()==='alle innloggede'||items.some(x=>x.id!==id&&x.label.toLocaleLowerCase('nb')===label.toLocaleLowerCase('nb')))return bad('Velg et annet navn. Kategorinavn må være unike.')
 if(state==='create'&&id==='new')items.push({id:crypto.randomUUID(),label,hidden:false})
 else{
 if(pos<0||!['save','up','down'].includes(state))return bad()
 items[pos]={id,label,hidden:v.visible!=='on'}
 const dest=pos+(state==='up'?-1:state==='down'?1:0)
 if(dest<0||dest>=items.length)return bad()
 items.splice(dest,0,items.splice(pos,1)[0])
 }
 }
 let saved
 if(state==='delete'&&!db.local){
 // Check references again in the same SQL statement as the change.
 const stmt="INSERT INTO portal_records(key,value,version) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM portal_records p, json_each(p.value, CASE WHEN p.key LIKE 'profile:%' THEN '$.tasks' ELSE '$.wishes' END) j WHERE (p.key LIKE 'profile:%' OR p.key LIKE 'application:%') AND j.value=?) AND COALESCE((SELECT version FROM portal_records WHERE key=?),0)=? ON CONFLICT(key) DO UPDATE SET value=excluded.value,version=excluded.version"
 saved=(await db.prepare(stmt).bind(catalogueKey,JSON.stringify({items}),rev+1,id,catalogueKey,rev).run()).meta.changes
 }else saved=await put(db,catalogueKey,{items},rev)
 return saved?json('/frivillig?del=prosjekter'):stale()
}
async function putWithGroups(db,k,data,rev,c){
 if(db.local)return put(db,k,data,rev)
 const stmt="INSERT INTO portal_records(key,value,version) SELECT ?,?,? WHERE COALESCE((SELECT version FROM portal_records WHERE key=?),0)=? AND COALESCE((SELECT version FROM portal_records WHERE key=?),0)=? ON CONFLICT(key) DO UPDATE SET value=excluded.value,version=excluded.version"
 return !!(await db.prepare(stmt).bind(k,JSON.stringify(data),rev+1,k,rev,catalogueKey,c.version).run()).meta.changes
}
const vippsURL='https://qr.vipps.no/28/2/05/031/i4bEHEZ-p'
function giftBlock(){
 return '<section class="gift"><div><h2>Gi en gave med Vipps</h2><p>Gaven går til arbeidet vårt i Hønefoss.</p><strong>Vipps <span>#858984</span></strong>'+link(vippsURL,'Åpne i Vipps','button vipps')+'</div><a href="'+vippsURL+'"><img width="192" height="192" src="/vipps.png" alt="Skann koden for å gi en gave til Caritas Hønefoss med Vipps"></a></section><p class="grass"><strong>Grasrotandelen</strong> · Du kan velge Caritas Hønefoss som grasrotmottaker hos Norsk Tipping. Søk på organisasjonsnummer 932 428 466.</p>'
}
const bioFields=v=>area('Om deg og din erfaring','skills',v.skills,'maxlength="600"')+input('Språk','languages',v.languages,'maxlength="200"')+area('Interesser og tilgjengelighet','interest',v.interest,'maxlength="600"')
const emailInput=()=>input('E-post','email','','type="email" required maxlength="150"')
const cleanBio=v=>Object.fromEntries(['skills','languages','interest'].map(k=>[k,String(v[k]||'').trim().slice(0,600)]))
async function rec(db,k){
 if(db.local)return db.local[k]||{version:0}
 const row=await db.prepare('SELECT * FROM portal_records WHERE key=?').bind(k).first()
 return row?{...JSON.parse(row.value),version:row.version}:{version:0}
}
async function put(db,k,data,rev){
 const value=JSON.stringify(data)
 if(db.local){
 if((db.local[k]?.version||0)!==rev)return false
 db.local[k]={...data,version:rev+1};return true
 }
 const stmt=rev?db.prepare('UPDATE portal_records SET value=?,version=version+1 WHERE key=? AND version=?').bind(value,k,rev):db.prepare('INSERT OR IGNORE INTO portal_records(key,value) VALUES (?,?)').bind(k,value)
 return !!(await stmt.run()).meta.changes
}
async function prefix(db,k){
 if(db.local)return Object.entries(db.local).filter(([x])=>x.startsWith(k)).map(([key,v])=>({...v,key}))
 return (await db.prepare("SELECT * FROM portal_records WHERE key LIKE ? ORDER BY rowid DESC").bind(k+'%').all()).results.map(r=>({...JSON.parse(r.value),version:r.version,key:r.key}))
}
async function dropRec(db,k){
 if(db.local)delete db.local[k]
 else await db.prepare('DELETE FROM portal_records WHERE key=?').bind(k).run()
}
const headEvent=async(db,id)=>{const row=(await db.prepare('SELECT * FROM contents WHERE id=? ORDER BY rev DESC').bind(id).all()).results.find(r=>r.state!=='draft');return row?.state==='live'?parseRow(row):null}
const manages=(u,r)=>u.owner||u.can('events')&&r.manager===u.email
const expireSQL="UPDATE portal_records SET value=json_remove(value,'$.names'), version=version+1 WHERE key LIKE 'guest:%' AND json_extract(value,'$.until')<? AND json_type(value,'$.names')='array'"
async function expire(db){
 if(db.local){for(const [k,v] of Object.entries(db.local))if(k.startsWith('guest:')&&v.until<today()&&v.names){delete v.names;v.version++}}
 else await db.prepare(expireSQL).bind(today()).run()
}
async function signup(req,db){
 const {op,id,value:v}=await req.json()
 if(!str(v.name)||!validMail(v.email)||/[;,<>]/.test(v.email))return bad('Kontroller navn og e-post.')
 const person={name:v.name.trim(),email:v.email.trim().toLowerCase()}
 if(op==='volunteer'){
 if(!phone(v.phone))return bad('Kontroller telefonnummeret.')
 const key='application:'+crypto.randomUUID()
 if(v.tasks?.length)return bad('Skjemaet er endret. Last inn siden på nytt.')
 const choices=v.interests??[]
 if(!Array.isArray(choices)||choices.some(k=>!interests.includes(k)))return bad('Kontroller valgene.')
 if(!await put(db,key,{...person,phone:v.phone,...cleanBio(v),contributions:[...new Set(choices)],created:today()},0))return stale()


 return json('Takk! Søknaden er mottatt. Vi tar kontakt med deg.')
 }
 if(op==='guest'&&/^event:[a-f0-9-]{36}$/.test(id)){
 const r=await headEvent(db,id)
 if(!r||r.scope!=='public'||!r.signup||r.date<today())return bad('Påmelding er stengt.')
 const key='guest:'+id,book=await rec(db,key)
 const names=book.names||[]
 if(!names.some(x=>x.email===person.email)){
 names.push({...person,invite:r.history==='named'&&v.invite==='on'})
 if(!await put(db,key,{...book,names,count:(book.count||0)+1,until:r.history==='named'?'9999-12-31':r.date},book.version))return stale()
 }
 return json('Påmeldingen er registrert.')
 }
 return denied()
}
function guestForm(r){
 if(!r.signup)return '<small>Åpent · ingen påmelding</small>'
 return '<details class="coursebox"><summary>Meld deg på</summary>'+form('guest',r.id)+input('Navn','name')+emailInput()+(r.history==='named'?'<p>Arrangøren beholder deltakerlisten i historikken.</p><label><input type="checkbox" name="invite"> Send meg gjerne invitasjoner til lignende arrangementer.</label>':'<p>Etter arrangementsdagen beholdes bare antallet påmeldte.</p>')+btn('Send påmelding')+'</form></details>'
}
async function eventStats(db,r,u){
 if(!manages(u,r))return ''
 const book=await rec(db,'guest:'+r.id)
 const attendance=form('tally',r.id,book.version)+input('Antall som møtte (uten navn)','total',book.total??'','type="number" min="0" max="10000" required')+btn('Lagre oppmøte')+'</form>'
 const past=r.date<today(),names=book.names||[]
 const emails=names.filter(x=>!past||x.invite).map(x=>x.email)
 return '<details><summary>'+(r.signup?Number(book.count||0)+' påmeldte':'Åpent arrangement')+' · '+(book.total==null?'Registrer oppmøte':book.total+' møtte')+'</summary>'+attendance+(names.length?names.map(x=>item(x.name,e(x.email))).join('')+(emails.length?copyButton(emails,past?'Kopier invitasjonsliste til blindkopi':'Kopier til blindkopi'):''):book.count?'Bare statistikk er bevart.':'Ingen påmeldte.')+'</details>'
}
const copyButton=(mails,label)=>'<button class="light" type="button" data-copy="'+e([...new Set(mails)].join('; '))+'">'+label+' ('+mails.length+')</button>'
async function volunteerOps(db,u,op,id,v,rev,state){
 const c=await catalogue(db)
 if(op==='bio'){
 const k='profile:'+u.email,p=await rec(db,k)
 return await put(db,k,{...cleanBio(v),contributions:p.contributions||[],tasks:p.tasks||[]},rev)?json('/frivillig?del=minside&ok=1'):stale()
 }
 if(!u.can('people'))return denied()
 if(state!=='decline'&&pick(v,c).length!==(v.tasks||[]).length)return stale()
 if(op==='applyReview'&&/^application:[a-f0-9-]{36}$/.test(id)){
 const a=await rec(db,id)
 if(!a.version||a.version!==rev)return stale()
 if(state!=='decline'){
 const k='profile:'+a.email,p=await rec(db,k)
 const existing=await db.prepare('SELECT * FROM directory WHERE email=?').bind(a.email).first()
 if(!existing)await db.prepare('INSERT OR IGNORE INTO directory(name,email,phone) VALUES (?,?,?)').bind(a.name,a.email,a.phone).run()
 const data={...cleanBio(p.version?p:a),contributions:[...new Set([...(p.contributions||[]),...(a.contributions||[])])],tasks:[...new Set([...(p.tasks||[]),...pick(v,c)])]}
 if(!await putWithGroups(db,k,data,p.version,c))return stale()
 }
 await dropRec(db,id)
 return json('/frivillig?del=personer')
 }
 if(op==='skills'&&validMail(id)){
 const old=await rec(db,'profile:'+id)
 if(!await putWithGroups(db,'profile:'+id,{...cleanBio(v),contributions:old.contributions||[],tasks:pick(v,c)},rev,c))return stale()
 return json('/frivillig?del=personer')
 }
 return denied()
}
async function peoplePanel(db,rows,c){
 const apps=await prefix(db,'application:')
 let out=apps.length?'<h2>Nye søknader ('+apps.length+')</h2>'+apps.map(a=>'<details class="coursebox"><summary>'+e(a.name)+' · '+fmt(a.created)+'</summary><p>'+e([a.email,a.phone,a.skills,a.languages,a.interest].filter(Boolean).join('\n'))+'</p><p>Ønsker · '+e(a.contributions?.join(', ')||groupNames(a.wishes,c)||'Ikke angitt')+'</p>'+form('applyReview',a.key,a.version)+'<strong>Tildel oppgaver</strong>'+listGroups(c)+(rows.some(r=>r.email===a.email)?note('E-posten finnes allerede. Kontroller identiteten. Eksisterende profil beholdes.'):'')+'<div class="line">'+btn('Godkjenn')+btn('Avslå og slett','decline','light')+'</div></form></details>').join(''):''
 return out

}
function bioForm(p,id,c){
 return form(id?'skills':'bio',id||'',p.version||0)+(p.contributions?.length?'<p><strong>Ønsker fra søknaden</strong><br>'+e(p.contributions.join(', '))+'</p>':'')+bioFields(p)+(id?'<fieldset><legend>Tildelte oppgaver</legend>'+listGroups(c,p.tasks)+'</fieldset>':'<p>Oppgaver · '+e(groupNames(p.tasks,c)||'Ikke tildelt')+'</p>')+btn('Lagre profil')+'</form>'
}

async function learnerView(){
 const root=document.getElementById('student')
 const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 let code=location.hash.slice(1)
 if(code)history.replaceState(null,'',location.pathname+location.search)
 try{code=code||sessionStorage.getItem('student-code')||''}catch{}
 function login(msg=''){
 root.innerHTML='<form><p>'+esc(msg)+'</p><label>Personlig adgangskode<input required autocomplete="off" name="key"></label><button>Vis mine kurs</button></form><p>Mangler du koden? Kontakt kursansvarlig for å få en ny.</p>'
 root.querySelector('form').onsubmit=ev=>{ev.preventDefault();code=ev.target.elements.key.value.trim();load()}
 }
 async function load(extras={}){
 try{
 const res=await fetch('/deltaker',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,...extras})})
 const rows=await res.json()
 if(!res.ok)return login(rows)
 try{sessionStorage.setItem('student-code',code)}catch{}
 root.innerHTML='<div class="line"><button id="refreshStudent" class="light">Oppdater</button><button id="exitStudent" class="light">Logg ut</button></div>'+(rows.length?rows.map((r,i)=>r.pending?'<h2>'+esc(r.title)+'</h2><p>Du står på venteliste. Vi tar kontakt hvis du får plass.</p>':'<h2>'+esc(r.title)+'</h2><p>'+esc(r.name)+'</p><label><input type="checkbox" data-mail="'+i+'" '+(r.muted?'':'checked')+'> Få kursmeldinger på e-post</label><h3>Beskjeder og lekser</h3>'+(r.messages.map(m=>'<article><small>'+esc(m.date)+'</small><p>'+esc(m.text)+'</p></article>').join('')||'<p>Ingen beskjeder ennå.</p>')+'<h3>Kommende samlinger</h3><small>Meld fra hvis du ikke kan komme. Vi trenger ingen begrunnelse.</small>'+r.days.map(([d,t,m])=>'<div class="row"><div>'+esc(d.split('-').reverse().join('.')+' kl. '+t+' · '+m)+'</div><button class="light" data-i="'+i+'" data-date="'+esc(d)+'">'+(r.absent.includes(d)?'Fravær meldt · angre':'Meld fravær')+'</button></div>').join('')).join(''):'<p>Påmeldingen er mottatt. Du får se samlinger og beskjeder når kursansvarlig har bekreftet plassen.</p>')
 root.querySelector('#exitStudent').onclick=()=>{try{sessionStorage.removeItem('student-code')}catch{}code='';login()}
 root.querySelector('#refreshStudent').onclick=()=>load()
 root.querySelectorAll('[data-mail]').forEach(b=>b.onchange=()=>load({id:rows[Number(b.dataset.mail)].id,muted:!b.checked}))
 root.querySelectorAll('[data-date]').forEach(b=>b.onclick=()=>{const r=rows[Number(b.dataset.i)],date=b.dataset.date;load({date,id:r.id,absent:!r.absent.includes(date)})})
 }catch{login('Fikk ikke kontakt med kurssiden. Prøv på nytt.')}
 }
 if(code)await load();else login()
}
function studentPage(){return layout('Mine kurs',heading('Mine kurs')+'<div id="student"></div><script>('+learnerView.toString()+')()<\/script>')}

async function action(req,db,u,keyMail){
 const {op,id,value,rev,state}=await req.json()
 const mail=u.email
 if(op==='groupPost')return groupPost(db,u,id,value,rev,keyMail)
 if(op==='mute')return await put(db,'mute:'+u.email,{muted:value.notify!=='on'},rev)?json('/frivillig?del=minside'):stale()
 if(op==='category')return editGroup(db,u,id,value,rev,state)
 if(['bio','skills','applyReview'].includes(op))return volunteerOps(db,u,op,id,value,rev,state)
 if(op==='tally'&&/^event:[a-f0-9-]{36}$/.test(id)&&u.can('events')){
 const latest=(await db.prepare('SELECT * FROM contents WHERE id=? ORDER BY rev DESC').bind(id).all()).results[0]
 if(!latest||!manages(u,parseRow(latest)))return denied()
 const total=Number(value.total)
 if(!Number.isInteger(total)||total<0||total>10000)return bad()
 const key='guest:'+id,book=await rec(db,key)
 return await put(db,key,{...book,total},rev)?json('/frivillig?del=plan'):stale()
 }
 if(op==='roles'&&u.owner){
 if(!validMail(id)||id===mail||!Array.isArray(value)||!value.every(k=>Object.hasOwn(titles,k)))return bad()
 if(state==='remove')await db.prepare('DELETE FROM staff WHERE email=?').bind(id).run()
 else await db.prepare('INSERT OR REPLACE INTO staff(email,roles) VALUES (?,?)').bind(id.toLowerCase(),JSON.stringify(value)).run()
 return json('/frivillig?del=tilgang')
 }
 if(op==='contact'&&u.can('people')&&validMail(id)){
 if(state!=='remove'&&(!str(value.name)||value.phone&&!phone(value.phone)))return bad()
 const r=state==='remove'?await db.prepare('DELETE FROM directory WHERE email=? AND version=?').bind(id,rev).run():await db.prepare('UPDATE directory SET name=?,phone=?,version=version+1 WHERE email=? AND version=?').bind(value.name,value.phone,id,rev).run()
 if(state==='remove'&&r.meta.changes)await dropRec(db,'profile:'+id)
 return r.meta.changes?json('/frivillig?del=personer'):stale()
 }
 if(op==='profile'||op==='people'&&u.can('people')){
 if(!Array.isArray(value)||!value.length||value.length>100)return bad('Velg mellom 1 og 100 rader per import.')
 const seen=new Set(),batch=[]
 for(const [name,email,tel] of value){
 if(!str(name)||!validMail(email)||seen.has(email)||tel&&!phone(tel)||op==='profile'&&(email!==mail||value.length!==1))return bad('Kontroller navn, e-post, telefon og duplikater.')
 seen.add(email)
 batch.push(db.prepare(op==='profile'?'INSERT INTO directory(name,email,phone) VALUES (?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name,phone=excluded.phone,version=version+1':'INSERT OR IGNORE INTO directory(name,email,phone) VALUES (?,?,?)').bind(name,email,tel))
 }
 const out=await db.batch(batch)
 return json(op==='profile'?'/frivillig?del=minside&ok=1':'/frivillig?del=personer&nye='+out.reduce((n,r)=>n+r.meta.changes,0)+'&totalt='+value.length)
 }
 if(op==='shift'&&/^event:[a-f0-9-]{36}$/.test(id)){
 if(state==='leave')await db.prepare('DELETE FROM shifts WHERE id=? AND email=?').bind(id,mail).run()
 else{
 const r=await db.prepare("INSERT OR IGNORE INTO shifts(id,email) SELECT id,? FROM live_content WHERE id=? AND json_extract(data,'$.date')>=? AND json_extract(data,'$.slots')>(SELECT COUNT(*) FROM shifts WHERE id=?)").bind(mail,id,today(),id).run()
 if(!r.meta.changes)return bad('Vakten er ikke lenger ledig. Last siden på nytt.')
 }
 return json('/frivillig?del=vakter')
 }
 if(op==='content'&&permitted(u,id)){
 const kind=part(id),isPage=kind==='page',isEvent=kind==='event'
 if(!['draft','live','hidden'].includes(state)||!Number.isInteger(rev)||rev<0)return bad()
 if(!isEvent&&state!=='draft'&&!u.can('publish'))return denied()
 if(isPage?!Object.hasOwn(publicPages,id.slice(5))||state==='hidden':!(/^(event|post):[a-f0-9-]{36}$/.test(id)))return bad()
 const {title,intro='',body='',date,time,place,slots,scope}=value
 if(!str(title,150)||typeof intro!=='string'||intro.length>600||typeof body!=='string'||body.length>8000)return bad()
 let data={title,intro,body}
 if(isEvent){
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||new Date(date).toISOString().slice(0,10)!==date||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!str(place,150)||!Number.isInteger(slots)||slots<0||slots>100)return bad()
 const existing=(await db.prepare('SELECT * FROM contents WHERE id=? ORDER BY rev DESC').bind(id).all()).results[0]
 const prev=existing?parseRow(existing):null
 if(prev&&!manages(u,prev))return denied()
 const manager=u.owner&&validMail(value.manager)?value.manager.toLowerCase():prev?.manager||mail
 const book=await rec(db,'guest:'+id)
 const history=value.history==='named'?'named':'anonymous'
 if(book.count&&(history!==prev.history||date!==prev.date))return bad('Dato og lagringsvalg er låst etter første påmelding.')
 Object.assign(data,{date,time,place,slots,manager,history,signup:value.signup==='on'})
 }
 if(!isPage){if(!['public','team'].includes(scope))return bad();data.scope=scope}
 const r=await db.prepare('INSERT INTO contents(id,rev,state,data) SELECT ?,?,?,? WHERE (SELECT COALESCE(MAX(rev),0) FROM contents WHERE id=?)=?').bind(id,rev+1,state,JSON.stringify(data),id,rev).run()
 if(!r.meta.changes)return stale()
 return json('/frivillig?del='+(isEvent?'plan':'nett')+'&ok='+state)
 }
 return denied()
}


const link=(url,label,cls='')=>'<a class="'+cls+'" href="'+e(url)+'">'+e(label)+'</a>'
const act=(del,label,cls='')=>link('/frivillig?del='+del,label,cls)
const item=(label,detail='',right='')=>'<div class="row"><div><strong>'+e(label)+'</strong>'+detail+'</div>'+right+'</div>'
const btn=(label,v='save',cls='')=>'<button class="'+cls+'" value="'+v+'">'+e(label)+'</button>'
const input=(label,k,v='',attr='required')=>'<label>'+label+'<input name="'+k+'" value="'+e(v)+'" '+attr+'></label>'
const area=(label,k,v='',attr='')=>'<label>'+label+'<textarea name="'+k+'" '+attr+'>'+e(v)+'</textarea></label>'
const heading=t=>'<h1>'+e(t)+'</h1>'
const note=t=>'<p class="notice">'+e(t)+'</p>'
const tile=(path,title,desc)=>'<a class="tile" href="'+e(path)+'"><b>'+e(title)+' ↗</b><span>'+e(desc)+'</span></a>'
const blocks=t=>t.split(/\n\s*\n/).map(b=>{const [first,...rest]=b.split('\n');return first.startsWith('## ')?'<h2>'+e(first.slice(3))+'</h2><p>'+e(rest.join('\n'))+'</p>':'<p>'+e(b)+'</p>'}).join('')
const html=(s,status=200)=>new Response(s,{status,headers:{...headers,'Content-Type':'text/html;charset=utf-8'}})
const courseScript=admin=>'<script>'+(admin?['const str='+str.toString()+';','const phone='+phone.toString()+';',valid,workbook,zip,readKstud].map(f=>f.toString()).join('\n'):'')+'\n('+client.toString()+')('+admin+').catch(err=>document.getElementById("main").textContent=err.message)<\/script>'
function layout(title,content,u=null,section='',course=false){
 const pub=Object.entries(publicPages).filter(([k])=>k!=='start').map(([k,[label]])=>'<a href="'+pathFor(k)+'" '+(section===k?'aria-current="page"':'')+'>'+e(label)+'</a>').join('')
 const menu=[['oversikt','Oversikt'],['vakter','Vakter'],...((u?.can('courses')||u?.can('teacher'))?[['kurs','Norskkurs']]:[]),...(u?.can('events')?[['plan','Aktiviteter']]:[]),...(u?.can('people')?[['personer','Personer'],['prosjekter','Prosjekter']]:[]),...(u?.can('web')?[['nett','Nettsider']]:[]),...(u?.owner?[['tilgang','Tilgang']]:[]),['minside','Min side']]
 const top='<header><a href="/"><img src="/logo.webp" alt="Caritas Hønefoss"></a><nav>'+(u?link('/','Vis nettsiden')+link('/cdn-cgi/access/logout','Logg ut','light'):pub+link('/deltaker','Mine kurs')+link('/frivillig','Logg inn','light'))+'</nav></header>'
 const toolbar=u?'<div class="sub"><nav class="wide">'+menu.map(([k,label])=>'<a href="/frivillig?del='+k+'" '+(k===section?'aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav></div>':''
 return html('<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#610808"><meta name="robots" content="noindex"><title>'+e(title)+' · Caritas Hønefoss</title><link rel="icon" href="/ikon.png"><link rel="manifest" href="/manifest.webmanifest"><style>'+css+'</style></head><body class="'+(u?'work':'site')+'">'+top+toolbar+'<main>'+content+'</main><footer><div class="contactLine"><strong>Caritas Hønefoss</strong><span>Vesterngata 5B, 3513 Hønefoss</span></div><div class="contactLine">'+link('tel:+4797306055','Gaia Santana · 973 06 055')+link('mailto:honefoss@caritas.no','honefoss@caritas.no')+'</div>'+(u?e(u.email):link('/frivillig','For frivillige'))+'</footer><dialog id="dialog"></dialog><script>('+interact.toString()+')('+JSON.stringify(u?{web:u.can('web')}:null)+')<\/script>'+(course?courseScript(!!u):'')+'</body></html>')
}
const parseRow=r=>({...r,...JSON.parse(r.data)})
const news=r=>'<article><small>'+fmt(r.updated)+'</small><h3>'+e(r.title)+'</h3>'+blocks(r.body)+'</article>'
const eventLine=(r,extra='')=>item(r.title,'<div>'+fmt(r.date)+' kl. '+e(r.time)+' · '+e(r.place)+'</div>'+(r.body?'<p>'+e(r.body)+'</p>':''),extra)
const basePage=k=>{const [,title,intro,body]=publicPages[k];return {title,intro,body}}
function lead(k,p){
 return '<section class="'+(k==='start'?'hero':'prose')+'">'+heading(p.title)+'<p class="intro">'+e(p.intro)+'</p>'+(k==='start'?'<div class="line">'+link('/norsk','Finn norskkurs','button')+link('/kontakt','Besøk oss','light')+'</div>':'')+'</section><div class="prose">'+blocks(p.body)+'</div>'
}
async function front(k,db){
 const live=(await db.prepare("SELECT * FROM live_content WHERE id=? OR json_extract(data,'$.scope')='public' ORDER BY updated DESC").bind('page:'+k).all()).results.map(parseRow)
 const p=live.find(r=>r.id==='page:'+k)||basePage(k)
 const events=live.filter(r=>part(r.id)==='event'&&r.date>=today()).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
 const posts=live.filter(r=>part(r.id)==='post')
 let out='<div id="edit" hidden>'+act('rediger&id=page:'+k,'Rediger denne siden','light')+'</div>'+lead(k,p)
 if(k==='start'){
 const courses=(await db.prepare(openSQL).all()).results
 if(courses.length)out+='<h2>Åpent for påmelding</h2>'+courses.map(c=>item(c.title,'',link('/norsk',c.atCapacity?'Venteliste':'Meld deg på','light'))).join('')
 out+='<div class="grid">'+tile('/norsk','Norskkurs','Se nivåer og påmelding')+tile('/aktiviteter','Aktiviteter','Se hva som skjer')+tile('/bidra','Bidra','Bli frivillig eller gi en gave')+'</div>'
 if(events.length)out+='<h2>Det neste som skjer</h2>'+events.slice(0,3).map(r=>eventLine(r)).join('')+link('/aktiviteter','Alle aktiviteter →')
 if(posts.length)out+='<h2>Aktuelt</h2>'+posts.slice(0,6).map(news).join('')
 }
 if(k==='aktiviteter')out+=events.length?events.map(r=>eventLine(r)+guestForm(r)).join(''):'<p>Ingen nye datoer er lagt ut ennå. '+link('/kontakt','Ta kontakt med oss')+' for å høre hva som er planlagt.</p>'
 if(k==='bidra')out+=giftBlock()+'<h2>Jeg vil bli frivillig</h2><p>Har du tid til å øve på norsk med noen, koke kaffe eller bli med på en utflukt? Du kan bidra fast eller én gang iblant.</p>'+form('volunteer')+input('Navn','name')+emailInput()+input('Telefon','phone','','required type=tel')+interestFields()+bioFields({})+'<p>Caritas Hønefoss bruker opplysningene til å følge opp søknaden og finne oppgaver sammen med deg. Ved godkjenning blir opplysningene del av frivilligprofilen. Unngå sensitive opplysninger.</p>'+btn('Send søknad')+'</form>'
 if(k==='kontakt')out+='<div class="line">'+link('/norsk','Norskkurs','button')+link('/aktiviteter','Aktiviteter','light')+link('/bidra','Bidra','light')+'</div>'
 if(k==='norsk')out+='<h2>Påmelding</h2><div id="main">Henter kurs …</div>'+link('/kontakt','Spør oss om norskkurs')
 return layout(publicPages[k][0],out,null,k,k==='norsk')
}
function interact(user){
 const $=s=>document.querySelector(s)
 try{
 if(user)sessionStorage.setItem('editor',user.web?'1':'0')
 else if($('#edit')&&sessionStorage.getItem('editor')==='1')$('#edit').hidden=false
 $('a[href="/cdn-cgi/access/logout"]')?.addEventListener('click',()=>sessionStorage.removeItem('editor'))
 }catch{}
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
 document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copy);b.textContent='Kopiert · lim inn i blindkopi'}catch{prompt('Kopier til blindkopi',b.dataset.copy)}})
 if($('#compose')){
  const dialog=$('#postDialog')
  $('#compose').onclick=()=>dialog.showModal()
  $('#cancelPost').onclick=()=>dialog.close()
  dialog.onclose=()=>{dialog.querySelector('form').reset();dirty=false}
 }
 if($('#groupFilter')){
  const filter=()=>{
   const id=$('#groupFilter').value,q=$('#findPerson').value.trim().toLocaleLowerCase('nb')
   let count=0
   for(const row of document.querySelectorAll('[data-groups]')){
    row.hidden=!!((id&&!JSON.parse(row.dataset.groups).includes(id))||!row.querySelector('summary').textContent.toLocaleLowerCase('nb').includes(q))
    if(!row.hidden)count++
   }
   $('#matches').textContent=count?count+' treff':'Ingen treff'
  }
  $('#groupFilter').onchange=filter;$('#findPerson').oninput=filter;filter()
 }
 addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()})
 let dirty=false
 document.querySelectorAll('form[data-op]').forEach(f=>{
 f.oninput=()=>{dirty=true;window.onbeforeunload=ev=>{if(dirty){ev.preventDefault();ev.returnValue=true}}}
 f.onsubmit=async ev=>{
 ev.preventDefault()
 let state=ev.submitter?.value||'save',op=f.dataset.op,id=f.dataset.id,rev=Number(f.dataset.rev),fd=new FormData(f)
 let value=Object.fromEntries(fd)
 if(op==='groupPost'){
  const opt=f.elements.target.selectedOptions[0]
  id=opt.value;rev=Number(opt.dataset.rev)
  if(!id||!confirm('Publisere for «'+opt.textContent+'»'+(value.notify?' og sende e-post til dem som har varsling på':' uten e-post')+'?'))return
 }
 value.tasks=fd.getAll('tasks');if(op==='volunteer')value.interests=fd.getAll('interests')
 if(op==='category'&&state==='delete'&&!confirm('Slette kategorien?'))return
 if(op==='applyReview'&&state==='decline'&&!confirm('Avslå og slette søknaden?'))return
 if(op==='contact'&&state==='remove'&&!confirm('Fjerne kontaktopplysningene? Vakter og innlogging endres ikke.'))return
 if(op==='roles'){value=fd.getAll('role');if(!confirm('Endre tilgang for '+fd.get('email')+'?'))return}
 if(op==='people'){
 value=fd.get('rows').trim().split(/\r?\n/).map(r=>{let [n,m,t='',...extra]=r.split('\t').map(x=>x.trim());return [n,extra.length?'':m?.toLowerCase(),t]})
 if(!confirm('Importer '+value.length+' personer? Eksisterende e-postadresser hoppes over.'))return
 }
 if(op==='profile')value=[[value.name.trim(),id,value.phone.trim()]]
 if(op==='content'){
 if('slots'in value)value.slots=Number(value.slots)
 if(state==='live'&&!confirm(value.scope==='team'?'Publisere internt for alle med tilgang?':'Publisere på den åpne nettsiden?'))return
 if(state==='hidden'&&!confirm('Avpublisere? Eventuelle vakter beholdes.'))return
 }
 f.inert=true
 try{
 const guest=['volunteer','guest'].includes(op)
 const r=await fetch(guest?location.pathname:'/frivillig',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,id:op==='roles'?fd.get('email').trim().toLowerCase():id,value,rev,state})})
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error()
 const data=await r.json()
 if(!r.ok)return alert(data)
 dirty=false;if(data.status){alert(data.status);location.reload();return}if(guest){f.textContent=data;f.className='notice';return}location.assign(data)
 }catch{alert('Kunne ikke lagre. Sjekk nettet og logg eventuelt inn igjen i en ny fane.')}finally{f.inert=false}
 }
 })
 const f=$('form[data-op=content]')
 if(f){
 if($('#subheading'))$('#subheading').onclick=()=>{
 const a=f.elements.body
 const t=prompt('Mellomtittel')
 if(!t)return
 a.setRangeText((a.selectionStart?'\n\n':'')+'## '+t+'\n',a.selectionStart,a.selectionStart,'end')
 a.dispatchEvent(new Event('input',{bubbles:true}));a.focus()
 }
 $('#previewButton').onclick=()=>{
 const p=$('#preview');p.replaceChildren()
 for(const [k,tag] of [['title','h1'],['intro','p'],['date','b'],['time','span'],['place','p'],['body','p']]){
 let v=f.elements[k]?.value;if(!v)continue
 for(let s of v.split(/\n/)){let el=document.createElement(s.startsWith('## ')?'h2':tag);el.textContent=s.replace(/^## /,'')+' ';p.append(el)}
 }
 p.scrollIntoView({behavior:'smooth'})
 }
 }
}


const form=(op,id='',rev=0)=>'<form data-op="'+op+'" data-id="'+e(id)+'" data-rev="'+rev+'">'
const stat={draft:'Utkast',live:'Publisert',hidden:'Avpublisert'}
const rights=(email,roles)=>form('roles')+input('E-post','email',email,'required type="email" '+(email?'readonly':''))+'<p>Alle med tilgang kan se interne innlegg, ta vakter og bruke Min side.</p>'+Object.entries(titles).map(([key,title])=>'<label><input type="checkbox" name="role" value="'+key+'" '+(roles.includes(key)?'checked':'')+'> '+title+'</label>').join('')+'<div class="line">'+btn('Lagre tilganger')+(email?btn('Fjern tilgang','remove','light'):'')+'</div></form>'
async function workspace(db,u,q,del){
 let out='',label='Arbeidsområde'
 const read=async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results
 const edit=(id,t)=>act('rediger&id='+id,t,'light')
 const ok=q.get('ok')
 if(Object.hasOwn(stat,ok))out+=note(stat[ok]+'.')
 if(del==='kurs'&&(u.can('courses')||u.can('teacher')))return layout('Kursadministrasjon','<div id="main">Henter kurs …</div>',u,del,true)
 if(del==='tilgang'&&u.owner){
 label='Tilganger'
 out+=heading(label)+'<p>Legg først til adressen i Cloudflare Access for Frivillig. Velg deretter rettigheter her. En person i registeret har ikke automatisk tilgang.</p>'+item(u.email,'Systemansvarlig')
 for(const r of await read('SELECT * FROM staff ORDER BY email'))out+='<details><summary>'+e(r.email)+'</summary>'+rights(r.email,JSON.parse(r.roles))+'</details>'
 out+='<h2>Ny bruker</h2>'+rights('',[])
 }else if(del==='minside'){
 const p=await db.prepare('SELECT * FROM directory WHERE email=?').bind(u.email).first()
 label='Min side'
 const m=await rec(db,'mute:'+u.email)
 out+=heading(label)+'<h2>Varsler</h2>'+form('mute','',m.version)+'<label class="check"><input type="checkbox" name="notify" '+(m.muted?'':'checked')+'> Få e-post når avsender varsler om oppslag</label>'+btn('Lagre varsling')+'</form><h2>Kontaktopplysninger</h2>'
 out+=(ok?note('Kontaktopplysningene ble lagret.'):'')+form('profile',u.email)+input('Navn','name',p?.name)+input('E-post for innlogging','email',u.email,'readonly')+input('Telefon (valgfritt)','phone',p?.phone,'type="tel"')+'<p>Kontaktopplysningene vises i det interne personregisteret.</p>'+btn('Lagre')+'</form>'+bioForm(await rec(db,'profile:'+u.email),null,await catalogue(db))
 }else if(del==='prosjekter'&&u.can('people')){
 label='Prosjekter og oppgaver'
 const profiles=new Map((await prefix(db,'profile:')).map(p=>[p.key.slice(8),p]))
 out+=heading(label)+groupEditor(await catalogue(db),profiles,await prefix(db,'application:'))
 }else if(del==='personer'&&u.can('people')){
 label='Personer'
 const rows=await read('SELECT * FROM directory ORDER BY name COLLATE NOCASE')
 const c=await catalogue(db)
 const profiles=new Map((await prefix(db,'profile:')).map(p=>[p.key.slice(8),p]))
 out+=heading(label)+await peoplePanel(db,rows,c)+(q.has('nye')?note('Importerte '+Number(q.get('nye'))+' av '+Number(q.get('totalt'))+' personer.'):'')+'<p>Internt register for frivillige. Kursdeltakere importeres under '+act('kurs','Norskkurs')+'. Import gir ingen innlogging og sender ingen meldinger.</p><details '+(!rows.length?'open':'')+'><summary>Legg til eller importer fra Excel</summary>'+form('people')+area('Navn, e-post og eventuelt telefon. Lim inn inntil 100 rader uten overskrifter.','rows','','required placeholder="Kopier kolonnene fra Excel"')+btn('Importer')+'</form></details><div class="line filters"><label>Søk i personlisten<input type="search" id="findPerson" placeholder="Navn, e-post eller telefon"></label><label>Prosjekt eller oppgave<select id="groupFilter"><option value="">Alle prosjekter og oppgaver</option>'+c.items.filter(g=>!g.hidden).map(g=>'<option value="'+e(g.id)+'">'+e(g.label)+'</option>').join('')+'</select></label><small id="matches" aria-live="polite"></small></div>'+rows.map((r,i)=>'<details class="person" data-groups="'+e(JSON.stringify(profiles.get(r.email)?.tasks||[]))+'"><summary><span><strong>'+e(r.name)+'</strong><small>'+e(r.email)+(r.phone?' · '+e(r.phone):'')+'</small></span><span>'+e(groupNames(profiles.get(r.email)?.tasks,c))+'</span></summary>'+form('contact',r.email,r.version)+input('Navn','name',r.name)+input('Telefon','phone',r.phone,'type="tel"')+'<div class="line">'+btn('Lagre')+btn('Fjern fra registeret','remove','light')+'</div></form>'+bioForm(profiles.get(r.email)||{},r.email,c)+'</details>').join('')
 }else if(del==='rediger'){
 const key=q.get('id')||'',kind=part(key),page=kind==='page',event=kind==='event',k=key.slice(5)
 if(!permitted(u,key)||!(page?Object.hasOwn(publicPages,k):/^(event|post):([a-f0-9-]{36}|new)$/.test(key)))return denied()
 const id=key.endsWith(':new')?kind+':'+crypto.randomUUID():key
 const rows=await read('SELECT * FROM contents WHERE id=? ORDER BY rev DESC',id)
 if(event&&rows[0]&&!manages(u,parseRow(rows[0])))return denied()
 const old=rows.find(r=>r.rev===Number(q.get('rev'))),r=old||rows[0]
 const v=r?parseRow(r):page?basePage(k):{}
 label=page?'Rediger '+publicPages[k][0].toLowerCase():event?'Aktivitet':'Innlegg'
 out+='<div class="split">'+heading(label)+act(''+(event?'plan':'nett'),'Tilbake')+'</div>'+(old?note('Du ser versjon '+old.rev+'. Lagre som ny versjon for å gjenopprette.'):'')
 out+=form('content',id,rows[0]?.rev||0)+input('Overskrift','title',v.title,'required maxlength="150" class="editTitle"')
 if(page)out+=area('Ingress','intro',v.intro,'maxlength="600"')
 else out+='<label>Vises for<select name="scope"><option value="team">Bare innloggede</option><option value="public" '+(v.scope==='public'?'selected':'')+'>Alle på nettsiden</option></select></label>'
 if(event)out+='<div class="line">'+input('Dato','date',v.date,'type="date" required')+input('Klokkeslett','time',v.time,'type="time" required')+input('Antall frivillige','slots',v.slots??0,'type="number" required min="0" max="100"')+'</div>'+input('Sted','place',v.place,'required maxlength="150"')
 if(event)out+='<label><input type="checkbox" name="signup" '+(v.signup?'checked':'')+'> Krev påmelding på den offentlige siden</label><label>Etter arrangementsdagen<select name="history"><option value="anonymous">Behold bare antall påmeldte</option><option value="named" '+(v.history==='named'?'selected':'')+'>Behold navn og e-post</option></select></label><p>Velg bare antall ved sensitive temaer. Dato og lagringsvalg låses ved første påmelding.</p>'+(u.owner?input('Ansvarlig arrangør med aktivitetstilgang','manager',v.manager||u.email,'required type="email"'):'')
 out+=area(page?'Tekst under ingressen':'Tekst','body',v.body,'rows="7" maxlength="8000" '+(kind==='post'?'required':''))+(event?'':'<button type="button" id="subheading" class="light">+ Mellomtittel</button>')+'<div class="line">'+btn('Lagre utkast','draft','light')+'<button type="button" class="light" id="previewButton">Forhåndsvis</button>'+((event||u.can('publish'))?btn('Publiser','live')+(!page&&rows.length?btn('Avpubliser','hidden','light'):''):'')+'</div></form><div id="preview"></div>'
 if(rows.length)out+='<details><summary>Versjonshistorikk</summary>'+rows.map(r=>item('Versjon '+r.rev+' · '+stat[r.state],e(r.updated)+' UTC',act('rediger&id='+id+'&rev='+r.rev,'Åpne'))).join('')+'</details>'
 del=event?'plan':'nett'
 }else if(del==='nett'&&u.can('web')||del==='plan'&&u.can('events')){
 const plan=del==='plan'
 label=plan?'Aktiviteter':'Nettsider'
 const rows=(await read("SELECT * FROM current_content WHERE id LIKE ? ORDER BY updated DESC",plan?'event:%':'post:%')).map(parseRow).filter(r=>!plan||manages(u,r))
 if(plan)await expire(db)
 out+='<div class="split">'+heading(label)+edit(plan?'event:new':'post:new',plan?'+ Ny aktivitet':'+ Nytt innlegg')+'</div>'
 if(!plan){
 const pages=await read("SELECT * FROM current_content WHERE id LIKE 'page:%'")
 out+=Object.entries(publicPages).map(([k,[name]])=>item(name,stat[pages.find(r=>r.id==='page:'+k)?.state]||'Grunntekst',link(pathFor(k),'Vis')+' '+edit('page:'+k,'Rediger'))).join('')+'<h2>Innlegg</h2>'
 }
 out+=rows.length?(await Promise.all(rows.map(async r=>item(r.title,(plan?fmt(r.date)+' · ':'')+stat[r.state]+' · '+(r.scope==='team'?'Internt':'Offentlig'),edit(r.id,'Rediger'))+(plan?await eventStats(db,r,u):'')))).join(''):'<p>Ingen '+(plan?'aktiviteter':'innlegg')+' ennå.</p>'
 }else if(del==='oversikt'||del==='vakter'){
 const events=(await read("SELECT c.*, (SELECT count(*) FROM shifts WHERE id=c.id) n,(SELECT count(*) FROM shifts WHERE id=c.id AND email=?) mine FROM live_content c WHERE id LIKE 'event:%' AND json_extract(data,'$.date')>=? ORDER BY json_extract(data,'$.date'),json_extract(data,'$.time')",u.email,today())).map(parseRow)
 if(del==='vakter'){
 label='Vakter'
 out+=heading(label)
 const shifts=u.can('events')?await read('SELECT s.id,s.email,d.name FROM shifts s LEFT JOIN directory d ON d.email=s.email'):[]
 const duty=r=>eventLine(r,form('shift',r.id)+'<div>'+r.n+' av '+r.slots+' vakter besatt</div>'+(r.mine?btn('Meld av','leave','light'):r.n<r.slots?btn('Ta vakt','join'):'Fullt')+'</form>')+(manages(u,r)?'<small>'+shifts.filter(x=>x.id===r.id).map(x=>e(x.name||x.email)).join(', ')+'</small>':'')
 out+='<h2>Mine vakter</h2>'+(events.filter(r=>r.mine).map(duty).join('')||'<p>Ingen vakter ennå.</p>')+'<h2>Andre vakter</h2>'+(events.filter(r=>!r.mine&&(r.slots||r.n)).map(duty).join('')||'<p>Ingen andre vakter.</p>')
 }else{
 const posts=(await read("SELECT * FROM live_content WHERE id LIKE 'post:%' ORDER BY updated DESC")).map(parseRow)
 out+=heading('Frivillig')
 let cards=tile('/frivillig?del=vakter','Vakter',events.filter(r=>r.mine).length+' egne · '+events.reduce((n,r)=>n+Math.max(0,r.slots-r.n),0)+' ledige')
 if(u.can('teacher')&&!u.can('courses'))cards+=tile('/frivillig?del=kurs','Norskkurs','Mine kurs og oppmøte')
 if(u.can('courses')){
 const counts=await db.prepare('SELECT (SELECT count(*) FROM courses) n,(SELECT count(*) FROM requests) r').first()
 cards+=tile('/frivillig?del=kurs','Norskkurs',counts.n+' kurs · '+counts.r+' på venteliste')
 }
 if(u.can('events'))cards+=tile('/frivillig?del=plan','Aktiviteter','Planlegg samlinger og vakter')
 out+='<div class="grid">'+cards+'</div>'+await volunteerBoard(db,u,posts)+'<h2>På kalenderen</h2>'+(events.slice(0,5).map(r=>eventLine(r,r.mine?'Du har vakt':'')).join('')||'<p>Ingen kommende aktiviteter.</p>')
 }
 }else return denied()
 return layout(label,out,u,del)
}


const manifest={name:'Frivillig · Caritas Hønefoss',short_name:'Frivillig',id:'/',start_url:'/frivillig',scope:'/',display:'standalone',theme_color:'#610808',background_color:'#fffdf6',icons:[{src:'/ikon.png',sizes:'192x192',type:'image/png'},{src:'/stor.png',sizes:'512x512',type:'image/png'}]}
const sw="self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',evt=>evt.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('min-caritas-'))await caches.delete(key);await self.clients.claim()})()));"
const asset=(s,t)=>new Response(s,{headers:{'Content-Type':t,'Cache-Control':'no-cache'}})
const pic=(s,t)=>asset(Uint8Array.from(atob(s),x=>x.charCodeAt(0)),'image/'+t)
export default {async scheduled(event,env){await expire(env.DB)},async fetch(req,env){
 const url=new URL(req.url),path=url.pathname,q=url.searchParams,db=env.DB,del=q.get('del')||'oversikt'
 const go=s=>Response.redirect(url.origin+s,302)
 if(req.method==='GET'){
 if(path==='/sw.js')return asset(sw,'application/javascript')
 if(path==='/manifest.webmanifest')return asset(JSON.stringify(manifest),'application/manifest+json')
 if(path==='/vipps.png')return pic(vippsPNG,'png')
 if(path==='/logo.webp')return pic(logo,'webp')
 if(path==='/ikon.png'||path==='/icon-192.png')return pic(ico,'png')
 if(path==='/stor.png'||path==='/icon-512.png')return pic(big,'png')
 if(path==='/demo'||path==='/demo/')return new Response('<!doctype html><html lang="nb"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Demo · Caritas Hønefoss</title><body style="margin:0;display:flex;height:100dvh;flex-direction:column"><div style="font:15px system-ui;background:#610808;color:white;padding:9px 4%">Demo · Bruk bare oppdiktede data. <a style="color:white;float:right" href="/">Til forsiden</a></div><iframe title="Demo" src="https://caritas-demo.katolsk.workers.dev/" style="border:0;flex:1;width:100%" sandbox="allow-scripts allow-forms allow-same-origin allow-modals allow-downloads"></iframe></body></html>',{headers:{...headers,'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'none'; frame-src https://caritas-demo.katolsk.workers.dev; style-src 'unsafe-inline'; frame-ancestors 'none'"}})
 if(path==='/deltaker')return studentPage()
 if(path==='/admin')return go('/frivillig?del=nett')
 if(['/login','/min'].includes(path))return go('/frivillig')
 if(path==='/minside')return go('/frivillig?del=minside')
 if(path.length>1&&path.endsWith('/')&&/^\/[a-z]+\/$/.test(path))return go(path.slice(0,-1)+url.search)
 const k=path==='/'?'start':path.slice(1)
 if(Object.hasOwn(publicPages,k))return front(k,db)
 }
 if(req.method==='POST'){
 if(req.headers.get('Origin')!==url.origin||req.headers.get('Content-Type')!=='application/json')return denied()
 if(Number(req.headers.get('Content-Length')??Infinity)>(path==='/frivillig'?800000:8000))return bad()
 if(path==='/deltaker')return student(req,db).catch(()=>bad())
 if(path==='/bidra'||path==='/aktiviteter')return signup(req,db).catch(()=>bad())
 if(path==='/norsk')return courseAPI(req,db,false).catch(()=>bad())
 }
 if(path!=='/frivillig'||!['GET','POST'].includes(req.method))return html('<p>Fant ikke siden. <a href="/">Til forsiden</a></p>',404)
 const email=await authorized(req,env)
 if(!email)return denied()
 const owner=email===env.OWNER
 const row=owner?null:await db.prepare('SELECT roles FROM staff WHERE email=?').bind(email).first()
 if(!owner&&!row)return denied()
 const roles=owner?[]:JSON.parse(row.roles)
 const u={email,owner,ownerMail:env.OWNER,can:k=>owner||roles.includes(k)}
 if(req.method==='GET')return workspace(db,u,q,del)
 if(del==='kurs')return u.can('courses')||u.can('teacher')?courseAPI(req,db,u,env.BREVO_API_KEY).catch(()=>bad()):denied()
 return action(req,db,u,env.BREVO_API_KEY).catch(()=>bad())
}}

const css='.dates{list-style:none;padding:0}.dates li{display:flex;align-items:center;flex-wrap:wrap;gap:6px 18px;padding:8px 0;border-bottom:1px solid #e1d7cc}.dates span{flex:1;color:#675751}.dates button{padding:5px 10px}#main button[data-act^="edit:"]{border:0;padding:4px 0;background:transparent;text-decoration:underline;text-underline-offset:3px}#main button[data-act^="edit:"]:hover{color:#610808}'+".gift{display:flex;align-items:center;justify-content:space-between;gap:18px;max-width:820px;background:#ffe9dc;padding:clamp(20px,4vw,42px);margin:24px 0 16px}.gift h2{margin:0 0 12px}.gift strong{display:block;margin-bottom:18px;font:normal clamp(29px,4vw,42px) Georgia,serif;color:#480017}.gift img{display:block;width:clamp(138px,19vw,192px);height:auto}.gift .vipps{background:#ff5b24;color:#241410}.gift .vipps:hover{background:#480017;color:#fff}.grass{max-width:800px;font-size:16px;margin-bottom:40px}.groupRow,.choices,.controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.groupRow{justify-content:space-between;border-top:1px solid #e0d7cf;padding:12px 0}.groupRow>div:first-child{flex:1;min-width:min(100%,330px)}.groupRow label{margin:2px 0;min-width:0}.choices label{flex:auto;font-weight:400}.controls button{font-size:15px;padding:7px 12px}#categories form{max-width:950px;margin:0}#categories summary{font-weight:600}.contactLine{display:flex;flex-direction:column;gap:3px}footer .contactLine a{font-weight:500}footer{gap:20px}@media(max-width:560px){.gift img{display:none}.gift{display:block}.gift .vipps{width:100%;text-align:center}.controls{margin-top:6px}.choices label{display:block;width:100%}}.coursebox{padding:18px;margin:14px 0;background:white;border:1px solid #e2d7ca;border-radius:8px}.coursebox summary{font-size:19px;font-weight:600}.tabs button{font-size:16px}.line label:has(input[type=checkbox]){min-width:140px}#main td button+button{display:block;font-size:13px;color:#6a5650} *{box-sizing:border-box}body{margin:0;background:#fffdf6;color:#2b221f;font:18px/1.5 Aptos,\"Segoe UI\",sans-serif}a,summary{color:#610808;text-underline-offset:4px;cursor:pointer}a:hover,summary:hover{text-decoration:underline}header,nav,main,footer,.wide{width:min(1120px,92%);margin:auto}header,.line,.bar,nav,.split,footer,.row{display:flex;gap:14px;align-items:center;flex-wrap:wrap}header,footer,.split,.row,.bar{justify-content:space-between}header{padding:22px 0}header img{display:block;width:165px}nav{width:auto;margin:0;gap:clamp(12px,2vw,28px);font-size:17px}nav a,header a,.row a,.tile{text-decoration:none;font-weight:600}nav a[aria-current]{box-shadow:0 2px #610808}main{padding:36px 0 64px;min-height:62vh}footer{border-top:1px solid #e1d7cc;padding:26px 0 42px;font-size:16px}p{max-width:68ch;margin:10px 0 18px;white-space:pre-line;overflow-wrap:anywhere}h1,h2,h3{font:normal clamp(38px,5vw,64px)/1.08 Georgia,serif;color:#610808;letter-spacing:-.03em;overflow-wrap:anywhere;margin:10px 0 20px}h2{font-size:clamp(28px,3.5vw,37px);margin-top:38px}h3{font-size:25px;margin:12px 0}small,.muted{font-size:15px;color:#665753}.hero{background:#ffe7db;padding:clamp(25px,5vw,68px);border-radius:3px;margin:0 0 32px}.hero h1{max-width:18ch}.intro{font:normal clamp(20px,2vw,24px)/1.45 Aptos,\"Segoe UI\",sans-serif;max-width:56ch;margin-bottom:26px}.tag{font-size:13px;letter-spacing:.11em;font-weight:bold;text-transform:uppercase;color:#691919}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:18px;margin:22px 0}.tile{background:#fcf1b9;padding:22px 25px;color:#480017;border-radius:4px}.tile:nth-child(3n+2){background:#dff4fc}.tile:nth-child(3n+3){background:#eaf3da}.tile b{display:block;font:normal 27px/1.2 Georgia,serif;margin-bottom:9px}.tile span{font-size:16px;font-weight:400}.row,article,details{border-top:1px solid #e1d7cc;padding:16px 0;overflow-wrap:anywhere}.row>div:first-child{flex:1;min-width:min(190px,100%)}.row strong{display:block}.row p{margin:5px 0}article{max-width:780px}.prose{max-width:760px}button,.button,.light,input,select,textarea{border:1px solid #c7b8ad;border-radius:6px;font:inherit;padding:10px 14px;background:white;max-width:100%;color:inherit}.button,button,.light{display:inline-block;text-decoration:none;cursor:pointer;background:#610808;color:white;border-color:transparent;font-weight:600;line-height:1.35}.light{background:#fffdf6;color:#610808;border-color:#cdbbb2}button:hover,.button:hover,.light:hover{color:white;background:#480017;text-decoration:none}button:disabled{opacity:.5}label{display:block;font-size:16px;font-weight:600;margin:10px 0;flex:1;min-width:min(172px,100%)}input,textarea,select{display:block;width:100%;margin-top:5px;font-weight:400;font-size:17px}select{width:auto}textarea{min-height:120px;resize:vertical}input[type=checkbox]{width:20px;height:20px;vertical-align:middle;display:inline-block;accent-color:#610808}form{max-width:830px;margin-bottom:20px}form h2{margin-top:12px}.line{align-items:end;margin:12px 0}.line label{margin:0}.bar{position:sticky;top:0;z-index:3;background:#fffdf6;padding:10px 0}.notice{padding:12px 18px;background:#ecf4df;margin:12px 0}.sub{background:#610808;color:#fffdf6}.sub nav{margin:auto;padding:12px 0;gap:20px}.sub a{color:inherit;font-weight:400}.sub a[aria-current]{box-shadow:0 2px white}.work h1{font-size:clamp(33px,4vw,48px)}.work h2{font-size:29px}.work{font-size:17px}.scroll{overflow:auto;max-height:65vh}table{border-spacing:0;width:100%;background:white}td,th{padding:8px;text-align:center;border-bottom:1px solid #eee}th{position:sticky;top:0;background:#fde5d9;z-index:1}td:first-child,th:first-child{position:sticky;left:0;background:white;text-align:left}th:first-child{z-index:2}td button.light{border:none;text-align:left;text-decoration:underline}dialog{width:min(94%,550px);background:#fffdf6;border:0;border-radius:8px;padding:22px}dialog::backdrop{background:#29080877}.draft{background:#fff3c8;padding:14px}.editTitle{font:normal 34px Georgia;color:#610808}#preview{padding:18px 0}#main:empty{display:none}#main form{border-top:1px solid #ded7cc;padding:20px 0}#main .line{gap:8px}.work #main button{font-size:16px}.work header img{width:138px}.linklist a{display:block;margin:9px 0}.linklist{margin:18px 0}.line small{max-width:32ch}button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #19719e;outline-offset:3px}\n@media(max-width:700px){body{font-size:17px}header{padding:16px 0;gap:14px}nav{gap:12px;font-size:15px}header img{width:133px}main{padding:18px 0 36px}.sub nav{gap:9px 16px}.row{gap:8px}footer{display:grid}.hero{padding:26px 20px;margin-bottom:16px}.grid{gap:10px}.tile{padding:18px}h2{margin-top:26px}.line{gap:9px}td:first-child{max-width:37vw;overflow-wrap:anywhere}td button.light{padding:4px}td,th{padding:5px}.bar{font-size:15px}.button,button,.light{padding:10px 12px}.intro{font-size:20px}.editTitle{font-size:25px}}"+"fieldset{border:0;padding:0;margin:24px 0;min-width:0}legend{color:#610808;font-size:1.15em;font-weight:600;padding:0;margin-bottom:10px}.checks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));gap:8px}.check{display:flex;align-items:flex-start;gap:11px;line-height:1.45;overflow-wrap:anywhere}.checks .check{min-width:0;margin:0;padding:12px;border:1px solid #ded6cd;background:#fff;border-radius:8px;cursor:pointer;font-weight:500}.check input[type=checkbox]{margin:2px 0 0;flex:none}.checks .check:has(:checked){border-color:#893d39;background:#f9eeea;color:#610808}.checks .check:focus-within{outline:2px solid #19719e}.board{margin:28px 0}.board h2{margin:0}.board .split{margin-bottom:16px;align-items:center}.board article{max-width:none;padding:18px 0}.board h3{margin:6px 0}.board p{margin:6px 0;max-width:68ch}.message{white-space:pre-wrap}.tag{display:inline-block;margin-left:12px;padding:2px 10px;background:#f5e8df;color:#631b16;font-size:14px;font-weight:600;border-radius:16px}.filters{padding:16px 0;margin:10px 0}.person summary{display:grid;grid-template-columns:1fr 1fr auto;gap:10px;align-items:center;font-size:17px}.person summary:after{content:'+';font-size:24px}.person[open] summary:after{content:'−'}.person summary span{min-width:0}.person small{display:block;font-weight:400}.person summary span+span{color:#574947;font-weight:400}.person[hidden]{display:none}.schedule{color:#604f49;margin-top:0}#main h1{margin-bottom:6px}.work .sub nav{flex-wrap:wrap}#postDialog h2{margin-top:0}@media(max-width:650px){.person summary{grid-template-columns:1fr auto;gap:3px}.person summary:after{grid-area:1/2}.person summary span+span{grid-column:1}.board .split{flex-wrap:wrap}.checks{grid-template-columns:1fr}}"
const logo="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"
const ico="iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAMAAABlApw1AAADAFBMVEVMaXF8KR97KR+qVQAAAAB7KB9VAAB/AAB7KR98KR9/PwB7Kh57KB57KB59KB//AAB7KB+qAAB7KR9/Kip7KR98KR+aNBV8KR57KB57KR57KR59KSB7KR5VVQ17KR56KB58KR9/fwh9KR9+Kh98Pz96Jx5+Kh96KSB9KR9tJiJ+KR9/LAB7KB58KR96KR97KiF/KiB6LB5mMAC0SzJ5KB+AKiB/AAB6KB97KSB7KB5/Kh98KR96KR9+Kh91LSF+KR94LBx6Jx6RLxN7KB96KB+BKiB/KR+AKh9/KR96KB54KB57KR98KR98KB58Jx57KR98KR58KB9mMzN+KR98KB55Kh5+KiB7Jx18KB57KR6AKh97KB56KB+CKyB+Kh97KB99KR97Kh56KB58KR5+KR98KB98KR9+KSB8KR99KR99KR97KR57KB5+KCCAKiB7KSB8KR98KB5+KR9+KR97KB6AKiB+KSB6KR17KB58KB97KR99Kh97KR59KB96KB98KB58KR57KB98KB97KR59KR94KB59KB98KR5+LB59KR97KR98KR58KB97KR57KR96KB7/YAB6KB54KR16KB9+Kh98KSB8KR99KR98KR98KR+AKR90KSGAKh97KR5+Kh99KR5+KR9+KR98KR99KR97KB9+KR98KR98KR99KR96KR9+KR5/Kh99Kh9+KSB8KB5+KR9+KSCAKh9+KR+AKiB9KB5+KSB+KR9/Kh99KR99KR98Lx98KR55Jx5+LCJ7KB6BKh98KR57KB9+KR98KR9/KR9+KSB9KB5+Kh97KB56KR56KR6AKiB8KB6AKiB7KB97KB5+KR96KR9+KR97KB5/Kh97KB58KR7//wCAKh97KR5+KiB8KB4AAAB+KR9/KiB6KB17KR5VKiqAKx+EKyF8KiB8KR+BKyB/KiCDKyGELCGAKiCCKyGDLCGCKyB9KR+AKyCBKyF+Kh+FLCF+KiCFLCKCLCGELCKEKyGHLSGJLSKMLiKAKiF/KyCILSKDLCB+KR8RQMosAAAA5XRSTlMA/P4DAfwDAv3+BELO1jkB+wP8Bvv7Bdl+RLo30QPfCKQC/BgEE/4d/Qf9Bun9/Q3+EQUDJf0ELxb78T4z2grLGi0HUDb+9OrpICdZcnA6VnWFBc99I987qY77sP3+1ECuR1v43N3M76abtVJgLPUfeJKx1/r87SpiMZWg2NVN+p2M/HzCQxnGDGeXou2Zf/wCShtF8V/F84qs+hX5tuC5v9BUvGmjg+X+aNLtyOfJ4d7Zj+fhxuPze2wQXTgPwP24bfWIgPdkquRss/fnftSl+km68/rhzwHfZOXrAqbkvO8G4ff+v0tsUAAAAAlwSFlzAAAWJQAAFiUBSVIk8AAAFRxJREFUeJztXXl8FFW2/rqrumvBsXp3GM2LabIQIiEJIQlb2IKEfQk7KltA9kU2wYFhExCVhyigw+KKIPhkxhFRkRl3ZxxnxmU2cZa3VXdXqkn3JAFRZt683+1sfSsYq6s7Bt7r7y+pMrfOd5dzzzn3ntNAEkkkkUQSSSQK7DchYV9K4soY5/wGcLiaIeGDW+b8SyuY8/koWHH1gkNFzSp/K/DWdQCDqxcc5obcfCtYqV7tBK7zmeRWYAkkCbQpkiPQ3vh/OwIsrm0CLMux1zIBFt2sf5C+VUFZieM4iU0MARbOfZuQ9u2NgWQV6/8jTWQTQUDEWCU4/0r90TZgOCB7T58bC7sBkj1+AiIW+rv+4NI6fDt2KmdHyqh1N82uruZ//v6gbKRwcRIoQnG5n5dtyohvxUzlOPT+aa3iq5Zl2f+FetMg8iQeAiKW9g2bZNl87NYB38IYsMh/sIcq9OQFQRB4Fz84fHN+tEAxExCR9aRqIW9sypG2JyDh3sNBU+R79eDdNesHQDRKQBJRXKk6Im+E6kf2NDBg24wIh9EPnDeZKYnUE/c2M4iNAGPH6NXhevllmfctbFgFUtsxYJFxv9qFjxbJ4V/yUBODmAiI2LHc19yYJTCioZ0dQ5HSVgw4Dnv3hygZef+ShxsZxEBAErG2osbdPJyWwJhIM3Z89lbvqGmZaAYF6POjhmnbxKDXqAap9BPg0vDMaZ9FiGqmfgpx2HYy2Kt3wm1WThQlSRQ5sOOQVRGkGOSG/rIG9pgIcHA+GPTmRr0RqvcvJYuYwT3KyqqfrEmsSuKaFx4HEQdO0Qwc6vFOkQ/qJWBF/vdqXLQ2CN5FmhCxV+Vlh9pvRyJt7JQ0lNz94KEFDy46AMkKKw70q1fejbApn2QTW0YnASs69VNcUdNHlmU+NBNWMFh7otYsy7aaRxO4kEXkj30gUKeqdernYzMgsnZkrWhSfxG4aubXT2AdBKwcOvUL2jQvlPchwYqSO8JEL5mr3ypO2CQSMb1SyTTZLBabKVN56WOILIMBQ/yUNjUFt0DURyAd+c9r5ef95yZA4lD6ScPk7Km8mCDbiBXx3NSQrUFa3lYVGo8UlsHMg8ei57DQNTSL9K0OAlz2G4pGfnPXqoVI4aRxM5SGgeX9lc7ErAIJIwLeqM7mvXUbU1hJxMgAJaq5dkkHiHoIYOSlH9BPBVNgGZjdcL5f42p8VD17cULmkITx56N2G9K0W5mcTXa0jXQ/WtQKSLoI7Ar0pJ+6lSnYLaLbgi/cTV+R5d6JmEMsus8IdqHWqyy46uZxEodu/agNja9aIUIXgfE0c8GtrENaAbZtbZZfFmQhYXHsp04G3bTKc9fMJ57N4tVE4zUTuMHK6iLwXYqAYKpbDrsHi/sGoh6b/7a/PyRimca9EKwomRyMXgWRMX8bjIjh4a5xEzB7g2ORPg4bTviix9N0/onI19MK4g5XsEUcfnGQVpqCKTgS6SIeveiIkwDvDY2ApztG9MiktkaLch8YcCic3C1+ZcSJ6Fgepto3d748Gh6p4JOgJS4CFv+7s5CN1I0KPcZ86A4iOIP5X21KwFJgx2HAHNp44P95ujc8yKoM5cZBwKGWd0Aqlm7XGEYyHx4EK0SMruLzHo6LAStJZBKKmLBCwyD0ciFyMOnWxoVsgIBLWb8GAzHpXNBBawlb3XJwsKOw3N8z/HyR8UnEiWQvYRgWIob2pd0Ai1pxAE7MquoqGCMg2JSnM5CNvb8MUV1TbxsSz7jbKdUhbw6cMeockLCVdDY/G/gDwzJY85cQNU9tgUOprAdjgiZDBMwm5Z5sdhy2hDNpFSfbAhUl4KQ07n1iWGwm+sjQEEgpGPrO1jk/v2ny6FJYOQav96qlPuVS7oddxKM1Ecs4RgLmzuefhb17yk7FS08f2RFckQWyU+68SNoSZLexiFEa69yyX7m9yu+7qH5/uMRaGSzMowy4iAkgMtj0BdnoYiPAZ656Dh4udXKdZpOUHcqTWeDS0rBOqW/KErjPiIvModPTdV6HiedNltzLgWnbyM6lMeBkU2B8hAFxzmMikOt/azScbOpdSqP11giXcqoTrLvhvOdig2HRs+ZFAwQ47HmyxtbY37xbmTgJohXzNWaMVx1DGLwT8PKxEFjp7zUTOWgpv+BSFrwGK4P8BU2vbIF5sU8hCfnPR5sm8r+GljwFD1KfaN65CMxd1ZEQRTx3sGqlfgKBzqt7IwfOFvKbTcGNHtYuYtiTza8MEeBw5MvZVNu5mT3OIAdLJ1ZRC9nsDS5DugcdjwZqv2/XR2DLpRPT4eFwpE4jP+9Vd4Er6o6HyqM2nZ41U2KfQixufEGhg4i8t8cZpKL3Enohm73qo+CcyDr05QqdI/COMhMFDF7U9r/J/8tFEEUJW3rkRUVcTOrdBtYAi9Sd5zvToh5bNRypuFv1Up81u5WbSzFQwivXjdPnD4wdgwIRbzbsH02whE/MJC8ypineqA8L1bdOMKJGmRR89ts82sLKPPgxBmLsRbrnzG7lhQlwpmNPgS4C3NBUVsRDU+nukV2BygHwiHi9UrFFa1ZLYAZxDGIHl44Nmp2L958ogwfztD65Sz0xHJKT1RlWIf7ohHO0gS47lBey4EzBc+9SfoEsC5kdDDrHbAE6no72uWTZETo8AWmlT1AKSpbl2zLVyVngdAa2JIn9jycCtP3jUj45CydSHwx6b6Ne2JR7jDv3HjzVQ9YcB/TLZ9Gp4VSlGWZTcPWyfL2ROXuLaeium5GKHOzZqtARBJkP/THiWhqEiGWNgZqmDrnLymBo47lKMzZ7L+3TF5VgrOi4ioQdouRXjqRLHpRNDGo3hs4HH44nxsimYYaiGeuLy5GDYS0ZWPx97boWcTpeO+6jrcKaP3NSDh7qVaUZWMGrEs8yDnDYo9m5ZFNgDAZegQFf9X19+4AHL9KdYlNmONkcDP8oU/O3ZlNgS7wHBXZsqBKo4RaEquEYiML1muHWbwtN8lITyBLcWoocLFql9QvM3sCu+B1iBm9rtKb52JIOyEb/F+gIuX4Cr9RER+b4cN/+yMHwHlr5+c7hEWDiDkmwbMHjmlgyf7m8GDnoNqPOxBshQEXmzNX7X0e2NlZMpmre1M/Q4jaGAXDo35eOqch8uHIoPGzapvNdbos3sMVfeA/ZKD6h2ddkS9XqhxIiPwnNrR3y9+jjLLIdHO+PghTMeuR80zmdMQIWZR5EZKzXdJHsCs7pg/REiB/ZDXqf8NNyWQL9OhE/YPFcpXEaGSLA+1/OAoP3NctMcClb+yfwqFXE9Dsv2zRXcCuyiOeUOqVHyBJ54vJ/R68/oM62NGCleh+y8aq60hINm1v5TWlCD1pF3HgumEndgj5W96NiSClpmP4dJY886BLoq9cf+Or2QD1u/0e/Ig5l/6U0PmjAhbFIS+zlGxFr5j5wC4Wjn97QB5zEoNujn394yy23fPjp9jR9BAZNu+fmetz/2EyIeG7a/Q3/bnx6d+RaVULRHaXbOtEoWbotcobGISPyaluGgftCEnvFqFX86r8Fvv6gIepuiS4CKSzXDImQ4FrAsJStwH4FaF5xRd9MoCM8XHxAK/JPm/Pr78SFX8+u1gTaaAjVv4vvC+vX33D91zk4LKzHa37miw/kMl2rqIqv/cGD/+drzwtYWH/vd/Hx4Zvkl+Ns32Sq7tgKgZs0tv/VB0H4W5JAu0JIjkA7Q0iOQDtDSI5AO0NIjkA7Q0iOQDtDSI5AO0NIjkA7Q0iOQDtDSI5AO0NIjkA7Q0iOQDtDSI7A1T4CJiE+6JAgLnTt2joBv8McH76RQJzt83yrwd0nA1388eEbw+u18bWfl+f7WgIAWzzp+rgwau0Nrce3Tb5XB8T7jbNtWMmk3YvDcNavhaflva+0dKu1e/QDa4GeM7KcppasTtKy8wo3CiTP10tiqP9ZEZMe/x6Nvz52FtjzwV8bnr/x042cvnPiM9vfiPz/3y0FI7HIuHn7Iarhx/96qE+CU7qldDy1Xxl8Pho/+3IZnHj2y1UN/7790o91ntT/6qupkT9QjvdGym4JxT/+R4hqerByomNCGXApJE3KZYrGSpUkMBeuPtb42K37rsT44OzIX9h8U99OJWfyGU+o9U8a4fIv2ZBABrvZ7uuCXu11yJNZKMBjcaVh8V5l7mKkF+HsE5p71Hzm1IUJYyAi/1B0+QEC838ffBipOKM2K01jeWTqI3uRUoDXtmpv4NUu6ZggfcVg6O+1+eOC6cJzcGLNkKiLvQYz+boElo+DBxn9NFd5ef+Q4oRkg4roc1h7HVV2K2MhovRU9AVe3dcuNVfONte9kYEckuROM3CodxyI485uI+zocIJOn48kgC0Hw+DIF9Gf5EMrOCPZrLJbeXICPFjzb3SWl2xT3o8/JboID/fya+Un+b9MEcbSt5ItyrNIN0JAtqiH12Igpi+hb5rLDmUEiuKTn8G9p7XXCc1eZQoYD8ZcoBIhTL6KbrAaIiA7fOWTMBDDQ13pjIvqt8riWwZpWDuELqQSyXMZT+QfqVIZKoLcpQPJC9BFIKjJqZcdoSGjMBDLNEkdJrViRzzLQMKB9Rc088fiP0jyXDDSR/eWTXkbdn3GHMZ/9VF0URUCy+UhfZCDdZqxsSnz49GlHG6u016HDJybTvJExqi0/Bb1VCp0ZnCgZNP+4GbNxHSETw6DmN6cPVYPE8nyMiq/FcNVWhqzW9k3FE4rxlJpOmTbWT2AVJXQZ06zKJymRt35jcBy4Y5tkDI0NU/MQo9ZGGfM/mdReget2G7rHNxZCiebPl+bZ2FSz8Au6c2hIdk2Z1Zf0GwuDuWnqQyGTvRRl4TNmVOHI92QNmWwiM7ac/huXYQ0D7rddVGzMZMFwHBYXKorAcI6jmTOTdin7QXbxSPIQR9NzRNz57yRSDGyECQsiN7dBZeyfi1ED5b20yawuZQZf5JElJ1K1ZdHNvIVSNnI3qhl4FZ2IbuF4jZ7AztLDXiREkpW/zPK0vEqk18j6qfscEAjvy34/FkUoP/Jiaxef+CDLGRb8YpGEwi8bxZSseFdOvlLcCtzB8TOgMP1tc2JFnxmj2WQGBEbWuS5WNS+WfCgpN8l3f6Aev7oTHjS8YwmP5mvfaQMA7Hwl37qG4It+BOS5BUbrBhU1dS6I3znIIh2Bs+0yBMxhQ8PQw5KTql+/dbobP+qkWQ3XNSDZpAbXlGCHMx8hDLsIrVjYl7H0QQs6sQ+EDkrdlGFbuqpnVyMgciqCKz0xWBO815lCsu1ZGBTFoisiD5zlOY6Dby7ZpOBNcChrHEKWQIVQyFyErtO69fIDnUiKaww7AbVFZs/ILiV+9OlHLyn3dFrlpPU8U4fKHmWiBHAWy6ru4zcpZaQ8fnfIm07SLIDI0np9yva/HdXcH0hBuL1v6iOmB0amzLPSooiXNBmub9JOot776hye7UgyIOVo0/BbmQr43BXRI1a1IoS2FmWm1dHZZlGNOu+/sjGoNMhhwGPzFZ3D6l68rbipvfeVYMgcinIGLH9Xb/f9OstGUgxZNAx2Bu8jdSv++NQ2JGGnTXUh2RZ2KxM2wEPfrEq8zZDLqW7ZgrspK4cZXDxtb0mkUJkEsZlXd+7MJXUVTMECd36VvFmotlEMBhPdxTZGQJTuO5WdlOgfhYb8IlNyhh4JOfjtMvKV5WTuJYkRvqd5CcYhB3PKDZe3QsxopIaKpA0ieL/4TNwsjsea9xPDRAwd/77aDhxoIK24HJ9JweggOQVWK2RBAODYCFuDanEIJdQos2odF34kKTz7dnelH5tJCrB1/YibsCwl2mrMddX/jquEIyNFRyKDx7OiNSve5HKHiRu/QsTkIoBlWqTXWcsLhS+4wA86K1xh01Vd26A8bnTBAa/WEQyyDH0TiqvweyN1AHAveVRAQtjcSGb8hhRRaPz6O2Az5w6AlycHj1ZyBJJ0hHxKpU/m+v1bYHkxKAl0elxBlMRHcoysnO9GTBRa8zsDc7LSEAuU2QNcZgc/clc/+nhxK4efpCyiwwSEISpH6OIwbNRNdoizzcrL21IzFkMC2l7lFiOcHlviEUY/cPOdMkD3ZE5us4cH3p5Key7sTxSIycKjqqfzdiTgNgc8dVfaBbLoVYWE7/gqYPHaL2kv1Dery6tpJ897YSUhnUXNQx6+n4yLCHlClksaFLUDrWyEEwaJrUIeNmUrTqjEovLNaWilBfBSBym0KXObOFzCSrZKeIdpUGLmsKVhRAlZE0M0wm6sil0bjEYfTn1Hd6qprWmeh9EKQVjelQ1Z/falBvWJKhoKoe17qiYtwgWd2mjg7n+R0bpjMxZRez18ZRarj74MIgf8NA5pbPFZDabXZY85VCnhB1oSpgRCVCYqz8iyZspuFtb2MXx917kVEvnMauIXXRggPeXkwLiDEp2zq4Z7K/1B5Sj96UZteJagkNxL7JVmoKvRvr/7ApNJNziu5MUG9VLgOW0JmhuuHICimCXMOzZfR/+++8WPJOB7glMaGXwqmKSLcoRMqgM3gvQEVNX8GT9uajeg25OSn2aZuBQ1y8lQ2gF2NRuTvLNhP6oRRp21q30V5YQrcDRASPis+7Lqo9gxlB3uuQ4HTe2qH0LSREALtLQnxJgCFFgJW5eXXgh+biE/JeiVagjT12XGnPlbzsK/5M++XGEz42KGHBt87txErhp0xqKYy+NTlm1BMpHN/2KQgx3JUT0Kb9MV+isOv1ZVInuxDPYkd8gZNanTQTMXuXxpWRjiJkA7Cgrp2sh8d4LG/Pb7iqK1PA7JRJ2rGj0bniv79m0KG0d020VBmXnVGolm01fVM5qs8r9YBv62YojDda1ufbdWZTJG9t1GysKj9ORJov7yxnpbf7DRhym1y9is/9WTfWQGO8L2ZH/m0CeZXPkqp3A27oGT7/ZxsI3iPlncvRkPvbbQfDEdeHJymH0S8rgat5m4+U8pfNjhTB2HSg2SMg6HLLIPDHB4ryxxaXgtTfnmkJB5fbao/PLwLZBPYYrgMOoXqGVyvIW528GrpzZJYjDRo8Yc/ekHcDutlvBNBhMH/KPUy3PTYzcmZOaVhGj+WGktkQKiufe2PIU3eClP45JTxet3+4PenHktPia/kk77kpBv2uJAK6kLq4pAldCkkB7IzkC7Y3/AyMw1+duLQHDdtUTuO6aH4HQNf0L0cDi68tubAVlbZp/kQRar5MWQbL/k0giiSSSSCKJJJJAM/4Xn3dcqFZ3SpcAAAAASUVORK5CYII="
const vippsPNG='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dGlrXill6BJ603Xd0CVs00ebtrIufWilj2nT5cbUHq1opa/3Qf9ow9zcXE466aScfvrpOe2003LAAQfk4IMPzrHHHjt0aeykK2M6Aqxik9Dx+te/Puedd16uuuqqbQFk06ZNQ5fFTsa0u7TygenkcLlW+pg2XW5M7dGKVvp6H/SPNm3cuDGHHXbYtlBy6qmn5kUvelEOP/zwoctCABne17/+9Zx55pm54oor8sUvfnHbqAftGtPu0soHppPD5VrpY9p0uTG1Ryta6et90D/at99+++VRj3pUDj300LzpTW/KMcccM3RJa5oAMpBJs19yySV57nOfm09/+tNDl8MeGtPu0soHppPD5VrpY9p0uTG1Ryta6et90D9Wl6c+9al5+ctfnlNOOWXoUtYsAWQAb37zm7eFjte+9rXmdawyY9pdWvnAdHK4XCt9TJsuN6b2aEUrfb0P+sfqs//+++d5z3tevvu7vztnnHHG0OWsOQJIRYuLizn77LPz27/927nhhhuGLod9MKbdpZUPTCeHy7XSx7TpcmNqj1a00tf7oH+sXo973OPyspe9bNvEdduxHgGkkkn4uPbaa7cN+1166aVDl8M+GtPu0sqB1snhcq30MW263JjaoxWt9PU+6B+r29FHH533ve99eexjHzt0KWuG54BUcvbZZwsfAACNufLKK/MzP/Mzefvb3z50KWuG54BU8OY3v9llVwAAjbrwwgvzhje8Ife73/3yzGc+c+hyRs8IyIyVUrZNOBc+AADade655+Zd73pX7rzzzqFLGT1zQGbs4osvzqMf/Wh3uxqJMe0urVyz7Pr85VrpY9p0uTG1Ryta6et90D/G5ZWvfGVe8pKXDF3GqBkBmaGvf/3rec5zniN8AACsEm95y1ty/vnnD13GqAkgM/S85z0vn/nMZ4YuAwCAPTQ5d7vooouGLmPUBJAZufzyy3PFFVcMXQYAAHvpnHPOydVXXz10GaMlgMzI61//+lx22WVDlwEAwF66+OKLTUafIQFkRs4777xs3rx56DIAANhLN9xwQ9761rcOXcZoCSAzcPnll+eqq64augwAAPbRu9/97qFLGC0PIpyBSWq+8cYbV7SMMd2esBWt3Caxjzr66B9j6mNjWpc+tNLHWqmjD620Rx9aaVOWs136t9J9zhyQ2TECMgObNm3a9gcAgNVppf+YzD0TQGbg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'
const big="iVBORw0KGgoAAAANSUhEUgAAAgAAAAIABAMAAAAGVsnJAAAAMFBMVEVMaXF7KB9yHRB7KB18KB55Jh58Jx57Khx4JRt6Jx18KB57KB57Jx18KR+AKiCDKyAE11sKAAAADXRSTlMA/ARY5THTEBxzv6eMAT7LHgAAAAlwSFlzAAAWJQAAFiUBSVIk8AAAHzJJREFUeJztXUuMHMd5LvyDwexae2koBsIo010YwXYk8kCKtBw5IQVDfkhxRIo2RUe2k4NjPeKDvIgdOiBzIGRGCaQLJShAEiOUrUShYhukoiBwkIOWUowIdgISBesUoFcYaEKAEncWixAEvEtyg65HP+vvme2u6hkN6zsQ4O7sTPU3f/3v+osQBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHg+htASY/12FK0PmbLYCSmQO0bwzHxuYimTlAu++NDTabBIRjwxGwSGYO4CSg77bA2HBbYJHMHMBtgb7bAmPDbYFFMnMAtwX6bguMDbcFFsnMAdwW6LstMDbcFlgkMwdwW6DvtsDYcFtgkcwcwG2BvtsCZrYAkA8kwElA34wE0K9SelNLQOfsT+BmJgAW1q4+RG9iAuiu0P8M3LwEwNz+LhvspDcvAbeshaH/f1MoAj2q/rFKAH2xG4aMTZ0W6BFCPvYdSghQqwRAuxv9fuq0ACWde/7rhz/80c++hDJghgB6gr8LGxyfJhEACo/8Q7A5HG5u/srfP0WoTQk4yyUgDF4iUwQ697fBkPHupuXV2+7Sy4ARArgK5C+4Nk17oP3TVebJhXnvXNQzYIQAekEIQBiy6bGEvbl/vi4fP4K3fHEnWCIA5uP38L9GpgS089Mb3czi/fcf6tkhgL6YvOKXU7IHgNx9PfP8YciCBzTxmgECoJV80tTYAXpsmHv+MGSrr4ANAuiuleQlwcmpIKDXOpDa/wrelaKKqk9ASgOEYbj8OTINgDe0j+VfAuMEADmfkbV3p0IJPLPW1T5AUEha1CaAbl/LvGRjCgiAuW9qNgBf3npeR9UlAOakE6hecnEqagdfzprABMETYJQAoIcyAhCGUxERAuzR74GQXcytryYB9I68tQmmwhfszb2OPFeQi1jrEQBzS/nNNiV2kLYOICIwyIpALQKA7sltgDAMziXv31mcGBlAEUOQT1rUIoD+WdHdShNwy+nJmQSAU/1xRKAOAdDWWJsUAXRfweg0iB62CbIiUIMAIM9p/jalAzpPFoxOk6DPrOmf4mr6a6lBAD2m22WJFYCFtexnNQyA1/UikPlaqhMA7W/q3t+Pdxg9qPE7mgQsIFpgPRUWVyZAvwHS8TCc6Ybs6uQMAQGK6MHgVVKfAP0GCNl6/M7z0RYMTpPJAVq+Pia6Vl8C8jFA8t6Q2gFRcDRJv4geQkQg0dRVCSjEAAofVgR0znQn7hlCe79eDyZBe0UCMOEK/e+rVyxIhn7RpBqEiG3ojRSBJHtdkQBMvSRWkO7tNp8l7BHS+84f06RfCROBxBmqRgAsrGDRptT6ySenVa5lUPKt7/2j99kff5zGdTBEBNjF47UIIHElJP+KOC1+p9IRrLGiOYWvfGpzuDJcXfuj44oBaPnahQYqTKlEQLy/C/AfV4tZiikaKLItA+CTqyueF3ped/W2h2JjtItpH2WjDgFJKaxAgFQBwgkoxoc2n58cHnpyXd47MQPZpHUCZZ0qEYAKQOwG0b2pnzbTNUCfHSaxKQt+Xbm7yLfFpCWsQgAuAMoLyCjfZkrG9PZMKYQFj8picFy6zqEvgpYKBOAaIJYr2TAhMWggUQydXBLQ6z8vvwzVvKC3hBUIoH+HCYDSLDD3ZPolfgPOIH06H5p4KhtDn8YsIa1EALTQv/DvFwTQoxkZCZR3aA/QLqZ/VP4Xc4aEg7J1AhC7wqFsQC4TYV8L0l3Fx2B9uRy6D4nbKhGAxhcpL+hYVknYd4WgpfNM/UtCD6ZtckFjbV0C9DsqZfABEieoITNA92lrgbEHkltQ2hJumQBEnkSmSVcuDUP2vuXnh1aqQyHDvHQGjujVYBQTViAA+63M/xUEIGQXLRNAZeRZXNJrUBoTfq6SBGC/FGaF0Gfy78gGk9AA6XwUwtDy/SYJUI7FXCFZbJsAugvpBghD2RCB+G5GCVAVJ3q48IbWCTiElAEjERAvKWxL8wTEnmXRI7FNAOm8gTIQnBMcaW2XSQKkAIDWI3nPMgHQPos9hTTBsp3dIgFKAOaL9eKQvW/dD7hD1xWXjs/4gQaLBCgBgAuahTTgCZJnNcSLDxedcdqg2CABUgBozgmWf/a/1mMB0Bfq+FOKiKCTCVBNEyCrwBoTmEkUImcWTKDX1kf9YejfKr6bg32LBEgnkO7RvlmSFLQoCXQHsgnU7mxZJIBt8GoAnUdqkapiPve8PQIAYT8MffntFBN5xggQLjfAkj4DrawgLNhspgd9v0K0P0Wx5mjfFgHscnlLiqpE0oNWuyipVgNHIvCSOttphwA2PNkr+wbiUyRwNlGHFgCQbdvOtwMUV26IAKVmsT0o7VCUmLHbSg3zSFQonKFiYsgMAVLL4lpYxiOEHkoqR3ZANX54ehPmIyIzBASPcg3YKTTNqk9RKdEoP+/fb/H5CbSQfKUUwmyy2hABsgOfHsaqJXERLorJLR8noEg/hHBUC2rQCAEi5YByH2cKowkDEax20wOS+5JtC3IJZgngeUcgWMdIXCyR9MctNA13RZ0GTaXYAAGy+ID0zPEPUWpPdEzETkHDIrBBNN6gAQL8+8TmOjuyWCI/2/aRGoqJgIhHshn7+gQwMTgF14Bh8KpyAuTn2DWEBNpIPMK/COhkvqn6BASvlGvAkK2rphKlf8wrgV7mAiC0dCn2aqZuX5sAtsErLxRNRoTB44UKreG+QZASFkfcrVJLmNERdQlg/rnoTXsLfVQAVLt8kpU1XCgEQr772//9s48v8nEh/KNO6ZciHda0jqhLgAwC9Dl38QrVLZ/qmHjbpBYE+pGfP7i5ubn2O3+tsi1Yk7xYC7S6XVMEyLlBuW4I7fGc9Gtiu2gCtPWDzRUvaoy78q9xvgmpBa8LZ2gfM0WA8i9RE5j0aKTbdJRdMIL2meuiNc7rrv0hlbsA+UZk2iZVSKxHgNzfJSZQKwAmh0xAuiTkDV+W/RD61GzsDCUiUI8AaQLxhpH4vEzW+i7HDfW1QQ+nHVBv7S3ZonRopcQZSolALQKUCUQ8r4wJyMikuTIJ5A7GeVfFkJD0SIvMgoQBSlo8ahEQvDlSAOTAipxIGhwzcj63dl+2h2rrYHG/HrTU0fI6BKhEaIkACK1b0BKiOcsEtue1D5OcY62cskwWJ45qEMCWZSK0RADksIb8a+IUWW0sFQvxV2T/K2KZlqUIyHihjgRcQutNEp5qUMonS40Vy7drvmaVoEVa2TwRjKsDT9UJkGmAsp5B1R/bm1/ONc1dNOMHUJ2/w5ZPlsWE8qyQyuBXJ0ARjWsA/1axTCDnc8lSQwSAvvvRu8adAayZTy38KLeflQkYQwDUeE36bEFTmdEBFHlE6e9halBoASL6GCoTMFoARK5cWy4yQwC09WeBlH+CBARhVyivHq/jViWAd1hGf6rpOZAvlK3qupKtoXj4CJqG5yJA9c2hce8+t82VJUDq0qfXRplAulAcZ2PIEboDGY8gRQDaDyJruyzbGZe8ygRIErP5NZ0JhI5GEE3lhZ/BEtFSBO5FFhfwLA6hd/jdigR48itEzuLwcrFgWRspqkKBrRkhoeiPxXrkVTdHtAn8agTIDHPJ2TmeK4+yFTprHHzfjB/Qw8rxYfAa/3QsUaX85c7rK5UI2CsakLHzeCl/tHNel6D1TR0jpFg1RtqZYkeI/LUagt46UImAe0+Xt6jHJhDrGDFVHQS0HsdlNHdyKwX/PtGuRo9VImCPPGyFV0PFHkPG2LD3zGXEWsgahKGhB/V5kZCtihN1QL5UhYDdI2yg6lCHfLSeXpwZUCwdx+0UfryNbSRH+rd+ZkhkHtFcOLssMnPYBjDZIgFoQpabWiwvwndpzQEK6OlRmSgopKvsHKWmWEqet6PhR1xZn+ezahCAnxsRYQIBrFxmdKAEYILIU/bYoVlxrLRXa4IEpgLjcyOoiTLbK0l1WREec/OhBXjNJnhANi5XlADsneNzI5iTYrpTEBAR4C0hZfH66suCgWoEYF6g6hrXzBkM7bQHUOSrEN1YZTnb/lucgWojNDADI0shPd25kdS6TKKD7HPhDCEVggjelbsiBqqN0Mi0GRR8ILxn0EKfIMXWwjMf+DHPkPnrd1XeAhjrLwknCS8XGi0Nl6eG+EfhEUv0bbx3VzUCsEiTbSxiJ+fUKyz0y1Ms//mZcmcoqqNUiQXiMWlFiGoZ2rFraagSYPlP7nGUzPsIw7AiAXJMGlZ7LOmYiec3GWXgLCICp0dMfKmWEsNJFYc0UefM2jU8FBuYJixOiQhUJADZAar/AMtDJJNrDANQo8zDjhIRqEiA7gQeD4P5avBUadiVcYJpUETmhCUs0QLVCEDeUE4qLcmV25uteKT8rAoqAtUIQHaAGB6K9efwvy5e72AG0EZSP/6Hy0WgogRoZVx15OM+kMV5ShQLTWTsfaprkADECxLZ/rKGCWsCQFLDC7WduuhhqmoScGJlzEbU/GLsDdSC4pHAzHEVzDUzeXyeK/gyDdDdBpMYI/NqpifGHgGi7F5iAtjQ5jkBQFOU0jvVS6bB4/PXRgmAyhXaYuAsJgKiLUq/MoPH5/np3HHapi2BIlmBMJS9HNocpbnj88Lc4EnYuFxmC4BlBZQzBPlWJaMESJpxn7N4v5FpUMzWd0UA1tPpQXPzA4QKxHMPxRuuTANQ9lWiXjMM3dj8AB4HQgv/u9Q4e1ugWBQej/g669kiQHiBuBPEhrx70TIBR7F2ACUCxePtxgjYWVqOjztGrALQOFyN+SsWK0xNkNgY0TIkO0Ysg2JemGpYgHZ+E5iaIHH/iFq05qJLCwDUDVMLoDtyTXuGCOBXCuA1GE92ZU1SBI4LESC5O+gMjdAQERc2a5X5cSneNuZQEVCn1+aW+hYkgKddcCu0raHHJyUiEB9fm89MnTM0Q0RUIVEj1Nz9g4AagjgfTzNXUZqZIcLjAOykmvUgYMyOGfU1ALyQUgNmCBAH8xHu7QcBaeBl6Tgd02ufSR64WqvsXi+DbnTRMLT6nhaiWNAcdkQHiXXw35SvoK0DydqrdYpuZhEFQvTQph7XLI4Q1IE+N0SwLsuSQJ/11c9WKyVFv7s7C14reGS3FvdELQiNoq1fyO7d9yh3FMgX4x9+onKT1NSCjn5JMm4jQoXCSC8L8TY9PZrdAARfSHopyWuq9gjNEsAR0HcS8AHZAj072JoEWFrEBGmFD8wWmNttB/dshQBLa9g9hrWE1o2hHYz//GFoaQlXxpAsaDHPDrZCgKUljHMZGeBlhw88mCNg0UnASIDbAuHMwumAgdMBxOmAUQCnA8KZhdMBA6cDiNMBowBOB4QzC6cDBk4HEKcDRgGcDghnFk4HDJwOIE4HjAI4HRDOLJwOGDgdQJwOGAVwOiCcWTgdMHA6gDgdMArgdEA4s3A6YOB0AHE6YBTA6YBwZuF0wMDpAOJ0wCiA0wHhzMLpgIHTASNVAHE6oBXOLNwWGLgtQJwOGAVwOiCcWTgdMHA6gDgdMArgdEA4s3A6YOB0AHE6YBTA6YBwZuF0wMDpAOJ0wCiA0wHhzMLpgIHTAcTpgFEApwPCmYXTAQOnA4jTAaMATgeEMwunAwZOBxCnA0YBnA5glgZ6bkVdWVrCeDpgaAlbIWCSU2U/8pglbIUAS0v4xmKtwfn1sKXJ0k/17IBMDvCBGa09HQQ0fmOEdTgJaM/YFgBEzQjZLf6wziUrumtLJq7e6JRJQONKo/OXevyF7pdPVSHgN5I/j+9RS36WR9ME0Bc+rcXXT/O7eT+b/ekTVa7a2hP/+eePKwmf//TX9Z/76cZuWxSgOxBnc5VfN3cw98Nqd40lf38fVV/wKez6h6bu20yum9ODXwxLc7/t1r1tbvVlkNf4tfYjH9zQjasS9BnkwkF+MSy0H8z+tPZ9g97a8+omR+zWZXa1wQsHoY3dOsqvRi7cDFz/wsXu+kPyrrG5kbddNgC6B/saNvi9qL+f+7GBGyeDB6QaKLntspFrlyP05ofYt/A40V2LaYAAFrwi1AAAeu1sExdvRwC4gGV3WPQlwHz+UU3cOcqu7BSbgG7HRKDf0L2z9Bh6+Te/F5WcyF8Ma+TSVf/9xVEicOuEr94Og1f5EgsLNHPrbPCo2AQlItDM5euHUAG4uKi/GtnQ1dv9k/Ji66VJGoJey8cEQHy+xlIbunpb3a6Oi0AThoCeYtiyl7kS0lyNbIiA+HZpXASesC4CdEf2Yvni1dDzxa/HFAFsICwB7gus286kQAcjP1KBfHHFdRsjIPQv87gfv/xcrGESQUAYsg3O/tz+rj0CwuAnXMbp05greg0mFASEof84/+w7NQyZI0CGPNDW0Cw+yq4zRLFYLLKBfGn0QtcmAWEgLB09iKjiZauWEHATKG1g0Q02TID0d6HV7Zb4IrZAd+ECIEww3RXaJSD0Loml7C33Rq0AWsNRAtDer/3l18wRwIJzFBW16Pfv2tsDdJ83SgD02jlKk5giIGSXKapsItjzBqGVj/IKAqC3z2y9Sl0AIyAMXuPLwfzhgOckbIBiK0oEQGcDwzD8MJgkgPGQAHWGrLkCUIzycsYJi9SDk1VKYzjfIgGMOkMiL2kedB8aBbGrYt/lk6Hyt+vCdzFGAFvnItBGbDLPTDfrAwQiCMOCtGgHmCQgDKLyE2Jyoy3SuBO4vlgiAGIHGCWArUdeJ2oJxQeaxtyTaBgcyLrc+S6+A4wSEAanocwScpEzje1oGNi9JAwz8grpnVcojZX8fp1/JCJyMiwxC4qxHXnn/AGLudCMQFYojpa0VgpfoHOm21RWAHAnSMVniAAolbR1Ag4PcQbYRiQC9ES/LD1vEhT5KKWQ8Gy9Mkpbb5Do3H0DZ4BHBGhawEJWYAnZAUzlaLA0nVpLhR4heAHNP0p/D1OUxrMC0MJUoH+pPEsXO6YVeoRo5w2cAf9kiSVkA9Nq8NuICmBXxBeM+qXCZ6nYJNVrn8GdDxH2IrrZdH6cYjZA9mXgucI4OK1CANDWAdT4sIh6wCyh2XYJaCPL8C7LWs2hkemJSm1yQJ+9UVqHAk0ZJu2dm8ItCM99UajA44TEK63WJwjkOdT8XI3Ix/L0ZkWAHkQeT5SqgGKrTMUlFRsle22sBiLUC+jqEMYLpVSvAuJi5cLKiFrd71Uyg+LNd/S7pf04yO5jA3O+AOhZVuVqgCWvNFEEc1UaJUlPvDvBGpJkogVLkPuXZGudNS8gkD05JeWyX4hXHP3VKq7wb4n+0JJqFO8Iofsw/fOWsU1wi27tnvCByzpGuLMSuZHVOkXvEx3QKMFCwNC0gFqgJTeIDWUWoKRjRHiBsHC9Wqfo8N/UFitVMfQU3jZmhgGqi8z9W+W746my4CXx56f8apUhTzaG0QVED8ps4wImIeo7qk3Ai100D0roi3icyI0EtFYqEhD6ys/CulJElQj1U711Q0WSpcIHMF8EgZGVwp5C2kC6a6VqbZAFL4tNgEkZu8R/j4lA6G8zQkCnmHjxt43sGFE2sDXsVi6OxrEWVpXlnZm4CMhConk3gCkvgz6NmkDpikWOSvXqsH9Z5tNK/T1YwPgxUiiEuQexUKPERqtCfrT06gTE+RbM3xNdUaiSMNI7CoWli+pcWdt43LfKV16jP0AqW1QERP4T5vXO+LKRCgHkl858aV5683i1SHVyRK+o0yCR2kkl+U/9N2GoTgr5pXdFGiw6wcNGCQDXXnUISG+lku7Mti5zEpwz8fwkrwPitvSypsm0ANRrkVE9MYgIyPwnfaa4FrZh5jglzO3XRtq4i5oIwCm+6loEMPE9YiIgu6Kgs1TQVGqn1kYnUxZMfED03IBM2EVxSrd+k5QnTCEmArJhpKiPvMvGosGl9Fur82l4v6oSAFDl0ppdYuIRMXdQaTr65ewmYH1jRWKadrRkJai8a1b4SXG1rCYBMrGG9QPIoBs6P00zEJ2vMPT8JBMNisp09EBovVx1zMQiUrdPMHgNb8JMvJ1e+2ziDTD/fYNZ0RMrGgE4gQuA0BKJm1yXACUCmqg07e/S25+8LpNzzL9qsjz4oX5RA5QIgAgDU2q7dqeo9PcQlz92zOntP7jBpyB137n6vLnHJ6kzEHG6HS8XqzxAyjmrTYBUdFRvd+NjEkA+8p/+5nC4ef22T5gcKABJYSj2AdATrMmOTZR2/V5h/2RZD4L4RM4APPLvjz32o/9YNDtQgSrmk+2GVcO52Y5SlfR8kiuvT4AosWGWN/H5ozTdn0bDFMyO1KD78uEl7gTKakHGSzLQLS5cfmzjpfIefF6J8YkiH+1n89xoHlKd4M1uEQMExN3o3ZLUmPxyzA9UAVkZYdfkDxCDlDKBh/uGD0+LlgfMGTIT+I+MBoLvi/9CC9eA3ExCK/NNmTgwITotsIbljAhYAOXlp7jxhB7CesZU4JJNYho5Pb5By5whEX3Zw51r6Q5MrCshZEOhAXOVDCNHZuRJEaRVYdnuyXHgnoDqdtAdDs1owLyNMHN6/JelltCyFqAXuqrpF++XUH5iIU40dHpc+CBHJqMFjvST5jtsB8gcdjFXboYA0XKJt4Scs3ticCXZAVjToI9l7wxJgJBATP7YtXjakg3QC1509Inj2/0xEqHmCVBqEGtbVpkKSzjaVzYA84JUCkYkQi0QIHvusM+3O0oJ2geUms3mSAtR8I4b1k6OyhkhmB8efMZYV5AG9G4VdOtVgOxG0ObKTRGgCu5IJBYPGbGDj6me1w9pCfC34V3jxiZI8MY4PBb3GxkpR7V+MLvCh33p/RRjh6fl+Sv0/JKatGOXgBd1ny5zhfp+AXOnx2XBCcvHWd4EErodKJtGkZY5YwTIcAwfIOGpqXMWATr5C94saxgxOEPkpRGDDOKpc/bQ0Tx/V/iAWM+kwRkisvUQ648N2erLlgfMQlvzqbJlCOsYMjhBQh5Boqew81Te2lukcQJ8eTYSa5o1SID6KKxMFobelZ1NE8BkwRw9OGRyiIockoL2x9qcoIARoM5NoF3T1QjYW3YqFObRk5yWs2PQxg6PE7RYUo2Ae0sz4KgW6NoeqziXX1dcMEeLJZUIINhpILHfVPdJAap2YQ2d/XoBwNKVctbqlgnAvB11Fhc5qORZTo0RArnOYSUA9BT6OG8/VGGMDqEHtdtcpSb1LTOM2RYAkosFYgHAiyU8kVHh0BSS+lGFQG3XVAODVelevQDgDQPimG+Fs8NIEeQSXqJnVxoYqvnRvnZaA9owIBP6Fc4NIqkfZefosUJzpMHOKBTZynA8HgAtlqhcZpXD03q7EndpkOdyDDSTEZlLN6PFHRN/gD6MKOpVIYDqiyCx1EH7bMYZSIbQWwVNfy/vjioXhsGr1YaolMT9cQKc3hGk2rWTawgsE3Ao+cy4YwLdAWLaR8Wzw/QQKz2SDOQrQSwD3qr9XEBeCcQrwW2AamCqdny+NaIlBsgngxUvEhOvu/q7i81ctgNJTjKeD4EfW5ICUPH0OPK+SSW0B1/dv7nied3V6/90vAkFECEOVJNRHbmO+kKurPL8AMS/Thz+HvnWzz+1ubn2jb+iTT0/SVYVq0CsWOMlDWzV5gcgyjVVDKcE/vyLH394UR63b4SAjgz8k+40ZMgKG9acIIEmWVKTguTNE01etkUP8lXFHRPoEfbUrRdVJQDLgKeDvux9ZA0AZJgST22jiKCmPPOqd41h7QDWw/5SiDAlWQMyYiJ9+VFVArCYkJkbEFEBXOmxdSi/q9gXA3Br3jaHpT/ttsSMAk9/xTtA7weqITs1CcAsTOxhTAbb19KTK3XWOndop/p9g4A4Wc3eLpYHLHkXF3VHSmKo6Qf1L1zEJhU2kfxAQbf3U0O8MzkSAe/KzswXVEMCsPN5/rZJ6kF6ITW3shi3ZyxATQnABlazoblBORVw+3FSIgH+tpyKqkEAPqzwqv1ugPFwZ3/k0upcuopfb/hA85etxkhLX94KxDNWDN06i4qA9W6A8VAw1f6thXXVIgDtC/OumDwfWBn51sH4gLkpAvBhNf76Q2TygFzIpnNR6l28jA/V883PEK6CTL2QXdNk5+sRAJoOZPFKOWtpwqCZIlZwrmf86m1seoAcNDRxnFgZdXaj7t3j9LBuYEne35wKM+BrUxV1CYDO68U3YKsTDYhSSGVEkMM7dQkgtHUg3xTDguRO7ulRAoE+V1WbAEKezY2bNzsloiaO9kdMb6pPAEB23Lz3zv98YUo2AEmNGJBTbWxIQA9euMFiSfOGvzYdCjC7B9BLLw0QQGjn7iAqg4XM87qbn//CVMQBuWoResmPCQIIha8+uXpjJVwe3uj/y/FJpkPQ5jG0TdMIAUDJn3zv658K3/7sj3+TTtfzE3pkrfR2DyME8NEYcw8//PBTqiI2PQB+YBa/7tAQAbwGCGJSxpSBPr1WduGlKQJEKXD6Hp+Itj38jieDBEwr6LG1kim2NwEBAOfjevlNSQCB+ZJbHW4GAgh9itzcBAC5yQkogyOg7SQgdFtgXDgdsEhmDuB0QH/sHeC2AHNbgMwcwG2BvtMBY8PpgEUycwC3BfpuC4wNtwUWycwB3Bbouy0wNtwWWCQzB3BboO+2wNhwW2CRzByg3ffGxmwSsLkFzCIBc49tATNIgAPpbQGOLgcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHB2IC/w+gsyvtiI44QQAAAABJRU5ErkJggg=="
