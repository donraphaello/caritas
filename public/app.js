const KEY='min-caritas-demo-1';
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Oslo'}).format(new Date());
let db,volatile=false;
try { db=JSON.parse(localStorage.getItem(KEY)) } catch { volatile=true }
if(!db) db=seed(today);
const $=s=>document.querySelector(s);
const modal=$('#modal');
let me=null,role='admin',page='home',day=today,filter='all',q='',report='all',timer,install;
const admin=()=>role==='admin', volunteer=()=>role==='v';
const person=id=>db.people[id], group=id=>db.groups[id], eventOf=id=>db.events[id];
const first=p=>p.name.split(' ')[0];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cap=s=>s[0].toUpperCase()+s.slice(1);
const fmt=(s,opt={weekday:'long',day:'numeric',month:'long'})=>new Date(s+'T12:00:00').toLocaleDateString('nb-NO',opt);
const short=s=>fmt(s,{day:'numeric',month:'short'});
const names={home:'Oversikt',people:'Personer',groups:'Aktiviteter',week:'Vaktplan',messages:'Meldinger',apply:'Søknader',report:'Rapporter',profile:'Min profil'};
const channels=['App','E-post','SMS','WhatsApp','Ingen'];
const paths={
 home:'M3 10 12 3 21 10V21H15V14H9V21H3Z',
 people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M16 4a3.5 3.5 0 0 1 0 7m2 4q4 1 4 6',
 groups:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
 week:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M8 3v4m8-4v4M3 10h18m-13 5h2m4 0h2',
 messages:'M3 4h18v13H9l-6 4ZM7 9h10M7 13h6',
 apply:'M6 5H4v16h16V5h-2M8 3h8v4H8zM8 13l3 3 5-5',
 report:'M4 20V11m8 9V4m8 16V8',profile:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21q0-7 8-7t8 7',
 add:'M12 5v14M5 12h14',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',close:'M6 6l12 12M18 6 6 18',
 swap:'M3 7h17l-4-4M21 17H4l4 4',ok:'m4 12 5 5L20 6',
 book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
 cup:'M3 8h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 9h2a3 3 0 0 1 0 6h-2M7 3v2m5-2v2',
 work:'M3 7h18v13H3ZM8 7V4h8v3M3 12q9 4 18 0M12 13v3',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6l3 2',
 send:'M21 3 3 10l8 3 3 8zM11 13 21 3',more:'M4 12h1m6 0h1m6 0h1',
 pin:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 menu:'M3 6h18M3 12h18M3 18h18'
};
function icon(k){return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`}
const btn=(a,label,cl='btn',title='')=>`<button type="button" class="${cl}" data-act="${a}" ${title?`aria-label="${title}" title="${title}"`:''}>${label}</button>`;
const action=(a,t,i='add')=>btn(a,icon(i)+t,'btn primary');
const tag=(t,c='')=>`<span class="tag ${c}">${t}</span>`;
const note=t=>`<p class="hint">${t}</p>`;
const empty=t=>`<div class="empty">${t}</div>`;
const mark=g=>`<span class="tile c${g.id%5}">${icon(['messages','book','book','cup','work'][g.id%5])}</span>`;
const line=(a,title,detail='',side='',pre='')=>btn(a,`${pre}<span class="grow"><b>${title}</b>${detail?`<small>${detail}</small>`:''}</span>${side}${icon('right')}`,'line');
const ava=p=>`<span class="ava c${p.id%5}">${esc(p.name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase())}</span>`;
const box=(title,body,act='')=>`<section><header><h2>${title}</h2>${act}</header>${body}</section>`;
const opts=(list,val)=>list.map(([id,t])=>`<option value="${id}" ${String(val)===String(id)?'selected':''}>${esc(t)}</option>`).join('');
const gopts=(v,all=true)=>opts([...(all?[['all','Alle aktiviteter']]:[]),...db.groups.map(g=>[g.id,g.name])],v);
const label=(t,el)=>`<label>${t}${el}</label>`;
const input=(name,value='',type='text',extra='')=>`<input name="${name}" type="${type}" value="${esc(value)}" ${extra} required>`;
const submit=t=>`<button class="btn primary" type="submit">${t}</button>`;
const form=(id,fields,t)=>`<form data-form="${id}">${fields}<div class="tools">${submit(t)}</div></form>`;
const check=(name,t,on)=>`<label class="check"><input type="checkbox" name="${name}" ${on?'checked':''}> ${t}</label>`;
function show(title,content) {
 if(modal.contains?.($('#toast')))document.body.append($('#toast'));
 modal.innerHTML=`<header><h2 id="dt">${title}</h2>${btn('close',icon('close'),'bare','Lukk')}</header><div class="inside">${content}</div>`;
 if(!modal.open) modal.showModal();
 modal.scrollTop=0;
}
function toast(t) {
 clearTimeout(timer);
 const target=modal.open?modal:document.body;
 if(target)target.append($('#toast'));
 $('#toast').textContent=t; $('#toast').className='on';
 timer=setTimeout(()=>$('#toast').className='',3500);
}
function save(t) {
 try{localStorage.setItem(KEY,JSON.stringify(db));volatile=false}catch{volatile=true}
 modal.close(); render(); if(t)toast(t);
}
const events=()=>db.events.filter(e=>admin()||group(e.g)[role].includes(me)).sort((a,b)=>(a.day+a.start).localeCompare(b.day+b.start));
const inbox=()=>db.messages.map((m,i)=>({...m,i})).reverse().filter(m=>admin()||m.targets.includes(me));
const pending=()=>db.people.filter(p=>p.pending);
const pages=()=>admin()?['home','people','groups','week','messages','apply','report']:['home','week','groups','messages','profile'];
const title=k=>k==='week'&&!admin()?'Kalender':names[k];
function render(){
 const nav=pages().map(k=>btn('nav:'+k,icon(k)+title(k)+(k==='apply'&&pending().length?tag(pending().length):''),'tab '+(k===page?'here':''))).join('');
 const user=admin()?'Gaia':esc(person(me).name);
 const who=admin()?'Administrator':volunteer()?'Frivillig':'Deltaker';
 const top=page==='home'?'Hei, '+(admin()?'Gaia':esc(first(person(me))))+'!':title(page);
 const add={home:['new','Ny'],people:['personNew','Ny person'],week:['eventNew','Ny vakt'],groups:['groupNew','Ny aktivitet'],messages:['write','Ny melding'],apply:['appNew','Prøvesøknad']}[page];
 $('#app').innerHTML=`<aside><div class="logo"><img src="/icon.svg" alt=""><div>Caritas<small>HØNEFOSS</small></div></div>
 <nav>${nav}</nav><div class="bottom">${btn('switch',`<span class="ava">${user[0]}</span><span class="grow"><b>${user}</b><small>${who}</small></span>${icon('swap')}`,'user')}</div></aside>
 <main><div class="bar">${btn('menu',icon('menu'),'mobile bare','Meny')}<span class="moblogo">Caritas Hønefoss</span><span class="demo">Demo</span><span class="demotext">${volatile?'Lagring er blokkert':'Kun testdata · lagres i denne nettleseren'}</span>${btn('switch',icon('swap')+'Bytt visning','switch')}</div>
 <div class="wrap"><div class="heading"><div><div class="over">${admin()?cap(fmt(today)):'Min Caritas · '+who}</div><h1>${top}</h1></div>${admin()&&add?action(...add):''}</div>
 ${{home:home,week:week,people:peoplePage,groups:groupsPage,messages:messagesPage,report:reports,apply:applications,profile:profile}[page]()}</div></main>`;
}
function weekStrip() {
 const begin=plus(day,-((new Date(day+'T12:00').getDay()+6)%7));
 const days=Array.from({length:7},(_,i)=>plus(begin,i));
 return `<div class="calhead">${btn('move:-7',icon('left'),'bare','Forrige uke')}<strong>${cap(fmt(day,{month:'long',year:'numeric'}))}</strong>${btn('move:7',icon('right'),'bare','Neste uke')}${btn('today','I dag','link')}</div>
 <div class="days">${days.map(d=>btn('day:'+d,`<span>${cap(fmt(d,{weekday:'short'}).slice(0,3))}</span><strong>${Number(d.slice(-2))}</strong><i class="${events().some(e=>e.day===d)?'dot':''}"></i>`,(day===d?'chosen ':'')+(d===today?'now':'date'),cap(fmt(d)))).join('')}</div>`
}
function eventRow(e,date=false) {
 const g=group(e.g),n=e.need-e.yes.length;
 const status=admin()?tag(icon('people')+e.yes.length+' / '+e.need,n?'warm':'green'):role==='p'?tag('Påmeldt','green'):e.yes.includes(me)?tag('Bekreftet','green'):e.ask.includes(me)?tag('Svar ønskes','warm'):tag(n?'Ledig':'Fullt');
 return btn('event:'+e.id,`<span class="time"><b>${date?short(e.day):e.start}</b><small>${date?e.start:e.end}</small></span>${mark(g)}<span class="grow"><b>${esc(g.name)}</b><small>${esc(g.place)}${g.p.length?' · '+g.p.length+' deltakere':''}</small></span>${status}${icon('right')}`,'line event')
}
function home() {
 if(!admin()){
   const next=events().filter(e=>e.day>=today);
   const mine=next.filter(e=>!volunteer()||e.yes.includes(me)||e.ask.includes(me));
   return `<div class="grid"><div>${box(volunteer()?'Mine vakter':'Mine kurs og aktiviteter',mine.map(e=>eventRow(e,true)).join('')||empty('Ingen avtaler fremover.'))}
   ${volunteer()?box('Ledige vakter',next.filter(e=>!e.ask.includes(me)&&canBook(db,e,me)).map(e=>eventRow(e,true)).join('')||empty('Ingen ledige vakter.')):''}</div>
   <div>${box('Siste beskjeder',messageList(3))}${groupsPage()}</div></div>`
 }
 const upcoming=events().filter(e=>e.day>=today&&e.day<plus(today,7));
 const alerts=[['open','Ubesatte vakter',upcoming.reduce((a,e)=>a+e.need-e.yes.length-e.ask.length,0),'week'],['waiting','Venter på svar',upcoming.flatMap(e=>e.ask).length,'clock'],['nav:apply','Nye søknader',pending().length,'apply']];
 const rows=events().filter(e=>e.day===day);
 const tasks=alerts.map(([a,t,n,i])=>line(a,t,'',tag(n,n?'warm':'green'),icon(i))).join('');
 return `<div class="grid"><div><section>${weekStrip()}<header><h2>${day===today?'I dag':cap(fmt(day))}</h2>${btn('eventNew',icon('add')+'Legg til','link')}</header>
 ${rows.map(e=>eventRow(e)).join('')||empty('Ingen aktiviteter denne dagen.')}</section>
 <div class="links">${btn('nav:week','Se hele vaktplanen'+icon('right'),'link')}</div></div>
 <div>${box('Til oppfølging',tasks+note('Vakter og svar de neste sju dagene.'))}${box('Siste meldinger',messageList(2),btn('write',icon('send'),'bare','Ny melding'))}</div></div>`
}
function week(){
 const start=plus(day,-((new Date(day+'T12:00').getDay()+6)%7));
 const days=Array.from({length:7},(_,i)=>plus(start,i));
 return `<section>${weekStrip()}${days.map(d=>{
 let list=events().filter(e=>e.day===d);
 return list.length||day===d?`<h3 class="strip ${d===day?'active':''}">${cap(fmt(d))}</h3>${list.map(e=>eventRow(e)).join('')||empty('Ingen aktiviteter.') }`:''}).join('')}</section>`
}
function peoplePage(){
 return `<div class="filters"><input id="find" type="search" placeholder="Søk på navn, språk eller kompetanse" aria-label="Søk etter personer" value="${esc(q)}"><select id="filter" aria-label="Velg aktivitet">${gopts(filter)}</select></div><section id="list">${personList()}</section>`
}
function personList(){
 return db.people.filter(p=>!p.pending&&(filter==='all'||[...group(filter).p,...group(filter).v].includes(p.id))&&[p.name,p.lang,p.skills].join(' ').toLowerCase().includes(q.toLowerCase())).map(p=>{
 const roles=['v','p'].map((k,i)=>db.groups.some(g=>g[k].includes(p.id))?tag(['Frivillig','Deltaker'][i],i?'':'green'):'').join('');
 return line('person:'+p.id,esc(p.name),esc(p.lang),roles,ava(p))
 }).join('')||empty('Ingen personer passer søket.')
}
function groupsPage(){
 const visible=db.groups.filter(g=>admin()||g[role].includes(me));
 return box(admin()?'Alle aktiviteter':'Mine aktiviteter',visible.map(g=>line('group:'+g.id,esc(g.name),esc(g.project),admin()?tag(g.v.length+' frivillige · '+g.p.length+' deltakere'):'',mark(g))).join('')||empty('Ingen aktiviteter ennå.'))
}
function applications(){
 return box('Nye frivilligsøknader',pending().map(p=>line('person:'+p.id,esc(p.name),esc(p.skills),tag('Ny','warm'),ava(p))).join('')||empty('Alle søknadene er behandlet.'))+note('Prøvesøknader viser hvordan svar fra SurveyMonkey kan behandles. Ingen skjemaer er koblet til.')
}
function messageList(n){
 return inbox().slice(0,n).map(m=>line('msg:'+m.i,esc(m.title),esc(m.group)+' · '+short(m.day),m.confirm?admin()?tag(m.ack.length+' / '+m.targets.length):tag(m.ack.includes(me)?'Bekreftet':'Bekreft',m.ack.includes(me)?'green':'warm'):'')).join('')||empty('Ingen meldinger ennå.')
}
function messagesPage(){return box(admin()?'Sendte demomeldinger':'Mine meldinger',messageList(Infinity))}
function reports(){
 const list=db.events.filter(e=>report==='all'||e.g===Number(report));
 const data=numbers(list);
 return `<div class="filters"><select id="report" aria-label="Aktivitet">${gopts(report)}</select></div>${box('Alle registrerte datoer',data.map((n,i)=>`<div class="line"><span class="grow">${['Aktivitetsøkter','Unike registrerte deltakere med oppmøte','Besøk inkl. drop-in','Avtalte frivilligtimer'][i]}</span><strong>${n.toLocaleString('nb-NO')}</strong></div>`).join('')+note('Timene inkluderer fremtidige bekreftede vakter. Besøk telles ved registrert oppmøte.'))}`
}
function prefs(p){
 return label('Foretrukket kanal',`<select name="channel">${opts(channels.map(c=>[c,c]),p.channel)}</select>`)+check('sms','Tillat SMS ved hastemeldinger',p.sms)
}
function profile(){
 const p=person(me);
 return box(esc(p.name),`<div class="inside">${esc(p.lang)}${form('prefs',prefs(p),'Lagre valg')}</div>`)
}
function groupView(g){
 let html=note(esc(g.project)+' · '+esc(g.place))+`<p class="copy">${esc(g.info)}</p>`;
 if(admin())html+=`<div class="tools">${action('linkG:'+g.id,'Koble til person')}${btn('write:'+g.id,'Ny melding')}${btn('eventNew:'+g.id,'Ny økt')}${btn('editG:'+g.id,'Rediger')}</div>`;
 html+='<h3>Kommende datoer</h3>'+ (events().filter(e=>e.g===g.id&&e.day>=today).map(e=>eventRow(e,true)).join('')||empty('Ingen datoer ennå.'));
 if(admin())for(let k of ['v','p']){
   html+='<h3>'+(k==='v'?'Frivillige':'Deltakere')+'</h3>'+ (g[k].map(id=>line('person:'+id,esc(person(id).name),'','',ava(person(id)))).join('')||note('Ingen tilknyttet.'))
 }
 show(esc(g.name),html)
}
function personView(p){
 let html=note([p.lang,p.channel].map(esc).join(' · '))+`<p>${esc(p.skills)}</p>`;
 if(p.pending)html+=note('Kontroller søknaden før du knytter personen til en aktivitet.')+action('linkP:'+p.id,'Godkjenn og koble til');
 else{
 html+=`<div class="tools">${action('linkP:'+p.id,'Koble til aktivitet')}${btn('editP:'+p.id,'Rediger')}</div>`;
 for(const k of ['v','p']){
   const gs=db.groups.filter(g=>g[k].includes(p.id));
   if(gs.length) html+='<h3>'+(k==='v'?'Frivillig':'Deltaker')+'</h3>'+gs.map(g=>`<div class="line">${mark(g)}<b class="grow">${esc(g.name)}</b>${btn('unlink:'+p.id+':'+g.id+':'+k,'Fjern','link')}</div>`).join('')
 }
 }
 show(esc(p.name),html)
}
function linkForm(p,g){
 const choices=db.people.filter(x=>!x.pending).map(x=>[x.id,x.name]);
 const f=(p?note(esc(p.name)):label('Person',`<select name="pid">${opts(choices)}</select>`))+
 (g?note(esc(g.name)):label('Aktivitet',`<select name="gid">${gopts(0,false)}</select>`))+
 label('Rolle',`<select name="role"><option value="v">Frivillig</option>${p?.pending?'':'<option value="p">Deltaker</option>'}</select>`);
 show('Ny tilknytning',form('link:'+(p?.id??'')+':'+(g?.id??''),f,p?.pending?'Godkjenn og legg til':'Legg til'))
}
function eventView(e){
 const g=group(e.g),n=e.need-e.yes.length;
 let html=`<h3>${cap(fmt(e.day))} · ${e.start}–${e.end}</h3>${note(esc(g.place))}${btn('group:'+g.id,'Om aktiviteten '+icon('right'),'link')}`;
 if(admin()){
   html+=`<h3>Bemanning · ${e.yes.length} av ${e.need} bekreftet</h3>`;
   for(const id of [...e.yes,...e.ask])html+=`<div class="line">${ava(person(id))}<span class="grow"><b>${esc(person(id).name)}</b><small>${e.yes.includes(id)?'Bekreftet':'Venter på svar'}</small></span>${btn('remove:'+e.id+':'+id,'Fjern','link')}</div>`;
   html+=`<div class="tools">${n? action('staff:'+e.id,'Finn frivillig'):tag('Fullt bemannet','green')}${btn('attendance:'+e.id,'Oppmøte')}${btn('write:'+g.id,'Melding til gruppen')}</div>`
 }else if(volunteer()){
   if(e.yes.includes(me))html+=`<p>Du har bekreftet denne vakten.</p>${btn('cancel:'+e.id,'Meld forfall')}`;
   else if(canBook(db,e,me))html+=`<p>${e.ask.includes(me)?'Kan du ta denne vakten?':'Denne vakten er ledig.'}</p><div class="tools">${action('book:'+e.id,'Ta vakten','ok')}${e.ask.includes(me)?btn('decline:'+e.id,'Takk nei'):''}</div>`;
   else html+=note(n?'Du har en annen vakt samtidig.':'Vakten er fylt.')
 }else html+=note('Du er påmeldt.')+`<p>${esc(g.info)}</p>`;
 show(esc(g.name),html)
}
function staff(e){
 const g=group(e.g);
 const list=g.v.filter(id=>canBook(db,e,id)&&!e.ask.includes(id));
 const room=e.need-e.yes.length-e.ask.length;
 show('Finn frivillig',note(esc(g.name)+' · '+short(e.day)+' · '+e.start+'–'+e.end)+note('Tilknyttede frivillige uten vaktkollisjon. Sjekk tilgjengelighet før du spør.')+
 (room<=0?note('Alle ledige plasser har en ubesvart forespørsel.'):list.map(id=>{const p=person(id);return `<div class="line"><span class="grow"><b>${esc(p.name)}</b><small>${esc(p.lang)} · ${esc(p.skills)}</small></span>${btn('ask:'+e.id+':'+id,'Spør','btn primary')}${btn('assign:'+e.id+':'+id,'Tildel')}</div>`}).join('')||empty('Ingen andre ledige frivillige.'))+btn('linkG:'+g.id,'Koble til ny person','link'))
}
function attendance(e){
 show('Registrer oppmøte',note(esc(group(e.g).name)+' · '+short(e.day))+form('att:'+e.id,group(e.g).p.map(id=>check('p'+id,esc(person(id).name),e.att.includes(id))).join('')+label('Antall andre besøkende (drop-in)',input('count',e.count,'number','min="0" max="9999"')),'Lagre oppmøte'))
}
function write(id='all'){
 show('Ny melding',form('write',label('Aktivitet',`<select name="gid">${gopts(id)}</select>`)+
 `<div class="pair">${label('Mottakere','<select name="role"><option value="all">Alle tilknyttede</option><option value="v">Frivillige</option><option value="p">Deltakere</option></select>')}${label('Prioritet','<select name="priority"><option>Vanlig</option><option>Viktig</option><option>Haster</option></select>')}</div>`+
 label('Emne',input('title','','text','maxlength="100"'))+label('Melding','<textarea name="body" required rows="4" maxlength="2000"></textarea>')+check('confirm','Be om bekreftelse',false)+'<div id="preview"></div>'+note('Bare simulering. Ingen e-post, SMS, WhatsApp eller push sendes ut.'),'Send i demoen'));
 preview()
}
function preview(){
 const f=new FormData(modal.querySelector('form'));
 const ps=audience(db,f.get('gid'),f.get('role'));
 const p=f.get('priority');
 const lines=channels.map(c=>{const n=ps.filter(x=>route(x,p)===c).length;return n?tag(n+' '+(c==='Ingen'?'uten kanal':c),c==='Ingen'?'warm':''):''}).join('');
 $('#preview').innerHTML=`<b>${ps.length} unike mottakere</b><div class="tools">${lines}</div>${p==='Haster'?note('SMS prioriteres der det er tillatt.'):''}${ps.some(x=>route(x,p)==='Ingen')?note('Følg opp manuelt: '+ps.filter(x=>route(x,p)==='Ingen').map(x=>esc(x.name)).join(', ')):''}`
}
function message(m,i){
 let h=note(esc(m.group)+' · '+short(m.day)+' · '+m.importance)+`<p class="copy">${esc(m.body)}</p>`;
 if(admin())h+='<h3>Mottakere</h3>'+m.targets.map(id=>`<div class="line"><span class="grow">${esc(person(id).name)}</span>${tag(m.ack.includes(id)?'Bekreftet':(m.routes?.[id]||person(id).channel),m.ack.includes(id)?'green':'')}</div>`).join('');
 else if(m.confirm)h+=m.ack.includes(me)?tag('Du har bekreftet','green'):action('ack:'+i,'Bekreft mottatt','ok');
 show(esc(m.title),h)
}
function switchView(){
 const users=k=>db.people.filter(p=>db.groups.some(g=>g[k].includes(p.id))).map(p=>btn('as:'+k+':'+p.id,ava(p)+esc(p.name),'choice '+(role===k&&me===p.id?'picked':''))).join('');
 show('Bytt visning',note('Alle roller er åpne i denne demoen. Bruk bare fiktive opplysninger.')+line('as:admin','Gaia','Administrator','','')+
 '<h3>Frivillig</h3><div class="choices">'+users('v')+'</div><h3>Deltaker</h3><div class="choices">'+users('p')+'</div><hr>'+
 (install?btn('install','Installer appen'):note('På iPhone kan du velge Del → Legg til på Hjem-skjerm i Safari.'))+btn('reset','Nullstill demo','link'))
}
function editPerson(p={},pending=false){
 show(p.name?'Rediger person':pending?'Ny prøvesøknad':'Ny person',note('Bruk oppdiktede opplysninger.')+form('person:'+(p.id??'')+':'+pending,
 label('Navn',input('name',p.name))+label('Språk',input('lang',p.lang))+label('Kompetanse og tilgjengelighet',`<input name="skills" value="${esc(p.skills)}">`)+prefs(p),'Lagre'))
}
function editGroup(g={}){
 show(g.name?'Rediger aktivitet':'Ny aktivitet',form('group:'+(g.id??''),label('Navn',input('name',g.name))+label('Prosjekt',input('project',g.project))+label('Sted',input('place',g.place))+label('Praktisk informasjon',`<textarea name="info" rows="4">${esc(g.info)}</textarea>`),'Lagre'))
}
function newEvent(id=0){
 show('Ny økt med vakter',form('event',label('Aktivitet',`<select name="gid">${gopts(id,false)}</select>`)+label('Dato',input('day',day,'date'))+'<div class="pair">'+label('Fra',input('start','12:00','time'))+label('Til',input('end','14:00','time'))+'</div>'+label('Antall frivillige',input('need',2,'number','min="1" max="99"'))+label('Gjentakelse','<select name="times"><option value="1">Kun denne datoen</option><option value="4">Ukentlig i fire uker</option><option value="8">Ukentlig i åtte uker</option></select>'),'Opprett'))
}
function go(k){
 modal.close();page=k;render();window.scrollTo(0,0)
}
function confirmAction(t,a){
 show('Bekreft',`<p>${t}</p><div class="tools">${btn('close','Avbryt')}${btn(a,'Bekreft','btn primary')}</div>`)
}
function click(a){
 const [cmd,x,y,z]=a.split(':'),id=Number(x),other=Number(y),e=eventOf(id),p=person(id),g=group(id);
 switch(cmd){
 case 'menu':show('Meny',$('nav').innerHTML);break;
 case 'switch':switchView();break;
 case 'install':install?.prompt();install=null;modal.close();break;
 case 'as':me=x==='admin'?null:other;role=x;day=today;go('home');break;
 case 'close':modal.close();break;
 case 'reset':confirmAction('Vil du slette endringene i denne nettleseren og gjenopprette eksempeldataene?','resetYes');break;
 case 'resetYes':db=seed(today);day=today;me=null;role='admin';q='';report=filter='all';page='home';save('Demoen er nullstilt');break;
 case 'nav':go(x);break;
 case 'new':show('Legg til',line('eventNew','Ny økt med vakter')+line('personNew','Ny person')+line('groupNew','Ny aktivitet')+line('write','Ny melding'));break;
 case 'today':day=today;render();break;
 case 'day':day=x;render();break;
 case 'move':day=plus(day,id);render();break;
 case 'open':case 'waiting':show(cmd==='open'?'Ubesatte vakter':'Venter på svar',events().filter(v=>v.day>=today&&v.day<plus(today,7)&&(cmd==='open'?v.yes.length+v.ask.length<v.need:v.ask.length)).map(v=>eventRow(v,true)).join('')||empty('Ingen vakter å følge opp.'));break;
 case 'person':personView(p);break;
 case 'personNew':editPerson();break;
 case 'editP':editPerson(p);break;
 case 'appNew':editPerson({},true);break;
 case 'group':groupView(g);break;
 case 'editG':editGroup(g);break;
 case 'groupNew':editGroup();break;
 case 'linkP':linkForm(p,null);break;
 case 'linkG':linkForm(null,g);break;
 case 'unlink':confirmAction('Fjerne tilknytningen og eventuelle fremtidige vakter for '+esc(p.name)+' i '+esc(group(other).name)+'?','cut:'+x+':'+y+':'+z);break;
 case 'cut':{
   const target=group(other);target[z]=target[z].filter(n=>n!==id);
   if(z==='v')for(const ev of db.events.filter(t=>t.g===other&&t.day>=today)){
     ev.yes=ev.yes.filter(n=>n!==id);ev.ask=ev.ask.filter(n=>n!==id)
   }
   save('Tilknytningen er fjernet');break
 }
 case 'event':eventView(e);break;
 case 'eventNew':newEvent(x);break;
 case 'attendance':attendance(e);break;
 case 'staff':staff(e);break;
 case 'ask':if(canBook(db,e,other)&&e.ask.length+e.yes.length<e.need&&!e.ask.includes(other)){e.ask.push(other);save('Forespørselen vises hos '+first(person(other)))}break;
 case 'book':case 'assign':if(book(db,e,cmd==='book'?me:other))save('Vakten er bekreftet');else toast('Vakten er ikke ledig');break;
 case 'cancel':case 'remove':confirmAction(cmd==='cancel'?'Melde forfall til vakten?':'Fjerne '+esc(person(other).name)+' fra denne vakten?','drop:'+id+':'+(cmd==='cancel'?me:other));break;
 case 'drop':case 'decline':{
   const who=cmd==='decline'?me:other;
   e.ask=e.ask.filter(n=>n!==who);e.yes=e.yes.filter(n=>n!==who);save('Vaktplanen er oppdatert');break
 }
 case 'write':write(x);break;
 case 'msg':message(db.messages[id],id);break;
 case 'ack':if(!db.messages[id].ack.includes(me))db.messages[id].ack.push(me);save('Mottak bekreftet');break;
 }
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)click(b.dataset.act)});
document.addEventListener('input',e=>{
 if(e.target.id==='find'){q=e.target.value;$('#list').innerHTML=personList()}
});
document.addEventListener('change',e=>{
 if(e.target.id==='filter'){filter=e.target.value;$('#list').innerHTML=personList()}
 if(e.target.id==='report'){report=e.target.value;render()}
 if(e.target.closest('[data-form="write"]'))preview()
});
document.addEventListener('submit',ev=>{
 ev.preventDefault();
 const data=new FormData(ev.target),f=Object.fromEntries(data);
 const [cmd,x,y]=ev.target.dataset.form.split(':');
 const flags={channel:f.channel,sms:!!f.sms};
 if([...ev.target.elements].some(el=>el.required&&!el.value.trim()))return toast('Fyll ut feltene først.');
 switch(cmd){
 case 'prefs':Object.assign(person(me),flags);save('Valgene er lagret');break;
 case 'person':{
   const p=x?person(x):{id:db.people.length,pending:y==='true'};
   Object.assign(p,{name:f.name.trim(),lang:f.lang.trim(),skills:f.skills,...flags});
   if(!x)db.people.push(p);
   filter='all';q='';page=p.pending?'apply':'people';save('Lagret');personView(p);break
 }
 case 'group':{
   const g=x?group(x):{id:db.groups.length,v:[],p:[]};
   Object.assign(g,f);if(!x)db.groups.push(g);save('Aktiviteten er lagret');groupView(g);break
 }
 case 'link':{
   const p=person(x||f.pid),g=group(y||f.gid);
   if(g[f.role].includes(p.id))return toast('Personen har allerede denne rollen.');
   p.pending=false;g[f.role].push(p.id);save('Tilknytningen er lagret');if(x)personView(p);else groupView(g);break
 }
 case 'event':{
   if(f.start>=f.end)return toast('Slutt må være etter start.');
   for(let i=0;i<Number(f.times);i++)db.events.push({id:db.events.length,day:plus(f.day,7*i),g:Number(f.gid),start:f.start,end:f.end,need:Number(f.need),yes:[],ask:[],att:[],count:0});
   day=f.day;page='week';save('Økten er lagt i vaktplanen');break
 }
 case 'att':{
   const e=eventOf(x);e.att=group(e.g).p.filter(id=>data.has('p'+id)).concat(e.att.filter(id=>!group(e.g).p.includes(id)));e.count=Number(f.count);save('Oppmøtet er lagret');break
 }
 case 'write':{
   const targets=audience(db,f.gid,f.role);
   if(!targets.length)return toast('Velg en gruppe med mottakere.');
   const m={title:f.title,body:f.body,group:f.gid==='all'?'Alle aktiviteter':group(f.gid).name,day:today,targets:targets.map(p=>p.id),routes:Object.fromEntries(targets.map(p=>[p.id,route(p,f.priority)])),ack:[],confirm:!!f.confirm,importance:f.priority};
   db.messages.push(m);page='messages';save('Meldingen er lagt i demoinnboksen');break
 }
 }
});
modal.addEventListener?.('close',()=>{if(modal.contains($('#toast')))document.body.append($('#toast'))});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e});
window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue){db=JSON.parse(e.newValue);role='admin';me=null;filter=report='all';go('home');toast('Demoen ble oppdatert i en annen fane')}});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>toast('Frakoblet bruk er utilgjengelig.'));
render();
