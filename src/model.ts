export type Goal = { id:string; name:string; icon:string; color:string; due:string; targets:number[] }
export type Entry = { id:string; at:string; kind:'deposit'|'withdraw'|'transfer'; value:number; goal:string; box:number; toGoal:string; toBox:number; note:string }
export type Plan = { low:number; high:number; expenses:number; monthly:number; after:number; end:string; payment:number; daily:number }
export type Debt = { id:string; name:string; total:number; payment:number; next:string; paid:{at:string; value:number; count:number}[] }
export type Reminders = { time:string; daily:boolean; debts:boolean; weekly:boolean; monthly:boolean; box:boolean; award:boolean }
export type Data = { version:1; goals:Goal[]; entries:Entry[]; active:string; plan:Plan; debts:Debt[]; reminders:Reminders; theme:'dark'|'light'; hidden:boolean; pin:string; credential:string }
export const uid = () => crypto.randomUUID()
export const fmt = (n:number) => new Intl.NumberFormat('ar-IQ',{maximumFractionDigits:0}).format(n)
export const localDay = (date=new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Baghdad'}).formatToParts(date)
  return ['year','month','day'].map(type=>parts.find(p=>p.type===type)?.value).join('-')
}
export const dateLabel = (value:string|Date) => new Intl.DateTimeFormat('ar-IQ',{dateStyle:'medium',timeZone:'Asia/Baghdad'}).format(new Date(value))
export const addMonths = (day:string,n:number) => {
  const [y,m,d]=day.split('-').map(Number)
  return new Date(Date.UTC(y,m-1+n,Math.min(d,new Date(Date.UTC(y,m+n,0)).getUTCDate()))).toISOString().slice(0,10)
}
export const sum = (values:number[])=>values.reduce((a,b)=>a+b,0)
export const percent = (a:number,b:number)=>b>0?Math.min(100,Math.round(a/b*100)):0
export const whole = (value:unknown,min=0):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=1_000_000_000
export const defaultTargets = Array.from({length:100},(_,i)=>i===0?250:i*500)
export const initial = ():Data => ({
  version:1, goals:[{id:'main',name:'تحدي الـ100 ظرف',icon:'mail',color:'#62dfa9',due:'',targets:defaultTargets}],
  entries:[],active:'main',plan:{low:8000,high:10000,expenses:0,monthly:100000,after:170000,end:'2027-05',payment:70000,daily:1000},debts:[],
  reminders:{time:'19:00',daily:false,debts:false,weekly:false,monthly:true,box:true,award:true},theme:'dark',hidden:false,pin:'',credential:''
})
export function makeTargets(count:number,start:number,step:number,goal:number) {
  if (!whole(count,1)||count>500||!whole(start,250)||!whole(step)||!whole(goal)) throw Error('أدخل عدد أظرف من 1 إلى 500 وقيمة ابتدائية لا تقل عن 250.')
  const targets=Array.from({length:count},(_,i)=>start+i*step)
  if(goal && goal<sum(targets)) throw Error('الهدف المالي أقل من مجموع الأظرف. خفّض القيمة الابتدائية أو مقدار الزيادة.')
  if(goal) targets[count-1]+=goal-sum(targets)
  if(!whole(sum(targets),250)) throw Error('إجمالي الأظرف خارج النطاق المدعوم.')
  return targets
}
export function replay(goals:Goal[],entries:Entry[]) {
  const balances=new Map(goals.map(g=>[g.id,g.targets.map(()=>0)]))
  const rows:{entry:Entry; before:number; after:number; allocations:{goal:string;box:number;delta:number}[]}[]=[]
  const seen=new Set<string>()
  for (const entry of entries) {
    const {goal,kind,box,value,toGoal,toBox}=entry
    const g=goals.find(x=>x.id===goal)
    if (!g || !entry.id || seen.has(entry.id) || !whole(value,1) || !Number.isFinite(Date.parse(entry.at)) || !['deposit','withdraw','transfer'].includes(kind)) throw Error('توجد عملية غير صالحة أو مكررة.')
    seen.add(entry.id)
    const source=balances.get(goal)!
    const before=sum(source)
    const allocations:{goal:string;box:number;delta:number}[]=[]
    const apply=(id:string,index:number,delta:number)=>{
      const target=goals.find(x=>x.id===id)
      const ledger=balances.get(id)
      if(!target||!ledger||!Number.isInteger(index)||index<0||index>=ledger.length||ledger[index]+delta<0||ledger[index]+delta>target.targets[index]) throw Error('المبلغ يتجاوز رصيد الظرف أو سعته. راجع العمليات المرتبطة.')
      ledger[index]+=delta
      allocations.push({goal:id,box:index,delta})
    }
    if(kind==='deposit'&&box===-1){
      let left=value
      for(let i=0;i<source.length&&left;i++){
        const amount=Math.min(left,g.targets[i]-source[i])
        if(amount){apply(goal,i,amount);left-=amount}
      }
      if(left) throw Error('المبلغ يتجاوز المساحة المتبقية في الهدف.')
    }else if(kind==='deposit'){
      if(value<250&&value!==g.targets[box]-source[box]) throw Error('الحد الأدنى للإيداع 250 د.ع، ويُقبل المبلغ المتبقي لإغلاق الظرف.')
      apply(goal,box,value)
    }else{
      if(kind==='transfer'&&goal===toGoal&&box===toBox) throw Error('اختر ظرفًا مختلفًا للتحويل.')
      apply(goal,box,-value)
      if(kind==='transfer') apply(toGoal,toBox,value)
    }
    if(kind==='deposit'&&box===-1&&value<250&&sum(g.targets)-before!==value) throw Error('الحد الأدنى للإيداع 250 د.ع.')
    rows.push({entry,before,after:sum(source),allocations})
  }
  return {balances,rows}
}
export function debtInfo(d:Debt){
  const remaining=d.total-sum(d.paid.map(p=>p.value))
  const count=Math.ceil(remaining/d.payment)
  const prepaid=sum(d.paid.map(p=>p.count))
  const elapsed=Math.max(0,Math.round((Date.parse(localDay())-Date.parse(d.next))/86400000/30))
  const index=Math.min(prepaid,Math.max(elapsed,0))
  return {remaining,count,next:count?addMonths(d.next,index):'',end:count?addMonths(d.next,index+count-1):'',progress:percent(d.total-remaining,d.total)}
}
export function parseBackup(input:unknown):Data {
  const assert=(condition:unknown)=>{if(!condition)throw Error('ملف النسخة الاحتياطية غير صالح أو غير مدعوم.')}
  const d=input as Data
  const date=(s:unknown)=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
  assert(d&&d.version===1&&Array.isArray(d.goals)&&d.goals.length&&d.goals.length<=100&&Array.isArray(d.entries)&&Array.isArray(d.debts))
  for(const g of d.goals) assert(g&&typeof g.id==='string'&&g.id&&typeof g.name==='string'&&g.name.trim()&&typeof g.icon==='string'&&/^#[0-9a-f]{6}$/i.test(g.color)&&(g.due===''||date(g.due))&&Array.isArray(g.targets)&&g.targets.length>0&&g.targets.length<=500&&g.targets.every(t=>whole(t,250))&&whole(sum(g.targets),250))
  assert(new Set(d.goals.map(g=>g.id)).size===d.goals.length&&d.goals.some(g=>g.id===d.active))
  for(const e of d.entries) assert(e&&typeof e.id==='string'&&typeof e.at==='string'&&typeof e.note==='string'&&typeof e.toGoal==='string'&&Number.isInteger(e.box)&&Number.isInteger(e.toBox))
  for(const debt of d.debts){
    assert(debt&&typeof debt.id==='string'&&debt.id&&typeof debt.name==='string'&&debt.name.trim()&&whole(debt.total,1)&&whole(debt.payment,1)&&date(debt.next)&&Array.isArray(debt.paid))
    for (const p of debt.paid) assert(p&&typeof p.at==='string'&&Number.isFinite(Date.parse(p.at))&&whole(p.value,1)&&whole(p.count,1)&&p.value<=p.count*debt.payment&&p.value>(p.count-1)*debt.payment)
    assert(sum(debt.paid.map(p=>p.value))<=debt.total)
  }
  assert(new Set(d.debts.map(x=>x.id)).size===d.debts.length)
  assert(d.plan&&['low','high','expenses','monthly','after','payment','daily'].every(k=>whole(d.plan[k as keyof Plan]))&&d.plan.low<=d.plan.high&&/^\d{4}-(0[1-9]|1[0-2])$/.test(d.plan.end))
  assert(d.reminders&&/^([01]\d|2[0-3]):[0-5]\d$/.test(d.reminders.time)&&['daily','debts','weekly','monthly','box','award'].every(k=>typeof d.reminders[k as keyof Reminders]==='boolean'))
  replay(d.goals,d.entries)
  return {...d,theme:d.theme==='light'?'light':'dark',hidden:d.hidden===true,pin:'',credential:''}
}
export const totalsFor = (entries:Entry[],from:string,to:string,goal?:string) => sum(entries.filter(e=>{
  const day=localDay(new Date(e.at))
  return day>=from&&day<=to&&(!goal||e.goal===goal||e.kind==='transfer'&&e.toGoal===goal)
}).map(e=>e.kind==='deposit'?e.value:e.kind==='withdraw'?-e.value:goal?(e.toGoal===goal?e.value:0)-(e.goal===goal?e.value:0):0))
export function forecast(remaining:number,rate:number,afterRate=rate,end='',today=localDay()){
  if(remaining<=0)return today
  const start=Date.parse(today)
  const afterStart=end?Date.parse(addMonths(end+'-01',1)):start
  const phase=Math.max(0,Math.round((afterStart-start)/86400000))
  const days=phase&&rate>0&&remaining<=phase*rate?Math.ceil(remaining/rate):afterRate>0?phase+Math.ceil((remaining-phase*rate)/afterRate):Infinity
  return days<=365000?new Date(start+days*86400000).toISOString().slice(0,10):''
}
