import {useEffect,useRef,useState} from 'react'
import type {FormEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {Activity, BarChart3, ChartNoAxesColumnIncreasing, ChevronLeft, CirclePlus, Coins, Eye, EyeOff, House, LockKeyhole, Mail, MailCheck, Moon, MoreHorizontal, Plus, Shuffle, Sparkles, Sun, Target, Wallet, X} from 'lucide-react'
import '@fontsource-variable/cairo'
import './style.css'
import {type Data,type Entry,type Goal,addMonths,dateLabel,fmt,forecast,localDay,percent,replay,sum,totalsFor,uid} from './model'
import {hashPin,read,update,verify} from './storage'
import {Card,GoalIcon,Modal,Money,NumberField,Progress,fieldNumber,fieldText} from './ui'
import {Chart,Reports,monthly,shift} from './Reports'
import {Settings,awards,planMetrics} from './Settings'

const pages=[['home','الرئيسية',House],['boxes','الأظرف',Mail],['add','الإيداع',CirclePlus],['reports','التقارير',BarChart3],['more','المزيد',MoreHorizontal]] as const
type Page=typeof pages[number][0]
const states={idle:'لم يبدأ',partial:'جزئي',done:'مكتمل',gold:'إنجاز خاص'}
const digits=(s:string)=>s.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=1776?1776:1632))).replace(/[٬,]/g,'')
const blank=(goal:string,box=-1):Entry=>({id:uid(),at:new Date().toISOString(),kind:'deposit',value:0,goal,box,toGoal:goal,toBox:0,note:''})

