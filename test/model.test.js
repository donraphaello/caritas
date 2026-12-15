const {test}=require('node:test');
const assert=require('node:assert/strict');
const {seed,plus,audience,canBook,book,numbers}=require('../public/model.js');
const day='2026-12-15';
test('A role overlap yields one recipient. Applicants are excluded.',()=>{
 const db=seed(day);
 assert.equal(audience(db,'all','all').length,12);
 assert.equal(audience(db,'all','all').filter(p=>p.id===1).length,1);
 assert.equal(audience(db,1,'p').length,4);
});
test('Confirm an invitation and close the full shift',()=>{
 const db=seed(day),e=db.events[1];
 assert.equal(book(db,e,0),true);
 assert.equal(book(db,e,0),false);
 assert.equal(e.ask.length,0);
 assert.equal(book(db,e,3),false);
});
test('An overlap is blocked, a later shift is possible',()=>{
 const db=seed(day);
 assert.equal(book(db,db.events[0],3),true);
 assert.equal(canBook(db,db.events[1],3),false);
 assert.equal(canBook(db,db.events[7],3),true);
 assert.equal(canBook(db,db.events[3],5),false);
});
test('Count visits separately from unique people',()=>{
 const db=seed(day);
 db.events[1].att=[5,6];db.events[1].count=2;
 assert.deepEqual(numbers(db.events).slice(1,3),[4,7]);
 assert.equal(plus('2026-12-31',1),'2027-01-01');
});