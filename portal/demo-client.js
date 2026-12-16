const actors=[
 ['admin@example.invalid','Administrator','Andrea Berg'],
 ['frivillig@example.invalid','Frivillig','Mikkel Solås'],
 ['kurs@example.invalid','Kursholder','Hanna Lund'],
 ['nett@example.invalid','Nettredaktør','Teo Holm']
]
function examples(){
 const date=n=>new Date(Date.parse(today()+'T12:00Z')+n*86400000).toISOString().slice(0,10)
 const weekday=(day,weeks=0)=>(day-new Date(today()+'T12:00Z').getUTCDay()+7)%7+7*weeks
 const id=(kind,i)=>kind+':10000000-0000-4000-a000-'+String(i).padStart(12,'0')
 const tels=i=>'0000'+String(i).padStart(4,'0')
 const directory=[...actors.map(x=>x[2]),'Kari Lien','Emir Vik','Norah Bakke','Elias Fall','Amal Hagen','Sigurd Strand','Jasmin Dal','Nora Nord','Jonas Haug','Selma Bergli','Ali Solheim','Vera Eng'].map((name,i)=>({email:actors[i]?.[0]||'hjelper'+i+'@example.invalid',name,phone:tels(i+1),version:1}))
 const staff=actors.slice(1).map(([email],i)=>({email,roles:JSON.stringify([[],['teacher'],['web','publish']][i])}))
 const contents=[],shifts=[]
 function add(kind,i,data,age=1,state='live',rev=1){
 contents.push({id:id(kind,i),state,rev,updated:date(-age)+' 10:00:00',data:JSON.stringify(data)})
 }
 const events=[
 ['Språkkafé',1,'17:00','Kaférommet',4,[0,4,7],'Vi snakker om hva vi pleier å lage til middag. Ta gjerne med en oppskrift.'],
 ['Åpent verksted for jobbsøkere',2,'12:00','Kursrom 1',3,[5,1],'Ta med en stillingsannonse du er interessert i. Vi hjelper deg med CV og søknad.'],
 ['Planlegging for norsklærerne',3,'18:30','Møterommet',2,[0,2],'Vi fordeler gruppene og går gjennom undervisningsmateriellet.',true],
 ['Tur langs elva',5,'11:00','Oppmøte i Vesterngata 5B',3,[6],'Vi går i rolig tempo. Ta med noe å drikke og sko som tåler været.'],
 ['Leksehjelp',7,'16:30','Kursrom 2',4,[2,5,8,1],'Ta med skolearbeid eller et brev du ønsker hjelp til å forstå.'],
 ['Felles lunsj',9,'12:30','Kaférommet',5,[8,0,9],'Vi lager suppe sammen. Vil du hjelpe til på kjøkkenet, kan du komme kl. 11.30.'],
 ['Frivilligkveld',12,'18:00','Storsalen',2,[3],'Velkommen til en kveld med erfaringsdeling og enkel kveldsmat.',true],
 ['Bli kjent med biblioteket',15,'13:00','Ved hovedinngangen',2,[],'Vi ser på hvordan du får lånekort og finner bøker på ulike språk.']
 ]
 events.forEach(([title,offset,time,place,slots,helpers,body,internal],i)=>{
 add('event',i,{title,date:date(offset),time,place,slots,body,manager:actors[0][0],signup:i===1||i===3,history:i===1?'anonymous':'named',scope:internal?'team':'public'},i+1)
 for(const p of helpers)shifts.push({id:id('event',i),email:directory[p].email})
 })
 const post=(i,title,body,scope='public',state='live',rev=1,age=i)=>add('post',i,{title,body,scope},age,state,rev)
 post(1,'Ta med et nytt ord på språkkafé','Neste gang samler vi på ord fra hverdagen. Ta med et ord du lurer på, så finner vi ut av det sammen.')
 post(2,'Hvem kan ta imot nye deltakere?','Vi trenger én til ved inngangen på språkkaféen. Ta en ledig vakt hvis du har anledning.','team')
 post(3,'Påmelding til norskkurs','Vi har ledige plasser på nybegynnerkurset. På kurset for viderekomne kan du skrive deg på venteliste.')
 post(4,'En tur med mange språk','På forrige tur gikk praten på seks språk. Neste gang tar vi en kortere runde, så flere kan bli med.')
 post(5,'Ny gruppe for samtaletrening','Vi prøver ut en liten gruppe på dagtid.','public','draft')
 post(1,'Ord fra hverdagen','Ta med et ord på neste språkkafé.','public','live',1,6)
 const first=contents.find(c=>c.id===id('post',1));first.rev=2
 const names=['Mira','Leo','Amina','Pavel','Lina','Omar','Sofia','Milan','Daria','Adam','Nadia','Luka','Maya','Erik','Sara','Daniel','Yara','Amir','Elena','Marko','Nora','Filip','Iris','Marius','Rita','Tomas','Eva','Aron','Ines','Anton','Lara','Ivan','Olga','Noah','Maryam','Gabriel','Alina','Jan','Laila','David','Alma','Niko','Lea','Hugo','Zara','Luis','Alva','Leon','Ellen','Theo']
 const surnames=['Solvik','Gran','Dalen','Lind','Vest','Ås','Bjerk','Ro','Kvist','Berg']
 const courses=[]
 function course(title,day,time,firstWeek,count,n,limit,open,base){
 const days=Array.from({length:count},(_,j)=>[date(weekday(day,firstWeek+j)),time,'Fysisk',2])
 const people=Array.from({length:n},(_,j)=>{
 const index=base+j
 return [names[index]+' '+surnames[index%10],['3510','3511','3512','3513','3514','3515'][j%6],'Hønefoss',tels(101+index),index%2?'Mann':'Kvinne',1968+(index*7)%37,days.filter(([d],k)=>d<today()&&(j*3+k*5)%11>1).map(([d])=>d)]
 })
 courses.push({id:'kurs-'+courses.length,rev:1,data:JSON.stringify({title,days,people:people.map((p,j)=>[...p,'elev'+(base+j)+'@example.invalid']),teachers:base===0||base===14?[actors[2][0]]:[],messages:[{date:today(),text:'Til neste gang: Skriv fem setninger om hva du gjorde i helgen.'}],limit,open,info:'Vesterngata 5B · '+fmt(days[0][0])+' – '+fmt(days.at(-1)[0])+' kl. '+time+'. '+count+' samlinger à to timer. Bruk bare oppdiktede opplysninger i demoen.'})})
 }
 course('A1–A2 · tirsdag kveld',2,'17:00',-9,12,14,16,false,0)
 course('A1 · mandag formiddag',1,'10:00',2,10,9,15,true,14)
 course('B1 · torsdag kveld',4,'18:00',2,12,12,12,true,23)
 course('A2 · onsdag ettermiddag',3,'15:30',-13,12,10,14,false,35)
 const requests=names.slice(45).map((name,i)=>({id:i+1,course:'kurs-2',data:JSON.stringify([name+' '+surnames[i],'3514','Hønefoss',tels(200+i),'Mann',1991,[],'ny'+i+'@example.invalid'])}))
 const local={'board:Norskkurs':{version:1,posts:[{title:'Nye lærebøker',text:'Bøkene står i skapet på kursrommet. Ta med et sett til neste time.',date:today()}]}}
 directory.forEach((p,i)=>local['profile:'+p.email]={version:1,tasks:[groups[i%groups.length],groups[(i+2)%groups.length]],languages:'Norsk og engelsk',skills:'Planlegging',interest:'Ettermiddager'})
 local['application:'+crypto.randomUUID()]={version:1,name:'Maja Lind',email:'maja@example.invalid',phone:'00000000',skills:'Hjelper gjerne med lekser',languages:'Norsk og polsk',interest:'Tirsdager',wishes:['Språkkafé'],created:today()}
 local['guest:'+id('event',1)]={version:1,count:2,until:date(2),names:directory.slice(0,2).map(({name,email})=>({name,email}))}
 return {staff,directory,contents,shifts,courses,requests,local}
}
// The same portal queries run against tab-local rows in the demo.
function memory(db){
 const {courses,requests,staff,contents,shifts,directory}=db
 const newest=(a,b)=>b.updated.localeCompare(a.updated)
 function latest(live){
 const byId=new Map()
 for(const r of contents)if((!live||r.state!=='draft')&&(byId.get(r.id)?.rev||0)<r.rev)byId.set(r.id,r)
 return [...byId.values()].filter(r=>!live||r.state==='live').sort(newest)
 }
 const occupied=id=>shifts.filter(x=>x.id===id)
 const open=()=>courses.map(r=>({id:r.id,...JSON.parse(r.data)})).filter(c=>c.open).map(c=>({id:c.id,title:c.title,info:c.info,atCapacity:c.people.length>=c.limit||requests.some(q=>q.course===c.id)}))
 function rows(s,[a,b]){
 if(s===openSQL)return open()
 if(s.startsWith('SELECT id FROM courses'))return open().filter(x=>x.id===a)
 if(s.startsWith('SELECT * FROM courses'))return courses
 if(s.startsWith('SELECT * FROM requests'))return requests
 if(s.startsWith('SELECT * FROM staff'))return [...staff].sort((x,y)=>x.email.localeCompare(y.email))
 if(s.startsWith('SELECT * FROM directory'))return directory.filter(r=>!a||r.email===a).sort((x,y)=>x.name.localeCompare(y.name,'nb'))
 if(s.startsWith('SELECT * FROM contents'))return contents.filter(x=>x.id===a).sort((x,y)=>y.rev-x.rev)
 if(s.startsWith('SELECT * FROM current_content'))return latest(false).filter(x=>x.id.startsWith(a?a.slice(0,-1):'page:'))
 if(s.startsWith('SELECT * FROM live_content WHERE id=?'))return latest(true).filter(r=>r.id===a||parseRow(r).scope==='public')
 if(s.startsWith('SELECT * FROM live_content WHERE id LIKE'))return latest(true).filter(r=>r.id.startsWith('post:'))
 if(s.startsWith('SELECT c.*'))return latest(true).map(parseRow).filter(x=>x.id.startsWith('event:')&&x.date>=b).sort((x,y)=>(x.date+x.time).localeCompare(y.date+y.time)).map(x=>({...x,n:occupied(x.id).length,mine:Number(occupied(x.id).some(r=>r.email===a))}))
 if(s.startsWith('SELECT s.id'))return shifts.map(r=>({...r,name:directory.find(d=>d.email===r.email)?.name}))
 if(s.startsWith('SELECT (SELECT count(*)'))return [{n:courses.length,r:requests.length}]
 throw Error('Ukjent demospørring')
 }
 function drop(arr,match){
 const pos=arr.findIndex(match)
 if(pos<0)return 0
 arr.splice(pos,1);return 1
 }
 function change(s,[a,b,c,d,f,g],last){
 if(s.startsWith('INSERT OR IGNORE INTO requests')){
 if(!open().some(x=>x.id===b)||requests.some(x=>x.course===b&&x.data===a))return 0
 requests.push({id:(requests.at(-1)?.id||0)+1,course:b,data:a})
 }else if(s.startsWith('DELETE FROM requests'))return last?drop(requests,x=>x.course===a&&x.id===b):0
 else if(s.startsWith('INSERT INTO courses'))courses.unshift({id:a,rev:1,data:b})
 else if(s.startsWith('UPDATE courses')){
 const row=courses.find(x=>x.id===b&&x.rev===c);if(!row)return 0
 row.data=a;row.rev++
 }else if(s.startsWith('DELETE FROM staff'))return drop(staff,r=>r.email===a)
 else if(s.startsWith('INSERT OR REPLACE INTO staff')){drop(staff,r=>r.email===a);staff.push({email:a,roles:b})}
 else if(s.startsWith('DELETE FROM directory'))return drop(directory,x=>x.email===a&&x.version===b)
 else if(s.startsWith('UPDATE directory')){
 const row=directory.find(x=>x.email===c&&x.version===d)
 if(!row)return 0
 row.name=a;row.phone=b;row.version++
 }else if(s.includes('INTO directory')){
 const row=directory.find(x=>x.email===b)
 if(row&&s.includes('OR IGNORE'))return 0
 if(row){row.name=a;row.phone=c;row.version++}
 else directory.push({name:a,email:b,phone:c,version:1})
 }else if(s.startsWith('DELETE FROM shifts'))return drop(shifts,x=>x.id===a&&x.email===b)
 else if(s.includes('INTO shifts')){
 const event=latest(true).map(parseRow).find(r=>r.id===b)
 if(!event||event.date<c||occupied(b).length>=event.slots||occupied(b).some(x=>x.email===a))return 0
 shifts.push({email:a,id:b})
 }else if(s.includes('INTO contents')){
 if((latest(false).find(x=>x.id===a)?.rev||0)!==g)return 0
 contents.unshift({id:a,rev:b,state:c,data:d,updated:new Date().toISOString().slice(0,19).replace('T',' ')})
 }else throw Error('Ukjent demoendring')
 return 1
 }
 return {local:db.local,prepare(s){
 let args=[]
 return {s,bind(...values){args=values;return this},first(){return rows(s,args)[0]},all(){return {results:rows(s,args)}},run(last){return {meta:{changes:change(s,args,last)}}}}
 },batch(stmts){let last=0;return stmts.map(x=>{if(x.s.startsWith('SELECT'))return x.all();const result=x.run(last);last=result.meta.changes;return result})}}
}
async function start(){
 const key='caritas-demo-2026-v6'
 const {pathname:path,searchParams:q}=window.demoRoute
 let storeOK=true,session
 try{session=JSON.parse(sessionStorage.getItem(key));sessionStorage.setItem('probe','1');sessionStorage.removeItem('probe')}catch{storeOK=false}
 const state=session?.state||examples()
 const studentCode='11111111111111111111111111111111'
 if(!session){
 const c=JSON.parse(state.courses[0].data)
 c.people[0][8]=await digest(studentCode);state.courses[0].data=JSON.stringify(c)
 }
 let role=session?.role||0
 function persist(){
 if(!storeOK)return
 try{sessionStorage.setItem(key,JSON.stringify({state,role}))}catch{throw Error('Ikke plass til flere endringer i fanen.')}
 }
 if(path==='/ut'){try{sessionStorage.removeItem('editor')}catch{}window.demoGo('/');return}
 persist()
 const db=memory(state)
 const email=actors[role][0],member=state.staff.find(x=>x.email===email)
 const user={ownerMail:actors[0][0],owner:role===0,email,can:k=>!role||!!member&&JSON.parse(member.roles).includes(k)}
 const internal=path==='/frivillig'
 const del=q.get('del')||'oversikt'
 window.demoRequest=async (p,options)=>{
 const req={json:async()=>JSON.parse(options.body)}
 let res
 if(p==='/deltaker')res=await student(req,db)
 else if(p==='/aktiviteter'||p==='/bidra')res=await signup(req,db)
 else if(p==='/norsk')res=await courseAPI(req,db,false)
 else if(!internal||role&&!member)res=denied()
 else if(p==='/frivillig?del=kurs')res=user.can('courses')||user.can('teacher')?await courseAPI(req,db,user):denied()
 else if(p==='/frivillig')res=await action(req,db,user)
 else res=denied()
 if(res.ok)persist()
 return res
 }
 const pageName=path==='/'?'start':path.slice(1)
 const res=path==='/deltaker'?studentPage():internal?role&&!member?denied():await workspace(db,user,q,del):await front(Object.hasOwn(publicPages,pageName)?pageName:'start',db)
 const source=res.ok?await res.text():await layout('Ingen tilgang',heading('Denne rollen har ikke tilgang')+link('/frivillig','Til oversikten'),null).text()
 const doc=new DOMParser().parseFromString(source,'text/html')
 const scripts=Array.from(doc.querySelectorAll('script'),el=>{const code=el.textContent;el.remove();return code})
 document.title='Demo · '+doc.title
 document.body.className=doc.body.className
 const style=document.createElement('style')
 style.textContent=css+' .trial{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px 14px;padding:6px 12px;background:#f5ede6;font-size:14px}.trial a,.trial button{background:none;border:0;text-decoration:underline;color:#610808;padding:2px}.trial select{font-size:14px;padding:4px 8px;margin:0}'
 document.head.append(style)
 document.body.replaceChildren(...Array.from(doc.body.childNodes))
 if(path==='/bidra'){const qr=document.querySelector('.gift img');if(qr){qr.alt='Vipps-kode skjult i demoen';qr.removeAttribute('src');qr.replaceWith(document.createTextNode('QR-koden vises på hovedsiden.'))}}
 if(window.self===window.top||internal||!storeOK||path==='/deltaker'){
 const bar=document.createElement('div');bar.className='trial'
 if(window.self===window.top)bar.append('Demo · Bruk bare oppdiktede data')
 if(path==='/deltaker')bar.innerHTML+='<a href="/deltaker#'+studentCode+'" onclick="window.demoGo(this.href);location.reload();return false">Prøv som kursdeltaker</a>'
 if(internal){
 const picker=document.createElement('select')
 picker.setAttribute('aria-label','Vis som')
 actors.forEach((a,i)=>picker.add(new Option(a[1],String(i),false,role===i)))
 picker.onchange=()=>{role=Number(picker.value);persist();window.demoGo('/frivillig')}
 bar.append('Vis som',picker)
 }
 if(storeOK){
 const reset=document.createElement('button');reset.textContent='Nullstill demo'
 reset.onclick=()=>{if(confirm('Gjenopprette eksempeldata i denne fanen?')){sessionStorage.removeItem(key);sessionStorage.removeItem('editor');window.demoGo('/')}}
 bar.append(reset)
 }else bar.innerHTML+='<a href="https://caritas-demo.katolsk.workers.dev/" target="_blank" rel="noopener">Åpne demoen i egen fane for å beholde endringene</a>'
 document.body.prepend(bar)
 }
 for(const a of document.querySelectorAll('a')){
 if(a.href===vippsURL)a.onclick=ev=>{ev.preventDefault();alert('Betaling er slått av i demoen.')}
 if(a.protocol==='mailto:')a.onclick=ev=>{ev.preventDefault();alert('E-post er slått av i demoen.')}
 if(a.pathname==='/cdn-cgi/access/logout')a.href='/ut'
 if(a.target==='_blank')a.removeAttribute('target')
 }
 for(const code of scripts){
 const script=document.createElement('script');script.textContent=code;document.body.append(script)
 }
}
start().catch(err=>{console.error(err);document.body.textContent='Kunne ikke åpne demoen. ';const a=document.createElement('a');a.href='/';a.textContent='Start på nytt';a.onclick=()=>{try{sessionStorage.removeItem('caritas-demo-2026-v6')}catch{}};document.body.append(a)})