function Transaction({data,ledger,entry,editing,close,save}:{data:Data;ledger:ReturnType<typeof replay>;entry:Entry;editing:boolean;close:()=>void;save:(entry:Entry)=>Promise<boolean>}){
  const [draft,setDraft]=useState(entry),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const running=useRef(false)
  const goal=data.goals.find(g=>g.id===draft.goal)!
  const target=data.goals.find(g=>g.id===draft.toGoal)!
  const balances=ledger.balances.get(goal.id)!
  const left=draft.box<0?sum(goal.targets)-sum(balances):goal.targets[draft.box]-balances[draft.box]
  const patch=(v:Partial<Entry>)=>{setError('');setDraft(d=>({...d,...v}))}
  const submit=async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault()
    if(running.current)return
    running.current=true;setBusy(true)
    try{if(await save(draft))close();else setError('لم تُحفظ العملية. راجع تفاصيل التنبيه.')}
    finally{running.current=false;setBusy(false)}
  }
  const boxOptions=(g:Goal)=>g.targets.map((_,i)=><option key={i} value={i}>الظرف {fmt(i+1)}</option>)
  return <Modal title={editing?'تعديل المعاملة':draft.kind==='deposit'?'إيداع جديد':'معاملة جديدة'} close={()=>{if(!busy)close()}}>
  <form onSubmit={submit}>
    <div className="fields"><label>نوع المعاملة<select value={draft.kind} onChange={e=>{const kind=e.target.value as Entry['kind'];patch({kind,box:kind==='deposit'?-1:0})}}><option value="deposit">إيداع</option><option value="withdraw">سحب</option><option value="transfer">تحويل</option></select></label>
    <label>الهدف<select value={draft.goal} onChange={e=>patch({goal:e.target.value,box:draft.kind==='deposit'?-1:0})}>{data.goals.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label></div>
    <label>طريقة التوزيع أو الظرف<select value={draft.box} onChange={e=>patch({box:Number(e.target.value)})}>{draft.kind==='deposit'&&<option value={-1}>توزيع تلقائي بالترتيب</option>}{boxOptions(goal)}</select></label>
    {draft.kind==='transfer'&&<div className="fields"><label>الهدف المستلم<select value={draft.toGoal} onChange={e=>patch({toGoal:e.target.value,toBox:0})}>{data.goals.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><label>الظرف المستلم<select value={draft.toBox} onChange={e=>patch({toBox:Number(e.target.value)})}>{boxOptions(target)}</select></label></div>}
    {!editing&&draft.kind==='deposit'&&<div className="actions"><button type="button" disabled={left===0} onClick={()=>patch({value:Math.min(left,data.plan.daily)})}>الإيداع اليومي</button>{draft.box>=0&&<button type="button" disabled={left===0} onClick={()=>patch({value:left})}>إكمال الظرف</button>}<span className="muted">المتبقي <Money n={left} hide={data.hidden}/></span></div>}
    <label>المبلغ بالدينار العراقي<input type="number" min="1" max="1000000000" step="1" inputMode="numeric" value={draft.value||''} onChange={e=>patch({value:Number(e.target.value)})} required/></label>
    <label>ملاحظة اختيارية<textarea value={draft.note} onChange={e=>patch({note:e.target.value})} maxLength={300}/></label>
    {error&&<p role="alert" className="error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?'جارٍ الحفظ…':editing?'حفظ التعديل':'تأكيد المعاملة'}</button>
  </form></Modal>
}

function App(){
  const [data,setData]=useState<Data|null>(null),[loadError,setLoadError]=useState(''),[page,setPage]=useState<Page>('home'),[locked,setLocked]=useState(false),[notice,setNotice]=useState<{text:string;celebrate?:boolean;error?:boolean}|null>(null)
  const [transaction,setTransaction]=useState<{entry:Entry;editing:boolean}|null>(null),[search,setSearch]=useState(''),[filter,setFilter]=useState('all'),[sort,setSort]=useState('asc'),[flash,setFlash]=useState(-1)
  const channel=useRef<BroadcastChannel|null>(null)
  useEffect(()=>{
    read().then(d=>{setData(d);setLocked(!!d.pin)}).catch(()=>setLoadError('تعذر فتح التخزين المحلي. تحقّق من السماح بالتخزين للمتصفح.'))
    if(!('BroadcastChannel'in window))return
    const bc=new BroadcastChannel('azrofi');channel.current=bc
    bc.onmessage=()=>{void read().then(d=>{setData(previous=>{if(previous?.pin!==d.pin&&d.pin)setLocked(true);return d})})}
    return ()=>{bc.close();channel.current=null}
  },[])
  useEffect(()=>{document.documentElement.dataset.theme=data?.theme??'dark'},[data?.theme])
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(null),7500);return ()=>clearTimeout(timer)},[notice])
  useEffect(()=>{
    if(!data||locked)return
    const tick=()=>{
      const today=localDay(),time=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Baghdad'}).format(new Date())
      if(time<data.reminders.time)return
      const reminders:string[]=[]
      if(data.reminders.daily&&!data.entries.some(e=>e.kind==='deposit'&&localDay(new Date(e.at))===today))reminders.push('حان وقت مراجعة ادخار اليوم.')
      if(data.reminders.debts&&data.debts.some(d=>{const months=d.paid.reduce((a,p)=>a+p.count,0);return d.paid.reduce((a,p)=>a+p.value,0)<d.total&&new Date(d.next).getTime()<=Date.parse(today)&&Math.floor((Date.parse(today)-Date.parse(d.next))/2629800000)>=months}))reminders.push('لديك دفعة قسط مستحقة.')
      if(data.reminders.weekly&&new Date(today).getUTCDay()===5)reminders.push(data.hidden?'ملخص الادخار الأسبوعي متاح.':'صافي ادخار الأسبوع '+fmt(totalsFor(data.entries,shift(today,-6),today))+' د.ع')
      if(!reminders.length||localStorage.getItem('azrofi-reminder')===today)return
      localStorage.setItem('azrofi-reminder',today)
      setNotice({text:reminders.join(' ')})
      if('Notification'in window&&Notification.permission==='granted')void navigator.serviceWorker?.getRegistration().then(r=>r?.showNotification('أظرفي',{body:reminders.join(' '),icon:import.meta.env.BASE_URL+'icon-192.png'})).catch(()=>{})
    }
    tick();const interval=setInterval(tick,30000);return ()=>clearInterval(interval)
  },[data,locked])
  const commit=async(change:(d:Data)=>Data,message?:string)=>{
    try{
      const next=await update(change)
      setData(next)
      channel.current?.postMessage('updated')
      if(message)setNotice({text:message})
      return true
    }catch(e){setNotice({text:(e as Error)?.message||'تعذر حفظ البيانات على الجهاز.',error:true});return false}
  }
  if(!data)return <div className="splash"><img src={import.meta.env.BASE_URL+'icon.svg'} alt=""/><h1>أظرفي</h1><p>{loadError||'جارٍ فتح بياناتك…'}</p>{loadError&&<button onClick={()=>location.reload()}>إعادة المحاولة</button>}</div>
  if(locked)return <Lock data={data} unlock={()=>setLocked(false)}/>
  const goal=data.goals.find(g=>g.id===data.active)!,ledger=replay(data.goals,data.entries),balances=ledger.balances.get(goal.id)!
  const total=sum(goal.targets),saved=sum(balances),remaining=total-saved,allSaved=sum([...ledger.balances.values()].flat()),completed=balances.filter((n,i)=>n===goal.targets[i]).length
  const current=balances.findIndex((n,i)=>n<goal.targets[i])
  const today=localDay(),monthStart=today.slice(0,7)+'-01',monthSaved=totalsFor(data.entries,monthStart,today)
  const first=data.entries.filter(e=>e.kind==='deposit').map(e=>localDay(new Date(e.at))).sort()[0]
  const elapsed=first?Math.max(1,Math.round((Date.parse(today)-Date.parse(first))/86400000)+1):0
  const mean=elapsed?Math.round(allSaved/elapsed):0
  const rate=elapsed?saved/elapsed:0
  const plan=planMetrics(data)
  const predicted=rate?forecast(remaining,rate):forecast(remaining,plan.daily,plan.after,plan.end)
  const money=(n:number)=><Money n={n} hide={data.hidden}/>
  const open=(box=-1)=>setTransaction({entry:blank(goal.id,box),editing:false})
  const navigate=(next:Page)=>{if(next==='add'){open();return}setPage(next);window.scrollTo(0,0)}
  const edit=(entry:Entry)=>setTransaction({entry,editing:true})
  const remove=(entry:Entry)=>{
    if(!confirm('حذف هذه العملية وإعادة حساب الأرصدة؟'))return
    void commit(d=>{const entries=d.entries.filter(e=>e.id!==entry.id);replay(d.goals,entries);return {...d,entries}},'حُذفت العملية وأُعيد حساب الأرصدة.')
  }
  const saveTransaction=async(entry:Entry)=>{
    const editing=transaction?.editing===true
    if((editing||entry.kind!=='deposit')&&!confirm('تأكيد حفظ هذه المعاملة وتحديث الأرصدة؟'))return false
    let celebration='',lit=-1
    const ok=await commit(d=>{
      if(editing&&!d.entries.some(e=>e.id===entry.id))throw Error('هذه المعاملة لم تعد موجودة.')
      const entries=editing?d.entries.map(e=>e.id===entry.id?entry:e):[...d.entries,entry]
      const before=replay(d.goals,d.entries),after=replay(d.goals,entries)
      const next={...d,entries}
      const target=d.goals.find(g=>g.id===entry.goal)!
      const old=before.balances.get(target.id)!,now=after.balances.get(target.id)!
      const filled=now.findIndex((n,i)=>n===target.targets[i]&&old[i]!==n)
      lit=filled>=0?filled:after.rows.find(r=>r.entry.id===entry.id)?.allocations[0]?.box??-1
      if(d.reminders.award){const previous=awards(d);celebration=awards(next).find((a,i)=>a.done&&!previous[i].done)?.name??''}
      if(!celebration&&d.reminders.box&&filled>=0)celebration='اكتمل الظرف '+fmt(filled+1)
      const from=localDay().slice(0,7)+'-01',to=localDay()
      if(!celebration&&d.reminders.monthly&&d.plan.monthly&&totalsFor(d.entries,from,to)<d.plan.monthly*.85&&totalsFor(next.entries,from,to)>=d.plan.monthly*.85)celebration='اقتربت من هدف هذا الشهر'
      return next
    })
    if(ok){setNotice({text:celebration||'حُفظت المعاملة.',celebrate:!!celebration});setFlash(lit);setTimeout(()=>setFlash(-1),650)}
    return ok
  }
  const cards=goal.targets.map((target,i)=>({target,i,n:balances[i],state:balances[i]===target?(i%25===24?'gold':'done'):balances[i]?'partial':'idle'} as const))
  const query=digits(search.trim())
  const shown=cards.filter(c=>(filter==='all'||c.state===filter)&&(!query||String(c.i+1).includes(query)||!data.hidden&&String(c.target).includes(query))).sort((a,b)=>sort==='desc'?b.target-a.target:sort==='status'?a.state.localeCompare(b.state)||a.i-b.i:a.target-b.target)
  const boxCard=(c:typeof cards[number])=><button key={c.i} className={'envelope '+c.state+(flash===c.i?' animate-envelope':'')} onClick={()=>open(c.i)}><div className="split"><span className="box-icon">{c.state==='done'||c.state==='gold'?<MailCheck size={19}/>:<Mail size={19}/>}</span><span className="box-number">#{fmt(c.i+1)}</span></div><strong>{money(c.target)}</strong><Progress value={c.n} total={c.target}/><div className="envelope-meta"><span>{states[c.state]}</span><span>مدّخر {money(c.n)}</span><span>متبقٍ {money(c.target-c.n)}</span></div></button>
  const goalSelect=<label className="goal-select"><span className="sr-only">الهدف المحدد</span><select value={data.active} onChange={e=>{const active=e.target.value;void commit(d=>({...d,active}));setSearch('');setFilter('all')}}>{data.goals.map(g=><option value={g.id} key={g.id}>{g.name}</option>)}</select></label>
  return <div className="app">
    <header className="top"><div className="top-inner"><button className="brand" onClick={()=>navigate('home')}><span className="brand-icon"><Mail size={23}/></span><span><b>أظرفي</b><small>SMART ENVELOPES</small></span></button><div className="actions"><button className="icon-button" aria-label={data.hidden?'إظهار المبالغ':'إخفاء المبالغ'} title={data.hidden?'إظهار المبالغ':'إخفاء المبالغ'} onClick={()=>void commit(d=>({...d,hidden:!d.hidden}))}>{data.hidden?<EyeOff size={20}/>:<Eye size={20}/>}</button><button className="icon-button" aria-label="تبديل المظهر" onClick={()=>void commit(d=>({...d,theme:d.theme==='dark'?'light':'dark'}))}>{data.theme==='dark'?<Sun size={20}/>:<Moon size={20}/>}</button>{data.pin&&<button className="icon-button" aria-label="قفل التطبيق" onClick={()=>setLocked(true)}><LockKeyhole size={18}/></button>}</div></div></header>
    <main className="shell">
    {page==='home'&&<>
      <div className="page-heading"><div><p className="kicker"><span/>{dateLabel(today)}</p><h1>لوحة الادخار</h1><p className="muted lead">تابع مدخراتك وخطواتك نحو الهدف.</p></div>{goalSelect}</div>
      <div className="dashboard-grid"><section className="hero"><div className="hero-pattern" aria-hidden="true"><Mail/><Mail/><Mail/></div><div className="hero-body"><p className="hero-label"><Wallet size={18}/> إجمالي المدخرات</p><div className="hero-amount">{money(allSaved)}</div><div className="hero-goal"><span><GoalIcon name={goal.icon} size={17}/>{goal.name}</span><b>{fmt(percent(saved,total))}٪</b></div><Progress value={saved} total={total}/><div className="hero-foot"><span>الهدف {money(total)}</span><span>المتبقي {money(remaining)}</span></div><div className="actions"><button className="primary" onClick={()=>open()}><Plus size={20}/> إيداع سريع</button><button className="secondary" onClick={()=>open(current)} disabled={current<0}><Mail size={18}/> الظرف الحالي</button></div></div></section>
      <Card className="monthly-card"><div className="section-header"><span className="tile-icon gold-icon"><Target size={19}/></span><span className="pill">هذا الشهر</span></div><h2>الهدف الشهري</h2><div className="monthly-amount">{money(monthSaved)}</div><p className="muted">من {money(data.plan.monthly)}</p><Progress value={monthSaved} total={data.plan.monthly}/><div className="split muted"><span>نسبة الإنجاز</span><b>{fmt(percent(monthSaved,data.plan.monthly))}٪</b></div></Card></div>
      <div className="stats">{[['اليوم',today,Coins],['هذا الأسبوع',shift(today,-(new Date(today).getUTCDay()+1)%7),Activity],['هذا الشهر',monthStart,ChartNoAxesColumnIncreasing],['هذه السنة',today.slice(0,4)+'-01-01',Wallet]].map(([label,from,Icon])=>{const StatIcon=Icon as typeof Coins;return <Card key={String(label)}><div className="stat-label"><StatIcon size={17}/><p>{String(label)}</p></div>{money(totalsFor(data.entries,String(from),today))}</Card>})}</div>
      <div className="dashboard-grid"><Card><div className="section-header"><div><h2>تطور الادخار</h2><p className="muted">الرصيد التراكمي خلال ٦ أشهر</p></div><span className="tile-icon"><Activity size={19}/></span></div><Chart hidden={data.hidden} data={monthly(data.entries,today).map(m=>({label:m.label,value:totalsFor(data.entries,'0000-01-01',shift(addMonths(m.from,1),-1))}))}/></Card>
      <Card><div className="section-header"><h2>ملخص التحدي</h2><span className="tile-icon"><Mail size={19}/></span></div><dl className="detail-list"><div><dt>الأظرف المكتملة</dt><dd>{fmt(completed)} / {fmt(goal.targets.length)}</dd></div><div><dt>الأظرف المتبقية</dt><dd>{fmt(goal.targets.length-completed)}</dd></div><div><dt>متوسط الادخار اليومي</dt><dd>{money(mean)}</dd></div><div><dt>الإكمال المتوقع</dt><dd>{predicted?dateLabel(predicted):'غير متاح'}</dd></div></dl></Card></div>
      <div className="section-header"><h2>الأظرف التالية</h2><button className="plain" onClick={()=>navigate('boxes')}>كل الأظرف <ChevronLeft size={17}/></button></div>
      {current>=0?<div className="envelope-grid preview-envelopes">{cards.filter(c=>c.n<c.target).slice(0,4).map(boxCard)}</div>:<Card>اكتمل هذا التحدي.</Card>}
      <Card><div className="section-header"><h2>آخر الإيداعات</h2><button className="plain" onClick={()=>navigate('reports')}>التقارير <ChevronLeft size={17}/></button></div>{data.entries.some(e=>e.kind==='deposit')?data.entries.filter(e=>e.kind==='deposit').slice(-5).reverse().map(e=><div className="recent" key={e.id}><span className="tile-icon"><Coins size={18}/></span><div><b>{data.goals.find(g=>g.id===e.goal)?.name}</b><p>{dateLabel(e.at)}{e.note?' · '+e.note:''}</p></div>{money(e.value)}</div>):<p className="empty">سيظهر أول إيداع هنا بعد تسجيله.</p>}</Card>
    </>}
    {page==='boxes'&&<><div className="page-heading"><div><p className="kicker">{fmt(completed)} مكتمل من {fmt(cards.length)}</p><h1>الأظرف</h1></div>{goalSelect}</div><Card><div className="split"><h2>{goal.name}</h2><b>{fmt(percent(saved,total))}٪</b></div><Progress value={saved} total={total}/><div className="split"><span>مدّخر {money(saved)}</span><span>متبقٍ {money(remaining)}</span></div></Card><div className="toolbar"><input aria-label="بحث عن ظرف" value={search} onChange={e=>setSearch(e.target.value)} placeholder="ابحث برقم الظرف أو المبلغ"/><select aria-label="تصفية الحالة" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">كل الحالات</option>{Object.entries(states).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select><select aria-label="ترتيب الأظرف" value={sort} onChange={e=>setSort(e.target.value)}><option value="asc">المبلغ تصاعديًا</option><option value="desc">المبلغ تنازليًا</option><option value="status">حسب الحالة</option></select><button disabled={current<0} onClick={()=>{const available=cards.filter(c=>c.n<c.target);open(available[Math.floor(Math.random()*available.length)].i)}}><Shuffle size={17}/> ظرف عشوائي</button></div>{shown.length?<div className="envelope-grid">{shown.map(boxCard)}</div>:<div className="empty">لا توجد أظرف مطابقة.</div>}</>}
    {page==='reports'&&<><Reports data={data} rows={ledger.rows} estimate={rate} edit={edit} remove={remove}/>{data.entries.length>0&&<button className="undo" onClick={()=>remove(data.entries.at(-1)!)}>التراجع عن آخر عملية</button>}</>}
    {page==='more'&&<Settings data={data} commit={commit} lock={()=>setLocked(true)}/>}
    <footer>أظرفي · سجل ادخار محلي بالدينار العراقي</footer>
    </main>
    <nav className="nav" aria-label="التنقل الرئيسي"><div>{pages.map(([id,label,Icon])=><button key={id} className={(page===id?'active ':'')+(id==='add'?'nav-add':'')} aria-current={page===id?'page':undefined} onClick={()=>navigate(id)}><span><Icon size={22}/></span>{label}</button>)}</div></nav>
    {transaction&&<Transaction key={transaction.entry.id} data={data} ledger={ledger} entry={transaction.entry} editing={transaction.editing} close={()=>setTransaction(null)} save={saveTransaction}/>}
    {notice&&<div className={'toast '+(notice.celebrate?'celebrate':'')+(notice.error?' toast-error':'')} role={notice.error?'alert':'status'}>{notice.celebrate&&<Sparkles size={20}/>}<span>{notice.text}</span><button aria-label="إغلاق التنبيه" onClick={()=>setNotice(null)}><X size={17}/></button></div>}
  </div>
}
function Lock({data,unlock}:{data:Data;unlock:()=>void}){
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  return <div className="splash"><img src={import.meta.env.BASE_URL+'icon.svg'} alt=""/><h1>أظرفي</h1><Card><h2>التطبيق مقفل</h2><form onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);try{const pin=fieldText(new FormData(e.currentTarget),'pin');if(await hashPin(pin,data.pin.split(':')[0])===data.pin)unlock();else setError('الرمز غير صحيح.')}catch{setError('تعذر التحقق من الرمز.')}finally{setBusy(false)}}}><label>رمز PIN<input autoFocus type="password" name="pin" inputMode="numeric" required pattern="[0-9]{4,8}"/></label><button className="primary" disabled={busy}>فتح</button></form>{data.credential&&<button onClick={async()=>{try{if(await verify(data.credential))unlock();else setError('تعذر التحقق من الجهاز.')}catch{setError('تعذر التحقق من الجهاز. استخدم الرمز.')}}}>التحقق بالجهاز</button>}{error&&<p role="alert" className="error">{error}</p>}</Card></div>
}
createRoot(document.getElementById('root')!).render(<App/>)


if(import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').catch(console.error)

