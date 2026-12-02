import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initial,replay,sum,defaultTargets,parseBackup,makeTargets,debtInfo,forecast,addMonths,type Entry} from '../src/model.ts'
const d=initial(), goal=d.active
const entry=(value:number,box=-1,extra:Partial<Entry>={}):Entry=>({id:crypto.randomUUID(),at:new Date().toISOString(),kind:'deposit',value,goal,box,toGoal:goal,toBox:0,note:'',...extra})
test('100 envelopes and exact total',()=>{
  assert.equal(defaultTargets.length,100)
  assert.deepEqual(defaultTargets.slice(0,5),[250,500,1000,1500,2000])
  assert.equal(defaultTargets.at(-1),49500)
  assert.equal(sum(defaultTargets),2475250)
})
test('5000 IQD fills four envelopes and partially fills the fifth',()=>{
  const result=replay(d.goals,[entry(5000)])
  assert.deepEqual(result.balances.get(goal)?.slice(0,6),[250,500,1000,1500,1750,0])
  assert.equal(result.rows[0].after,5000)
})
test('partial deposit, complete, transfer and withdrawal conserve balances',()=>{
  const e=[entry(250,1),entry(250,1),entry(250,1,{kind:'transfer',toBox:2}),entry(250,2,{kind:'withdraw'})]
  assert.deepEqual(replay(d.goals,e).balances.get(goal)?.slice(0,3),[0,250,0])
})
test('duplicates, malformed values, overflow and overdrafts are rejected',()=>{
  const a=entry(250)
  assert.throws(()=>replay(d.goals,[a,a]))
  for(const amount of [NaN,Infinity,0,-1,1.5,249,2475251])assert.throws(()=>replay(d.goals,[entry(amount)]))
  assert.throws(()=>replay(d.goals,[entry(251,0)]))
  assert.throws(()=>replay(d.goals,[entry(250,0,{kind:'withdraw'})]))
})
test('editing and deleting replay the complete ledger',()=>{
  const a=entry(250),b=entry(750)
  assert.equal(replay(d.goals,[a,b]).rows[1].before,250)
  assert.equal(replay(d.goals,[{...a,value:500},b]).rows[1].after,1250)
  assert.equal(replay(d.goals,[b]).rows[0].after,750)
  assert.throws(()=>replay(d.goals,[entry(250,0,{kind:'withdraw'})]))
})
test('backup validates schema and balances',()=>{
  const next={...d,entries:[entry(5000)]}
  assert.deepEqual(parseBackup(JSON.parse(JSON.stringify(next))),next)
  assert.throws(()=>parseBackup({...d,entries:[entry(-1)]}))
  assert.throws(()=>parseBackup({...d,active:'missing'}))
})
test('custom target, dates and forecast',()=>{
  assert.deepEqual(makeTargets(3,250,500,2500),[250,750,1500])
  assert.throws(()=>makeTargets(0,250,500,1))
  assert.equal(addMonths('2027-01-31',1),'2027-02-28')
  assert.equal(forecast(3800,100,200,'2027-01','2027-01-01'),'2027-02-05')
})
test('early debt payment and partial final amount',()=>{
  const debt={id:'x',name:'x',total:180,payment:70,next:'2099-01-31',paid:[]}
  assert.equal(debtInfo(debt).end,'2099-03-31')
  const paid={...debt,paid:[{at:new Date().toISOString(),count:2,value:140}]}
  assert.equal(debtInfo(paid).remaining,40)
  assert.equal(debtInfo(paid).end,'2099-01-31')
  assert.equal(debtInfo({...paid,paid:[...paid.paid,{at:new Date().toISOString(),count:1,value:40}]}).progress,100)
})
