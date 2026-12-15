// Pure calculations shared by the browser and node:test.
function iso(d) {
  return [d.getFullYear(), d.getMonth()+1, d.getDate()].map(n => String(n).padStart(2,'0')).join('-');
}
function plus(day,n) {
  const d = new Date(day+'T12:00:00');
  d.setDate(d.getDate()+n);
  return iso(d);
}
function seed(day) {
  const people = [
    ['Nora Berg','Norsk, engelsk','App','Undervisning · tirsdag og torsdag'],
    ['Adam Nowak','Polsk, norsk','WhatsApp','Veiledning · ettermiddag'],
    ['Ingrid Dahl','Norsk, engelsk','E-post','Undervisning · dagtid'],
    ['Selma Lie','Norsk, arabisk','SMS','Språktrening · fleksibel'],
    ['Mikael Mo','Norsk, fransk','App','Praktisk hjelp · kveld'],
    ['Lina Petrova','Ukrainsk','WhatsApp',''],
    ['Peter Lima','Portugisisk','SMS',''],
    ['Zofia Lis','Polsk','E-post',''],
    ['Mina Ali','Arabisk','App',''],
    ['Luis Costa','Spansk','Ingen',''],
    ['Anne Strand','Norsk, polsk','E-post','Veiledning · formiddag'],
    ['David Holm','Norsk, engelsk','SMS','Jobbsøking · tirsdag'],
    ['Lea Vik','Norsk, spansk','E-post','Norskundervisning · tirsdag'],
    ['Emil Lund','Norsk, engelsk','App','Kafé og servering · fleksibel']
  ].map(([name,lang,channel,skills],id)=>({id,name,lang,channel,skills,sms:[0,2,4,6,11].includes(id),pending:id>=12}));
  const groups = [
    ['Veiledning','Ressurssenteret','Veiledningsrommet','Ta imot besøkende ved skranken. Avklar behov for tolk med koordinator. Unngå å notere personlige forhold i appen.',[1,3,10,11],[]],
    ['Norskkurs A1','Norskopplæring','Kursrom 1','Vi øver på hverdagsnorsk. Ta med skrivebok og blyant. Denne uken handler det om å handle i butikken.',[0,2,3],[5,6,7,8]],
    ['Norskkurs A2','Norskopplæring','Kursrom 2','Muntlig trening i små grupper. Tema denne uken er arbeid og fritid.',[0,2,4],[1,9]],
    ['Språkkafé','Møteplasser','Salen','Vi setter frem kaffe og deler oss i samtalegrupper. Frivillige møter et kvarter før start.',[0,1,3,4],[5,7,8,9]],
    ['Ung Jobbfokus','Arbeid og inkludering','Kursrom 1','Verksted for CV og jobbsøknad. Ta gjerne med egen PC.',[4,10,11],[6,8]]
  ].map(([name,project,place,info,v,p],id)=>({id,name,project,place,info,v,p}));
  const events=[];
  function add(offset,g,start,end,need,yes,ask=[]) {
    events.push({id:events.length,day:plus(day,offset),g,start,end,need,yes,ask,att:[],count:0});
  }
  for (let w of [0,7,14]) {
    add(w,0,'12:00','16:00',3,[1,10]);
    add(w,1,'13:00','15:00',2,[2],w===0?[0]:[]);
    add(w,2,'17:00','19:00',2,[0,4]);
    add(w+1,3,'11:00','13:00',3,[3,4]);
    add(w+2,4,'14:00','16:00',2,[11,10]);
    add(w+2,0,'10:00','13:00',2,[3,1]);
  }
  add(-2,3,'11:00','13:00',2,[0,4]);
  events.at(-1).att=[5,8,9];
  const messages=[{title:'Nytt kursrom denne uken',body:'Vi møtes i kursrom 1. Ta gjerne med skrivebok. Vi sees!',group:'Norskkurs A1',day:plus(day,-1),targets:[0,2,3,5,6,7,8],ack:[2,3],confirm:true,importance:'Viktig'}];
  return {people,groups,events,messages};
}
function audience(db,group,role) {
  const groups=db.groups.filter(g=>group==='all'||g.id===Number(group));
  const ids=new Set(groups.flatMap(g=>role==='all'?[...g.v,...g.p]:g[role]));
  return db.people.filter(p=>ids.has(p.id)&&!p.pending);
}
function canBook(db,event,id) {
  return db.groups[event.g].v.includes(id) && !event.yes.includes(id) &&
    event.yes.length < event.need && !db.events.some(e=>e.day===event.day &&
    e.start<event.end && event.start<e.end && e.yes.includes(id));
}
function book(db,e,id) {
  if(!canBook(db,e,id)) return false;
  e.yes.push(id);
  for(const x of db.events) {
    if(x.day===e.day && x.start<e.end && e.start<x.end) x.ask=x.ask.filter(n=>n!==id);
  }
  if(e.yes.length===e.need) e.ask=[];
  return true;
}
function route(person,priority) {
  if(priority==='Haster' && person.sms) return 'SMS';
  return person.channel;
}
function numbers(events) {
  let hours=0, visits=0;
  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
  for(const e of events) {
    hours+=(minutes(e.end)-minutes(e.start))*e.yes.length/60;
    visits+=e.att.length+e.count;
  }
  return [events.length, new Set(events.flatMap(e=>e.att)).size,visits,Math.round(hours*10)/10];
}
if(typeof module!=='undefined') module.exports={seed,plus,audience,canBook,book,numbers};
