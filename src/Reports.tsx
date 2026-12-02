import {useState} from 'react'
import {AreaChart,Area,BarChart,Bar,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import {CalendarDays,Download,Printer} from 'lucide-react'
import {type Data,type Entry,addMonths,dateLabel,fmt,forecast,localDay,sum,totalsFor} from './model'
import {Card,Money,downloadCsv} from './ui'
import {saveFile} from './storage'
export const shift=(day:string,n:number)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
export const monthName=(day:string)=>new Intl.DateTimeFormat('ar-IQ',{month:'short',timeZone:'Asia/Baghdad'}).format(new Date(day))
export function Chart({data,hidden,bar=false}:{data:{label:string;value:number}[];hidden:boolean;bar?:boolean}){
  if(hidden)return <div className="chart-empty">المبالغ مخفية</div>
  const common=<><CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 5"/><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fill:'var(--muted)',fontSize:12}}/><YAxis width={58} tickFormatter={v=>v===0?'0':fmt(Math.round(v/1000))+' ألف'} axisLine={false} tickLine={false} tick={{fill:'var(--muted)',fontSize:11}}/><Tooltip contentStyle={{background:'var(--surface)',border:'1px solid var(--line)',borderRadius:12,direction:'rtl'}} formatter={(n:number)=>[fmt(n)+' د.ع','الادخار']}/></>
  return <div className="chart" dir="ltr"><ResponsiveContainer width="100%" height={235}>{bar?<BarChart data={data}>{common}<Bar dataKey="value" fill="#61cfa3" radius={[5,5,0,0]}/></BarChart>:<AreaChart data={data}><defs><linearGradient id="area" x2="0" y2="1"><stop offset="0%" stopColor="#57cea0" stopOpacity={.28}/><stop offset="100%" stopColor="#57cea0" stopOpacity={0}/></linearGradient></defs>{common}<Area type="monotone" dataKey="value" stroke="#65deac" strokeWidth={2.5} fill="url(#area)"/></AreaChart>}</ResponsiveContainer></div>
}
export function monthly(entries:Entry[],today:string,goal?:string){
  return Array.from({length:6},(_,i)=>{
    const from=addMonths(today.slice(0,7)+'-01',i-5)
    return {label:monthName(from),value:totalsFor(entries,from,shift(addMonths(from,1),-1),goal),from}
  })
}
type Ledger=ReturnType<typeof import('./model').replay>['rows']
export function History({rows,data,edit,remove}:{rows:Ledger;data:Data;edit:(e:Entry)=>void;remove:(e:Entry)=>void}){
  const names={deposit:'إيداع',withdraw:'سحب',transfer:'تحويل'}
  return rows.length?<div className="table-wrap"><table><thead><tr>{['التاريخ والوقت','العملية','المبلغ','الهدف والظرف','ملاحظة','قبل العملية','بعد العملية','الإجراءات'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.slice().reverse().map(({entry:e,before,after,allocations})=><tr key={e.id}><td>{new Intl.DateTimeFormat('ar-IQ',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Baghdad'}).format(new Date(e.at))}</td><td>{names[e.kind]}</td><td><Money n={e.value} hide={data.hidden}/></td><td>{data.goals.find(g=>g.id===e.goal)?.name} · {allocations.filter(a=>a.goal===e.goal).map(a=>fmt(a.box+1)).join('، ')}{e.kind==='transfer'&&<> ← {data.goals.find(g=>g.id===e.toGoal)?.name} · {fmt(e.toBox+1)}</>}</td><td>{e.note||'—'}</td><td><Money n={before} hide={data.hidden}/></td><td><Money n={after} hide={data.hidden}/></td><td><button onClick={()=>edit(e)}>تعديل</button> <button onClick={()=>remove(e)}>حذف</button></td></tr>)}</tbody></table></div>:<div className="empty">لا توجد معاملات في هذه الفترة.</div>
}
export function Reports({data,rows,edit,remove,estimate}:{data:Data;rows:Ledger;edit:(e:Entry)=>void;remove:(e:Entry)=>void;estimate:number}){
  const today=localDay()
  const [period,setPeriod]=useState('month'),[start,setStart]=useState(today.slice(0,7)+'-01'),[end,setEnd]=useState(today),[calendar,setCalendar]=useState(today.slice(0,7))
  const from=period==='custom'?start:period==='day'?today:period==='week'?shift(today,-(new Date(today).getUTCDay()+1)%7):period==='year'?today.slice(0,4)+'-01-01':today.slice(0,7)+'-01'
  const to=period==='custom'?end:today
  const filtered=rows.filter(r=>{const day=localDay(new Date(r.entry.at));return day>=from&&day<=to})
  const deposits=filtered.filter(r=>r.entry.kind==='deposit').map(r=>r.entry)
  const days=new Set(deposits.map(e=>localDay(new Date(e.at))))
  const total=sum(deposits.map(e=>e.value))
  const periodNet=totalsFor(data.entries,from,to)
  const allDeposits=data.entries.filter(e=>e.kind==='deposit')
  const months=[...new Set(allDeposits.map(e=>localDay(new Date(e.at)).slice(0,7)))].map(m=>({month:m,total:sum(allDeposits.filter(e=>localDay(new Date(e.at)).startsWith(m)).map(e=>e.value))}))
  const best=months.sort((a,b)=>b.total-a.total)[0]
  const daysOfMonth=Number(shift(addMonths(calendar+'-01',1),-1).slice(-2))
  const dateKeys=new Set(allDeposits.map(e=>localDay(new Date(e.at))))
  const exportCsv=()=>{
    if(!window.confirm('تصدير المبالغ المالية إلى ملف CSV؟'))return
    saveFile(downloadCsv([['التاريخ','العملية','المبلغ','الهدف','الأظرف','الهدف المستلم','الظرف المستلم','الملاحظة','قبل','بعد'],...filtered.map(({entry:e,before,after,allocations})=>[e.at,{deposit:'إيداع',withdraw:'سحب',transfer:'تحويل'}[e.kind],e.value,data.goals.find(g=>g.id===e.goal)?.name??'',allocations.filter(a=>a.goal===e.goal).map(a=>a.box+1).join('، '),e.kind==='transfer'?data.goals.find(g=>g.id===e.toGoal)?.name??'':'',e.kind==='transfer'?e.toBox+1:'',e.note,before,after])]),'azrofi-report.csv','text/csv;charset=utf-8')
  }
  const active=data.goals.find(g=>g.id===data.active)!
  const remaining=sum(active.targets)-totalsFor(data.entries,'0000-01-01',today,active.id)
  return <><div className="page-heading"><div><p className="kicker">نظرة زمنية</p><h1>التقارير</h1></div><div className="actions"><button onClick={exportCsv}><Download size={17}/> CSV</button><button onClick={()=>window.print()}><Printer size={17}/> حفظ PDF</button></div></div>
  <Card><div className="actions filters">{[['day','اليوم'],['week','الأسبوع'],['month','الشهر'],['year','السنة'],['custom','فترة مخصصة']].map(([id,label])=><button key={id} className={period===id?'selected':''} onClick={()=>setPeriod(id)}>{label}</button>)}</div>{period==='custom'&&<div className="fields"><label>من<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label>إلى<input type="date" min={start} value={end} onChange={e=>setEnd(e.target.value)}/></label></div>}</Card>
  <div className="stats report-stats">{[['صافي الادخار',periodNet],['متوسط الإيداع',deposits.length?Math.round(total/deposits.length):0],['أفضل شهر'+(best?' · '+dateLabel(best.month+'-01'):''),best?.total??0]].map(([label,value])=><Card key={label}><p>{label}</p><Money n={Number(value)} hide={data.hidden}/></Card>)}<Card><p>أيام الادخار</p><strong>{fmt(days.size)}</strong></Card></div>
  <div className="two-col"><Card><h2>مقارنة الأشهر</h2><Chart data={monthly(data.entries,today)} hidden={data.hidden} bar/></Card><Card><div className="section-header"><h2><CalendarDays size={19}/> تقويم الادخار</h2><input aria-label="شهر التقويم" type="month" value={calendar} onChange={e=>{if(e.target.value)setCalendar(e.target.value)}}/></div><div className="calendar">{['س','ح','ن','ث','ر','خ','ج'].map(x=><span key={x}>{x}</span>)}{Array.from({length:(new Date(calendar+'-01').getUTCDay()+1)%7},(_,i)=><span key={'blank'+i}/>)}{Array.from({length:daysOfMonth},(_,i)=>{const key=calendar+'-'+String(i+1).padStart(2,'0');return <span key={key} title={dateKeys.has(key)?'يوجد إيداع':'لا يوجد إيداع'} className={dateKeys.has(key)?'marked':''}>{fmt(i+1)}</span>})}</div></Card></div>
  <Card><h2>توقع إكمال {active.name}</h2><p>{forecast(remaining,estimate)?dateLabel(forecast(remaining,estimate)):'يظهر التوقع عند توفر معدل ادخار فعلي.'}</p></Card>
  <Card><h2>سجل المعاملات</h2><History rows={filtered} data={data} edit={edit} remove={remove}/></Card></>
}
