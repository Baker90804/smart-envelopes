import {useState} from 'react'
import type {FormEvent} from 'react'
import {Bell, Fingerprint, LockKeyhole, Plus, Upload, Download} from 'lucide-react'
import {type Data,type Debt,type Plan,type Reminders,addMonths,dateLabel,debtInfo,forecast,localDay,makeTargets,parseBackup,percent,sum,totalsFor,uid,whole} from './model'
import {Card,GoalIcon,Modal,Money,NumberField,Progress,fieldNumber,fieldText,icons} from './ui'
import {enroll,hashPin,saveFile} from './storage'
export type Commit=(change:(d:Data)=>Data,message?:string)=>Promise<boolean>
export function planMetrics(data:Data){
  const p=data.plan
  const today=localDay()
  const debts=data.debts.filter(d=>debtInfo(d).remaining>0)
  const payment=data.debts.length?sum(debts.map(d=>Math.min(d.payment,debtInfo(d).remaining))):today.slice(0,7)<=p.end?p.payment:0
  const end=data.debts.length?debts.map(d=>debtInfo(d).end.slice(0,7)).sort().at(-1)??'':payment?p.end:''
  const available=Math.max(0,p.low*30-p.expenses-payment)
  const future=Math.max(0,p.low*30-p.expenses)
  const daily=Math.floor(Math.min(available,p.monthly)/30)
  const after=Math.floor(Math.min(future,p.after)/30)
  return {available,future,daily,after,end,payment}
}
export function Settings({data,commit,lock}:{data:Data;commit:Commit;lock:()=>void}){
  const [tab,setTab]=useState('plan'),[modal,setModal]=useState(''),[error,setError]=useState(''),[scenario,setScenario]=useState(0),[early,setEarly]=useState(0),[payDebt,setPayDebt]=useState<Debt|null>(null)
  const p=data.plan,today=localDay(),m=planMetrics(data)
  const g=data.goals.find(g=>g.id===data.active)!
  const month=totalsFor(data.entries,today.slice(0,7)+'-01',today)
  const remaining=sum(g.targets)-totalsFor(data.entries,'0000-01-01',today,g.id)
  const simEnd=m.end&&addMonths(m.end+'-01',-early).slice(0,7)
  const clampRate=(base:number,delta:number,cap:number)=>Math.max(0,Math.min(base+delta,Math.floor(cap/30)))
  const expected=forecast(remaining,clampRate(m.daily,scenario,m.available),clampRate(m.after,scenario,m.future),simEnd)
  const ask=(id:string)=>{setError('');setModal(id)}
  const submit=(handler:(fd:FormData)=>Promise<void>)=>async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault()
    setError('')
    try{await handler(new FormData(e.currentTarget))}catch(err){setError((err as Error).message)}
  }
  const updateReminder=async(key:keyof Reminders,value:string|boolean)=>commit(d=>({...d,reminders:{...d.reminders,[key]:value}}))
  const finished=data.debts.length?data.debts.every(d=>!debtInfo(d).remaining):today.slice(0,7)>p.end
  return <><div className="page-heading"><div><p className="kicker">أظرفي</p><h1>المزيد</h1></div></div><Card><div className="actions filters">{[['plan','الخطة'],['debts','الأقساط'],['goals','الأهداف'],['awards','الإنجازات'],['preferences','الإعدادات']].map(([id,label])=><button key={id} className={tab===id?'selected':''} onClick={()=>{setTab(id);setError('')}}>{label}</button>)}</div></Card>
  {tab==='plan'&&<div className="two-col"><Card><h2>خطة الادخار</h2><form key={JSON.stringify(p)} onSubmit={submit(async fd=>{
    const next={...p}
    for(const k of ['low','high','expenses','monthly','after','payment','daily'] as const)next[k]=fieldNumber(fd,k)
    next.end=fieldText(fd,'end')
    if(next.low>next.high||!Object.entries(next).filter(([k])=>k!=='end').every(([,v])=>whole(v))||!/^\d{4}-(0[1-9]|1[0-2])$/.test(next.end))throw Error('راجع نطاق الدخل وقيم الخطة.')
    await commit(d=>({...d,plan:next}),'حُفظت خطة الادخار.')
  })}><div className="fields">{([['low','الدخل اليومي الأدنى'],['high','الدخل اليومي الأعلى'],['expenses','المصاريف الضرورية شهريًا'],['monthly','الهدف الشهري الحالي'],['payment','القسط الشهري الافتراضي'],['after','الهدف بعد الأقساط'],['daily','الإيداع اليومي المعتاد']] as const).map(([field,label])=><NumberField key={field} name={field} label={label} value={p[field]}/>)}<label>آخر شهر للأقساط الافتراضية<input name="end" type="month" defaultValue={p.end} required/></label></div>{error&&<p role="alert" className="error">{error}</p>}<button className="primary">حفظ الخطة</button></form></Card>
  <Card><h2>توقع الخطة</h2><dl className="detail-list"><div><dt>المتاح شهريًا بعد المصاريف والأقساط</dt><dd><Money n={m.available} hide={data.hidden}/></dd></div><div><dt>الادخار اليومي المقترح</dt><dd><Money n={m.daily} hide={data.hidden}/></dd></div><div><dt>الاقتراح بعد الأقساط</dt><dd><Money n={m.after} hide={data.hidden}/></dd></div><div><dt>الادخار الفعلي هذا الشهر</dt><dd><Money n={month} hide={data.hidden}/></dd></div><div><dt>المتوقع لإكمال الهدف المحدد</dt><dd>{expected?dateLabel(expected):'غير متاح وفق هذه الخطة'}</dd></div></dl><Progress value={month} total={p.monthly}/><h3>جرّب تغيير الخطة</h3><div className="fields"><label>تغيير الادخار اليومي<input type="number" value={scenario} onChange={e=>setScenario(Number(e.target.value))}/></label><label>تقديم نهاية الأقساط بالأشهر<input type="number" min="0" max="120" value={early} onChange={e=>setEarly(Math.max(0,Math.min(120,Number(e.target.value))))}/></label></div><p className="muted">تُحسب الخطة على أساس الدخل الأدنى وشهر من 30 يومًا.</p>{finished&&p.after>p.monthly&&<button onClick={()=>{if(confirm('رفع الهدف الشهري إلى قيمة الخطة بعد الأقساط؟'))void commit(d=>({...d,plan:{...d.plan,monthly:d.plan.after}}),'تم تحديث الهدف الشهري.')}}>اعتماد هدف ما بعد الأقساط</button>}</Card></div>}
  {tab==='debts'&&<><div className="section-header"><h2>الأقساط المسجّلة</h2><button className="primary" onClick={()=>ask('debt')}><Plus size={17}/> إضافة قسط</button></div>{!data.debts.length&&<Card><p className="muted">أضف قسطًا لمتابعة دفعاته. تستخدم الخطة حاليًا القسط الافتراضي.</p></Card>}<div className="two-col">{data.debts.map(d=>{const info=debtInfo(d);return <Card key={d.id}><h2>{d.name}</h2><dl className="detail-list"><div><dt>المتبقي</dt><dd><Money n={info.remaining} hide={data.hidden}/></dd></div><div><dt>الدفعة الشهرية</dt><dd><Money n={d.payment} hide={data.hidden}/></dd></div><div><dt>عدد الدفعات المتبقية</dt><dd>{info.count}</dd></div><div><dt>الدفعة القادمة</dt><dd>{info.next?dateLabel(info.next):'تم السداد'}</dd></div><div><dt>الانتهاء المتوقع</dt><dd>{info.end?dateLabel(info.end):'تم السداد'}</dd></div></dl><Progress value={info.progress} total={100}/>{info.count>0&&<button onClick={()=>{setPayDebt(d);ask('payment')}}>تسجيل دفعة</button>}<h3>سجل الدفعات</h3>{d.paid.length?d.paid.map((row,i)=><div className="split" key={i}><span>{dateLabel(row.at)} · {row.count} دفعة</span><Money n={row.value} hide={data.hidden}/></div>):<p className="muted">لا توجد دفعات مسجّلة.</p>}</Card>})}</div></>}
  {tab==='goals'&&<><div className="section-header"><h2>أهدافي الادخارية</h2><button className="primary" onClick={()=>ask('goal')}><Plus size={17}/> هدف جديد</button></div><div className="two-col">{data.goals.map(goal=>{const current=totalsFor(data.entries,'0000-01-01',today,goal.id);return <Card key={goal.id}><div className="section-header"><h2 style={{color:goal.color}}><GoalIcon name={goal.icon}/>{goal.name}</h2>{goal.id===data.active&&<span className="pill">محدد</span>}</div><p>{goal.targets.length} ظرف {goal.due?' · '+dateLabel(goal.due):''}</p><div className="split"><Money n={current} hide={data.hidden}/><Money n={sum(goal.targets)} hide={data.hidden}/></div><Progress value={current} total={sum(goal.targets)}/>{goal.id!==data.active&&<button onClick={()=>void commit(d=>({...d,active:goal.id}),'تم تحديد الهدف.')}>اختيار الهدف</button>}</Card>})}</div></>}
  {tab==='awards'&&<div className="two-col">{awards(data).map(a=><Card className={a.done?'unlocked':''} key={a.name}><div className="section-header"><h2><GoalIcon name="gift"/>{a.name}</h2><span className="pill">{a.done?'محقق':'قيد التقدم'}</span></div></Card>)}</div>}
  {tab==='preferences'&&<div className="two-col"><Card><h2><LockKeyhole size={19}/> الخصوصية</h2><p>أظرفي يسجل مدخراتك على هذا الجهاز. التطبيق لا يحتفظ بأموال حقيقية.</p><div className="actions"><button onClick={()=>ask('pin')}>{data.pin?'تغيير رمز PIN':'تفعيل رمز PIN'}</button>{data.pin&&<><button onClick={lock}>قفل الآن</button><button onClick={()=>ask('unpin')}>إيقاف القفل</button></>}{data.pin&&<button onClick={async()=>{setError('');try{if(!window.PublicKeyCredential||!await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())throw Error('التحقق الآمن بالجهاز غير متاح هنا.');const id=await enroll();await commit(d=>({...d,credential:id}),'تم تسجيل التحقق بالجهاز.')}catch(e){setError((e as Error).message)}}}><Fingerprint size={17}/> {data.credential?'إعادة تسجيل الجهاز':'تفعيل التحقق بالجهاز'}</button>}</div><h3>النسخ الاحتياطي</h3><div className="actions"><button onClick={()=>{if(confirm('تصدير نسخة تحتوي على مبالغك وملاحظاتك؟'))saveFile(JSON.stringify({...data,pin:'',credential:''},null,2),'azrofi-backup.json','application/json')}}><Download size={17}/> تنزيل JSON</button><label className="button upload"><Upload size={17}/> استعادة JSON<input type="file" accept=".json,application/json" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;setError('');try{if(file.size>10_000_000)throw Error('الملف أكبر من الحجم المدعوم.');const restored=parseBackup(JSON.parse(await file.text()));if(confirm('استبدال البيانات الحالية بالنسخة الاحتياطية؟'))await commit(d=>({...restored,pin:d.pin,credential:d.credential}),'استُعيدت النسخة الاحتياطية.')}catch(err){setError((err as Error).message)}}}/></label></div>{error&&!modal&&<p className="error" role="alert">{error}</p>}</Card>
  <Card><h2><Bell size={19}/> التذكيرات</h2><p className="muted">تعمل التذكيرات أثناء فتح التطبيق. قد يتطلب عرضها خارج النافذة إذن النظام.</p><label>الوقت بتوقيت بغداد<input type="time" value={data.reminders.time} onChange={e=>{if(e.target.value)void updateReminder('time',e.target.value)}}/></label>{([['daily','الادخار اليومي'],['debts','استحقاق الأقساط'],['monthly','قرب الهدف الشهري'],['box','إكمال ظرف'],['award','تحقيق إنجاز'],['weekly','ملخص الأسبوع']] as const).map(([key,label])=><label className="check" key={key}><input type="checkbox" checked={data.reminders[key]} onChange={e=>void updateReminder(key,e.target.checked)}/>{label}</label>)}<button onClick={async()=>{if(!('Notification' in window)){setError('هذا المتصفح لا يدعم إشعارات النظام.');return}const status=await Notification.requestPermission();setError(status==='granted'?'تم السماح بإشعارات النظام.':'إذن الإشعارات غير مفعّل.')}}>إذن إشعارات النظام</button></Card></div>}
  {modal&&<Modal title={{goal:'هدف ادخاري جديد',debt:'إضافة قسط',payment:'تسجيل دفعة',pin:'رمز القفل',unpin:'إيقاف القفل'}[modal]??''} close={()=>{setModal('');setError('')}}><form onSubmit={submit(async fd=>{
    if(modal==='goal'){
      const targets=makeTargets(fieldNumber(fd,'count'),fieldNumber(fd,'start'),fieldNumber(fd,'step'),fieldNumber(fd,'target'))
      const goal={id:uid(),name:fieldText(fd,'name'),icon:fieldText(fd,'icon'),color:fieldText(fd,'color'),due:fieldText(fd,'due'),targets}
      if(!goal.name)throw Error('أدخل اسم الهدف.')
      if(await commit(d=>{if(d.goals.length>=100)throw Error('الحد الأقصى 100 هدف.');return {...d,goals:[...d.goals,goal],active:goal.id}},'تم إنشاء الهدف.'))setModal('')
    }
    if(modal==='debt'){
      const debt={id:uid(),name:fieldText(fd,'name'),total:fieldNumber(fd,'total'),payment:fieldNumber(fd,'payment'),next:fieldText(fd,'next'),paid:[]}
      if(!debt.name||!whole(debt.total,1)||!whole(debt.payment,1)||!debt.next)throw Error('أدخل بيانات القسط.')
      if(await commit(d=>({...d,debts:[...d.debts,debt]}),'تمت إضافة القسط.'))setModal('')
    }
    if(modal==='payment'&&payDebt){
      const count=fieldNumber(fd,'count')
      if(!confirm('تأكيد تسجيل سداد الدفعات؟'))return
      if(await commit(d=>({...d,debts:d.debts.map(debt=>{
        if(debt.id!==payDebt.id)return debt
        const info=debtInfo(debt)
        if(!whole(count,1)||count>info.count)throw Error('عدد الدفعات أكبر من المتبقي.')
        return {...debt,paid:[...debt.paid,{at:new Date().toISOString(),count,value:Math.min(info.remaining,count*debt.payment)}]}
      })}),'تم تسجيل السداد.'))setModal('')
    }
    if(modal==='pin'||modal==='unpin'){
      if(data.pin&&await hashPin(fieldText(fd,'old'),data.pin.split(':')[0])!==data.pin)throw Error('رمز القفل الحالي غير صحيح.')
      const plain=fieldText(fd,'pin')
      if(modal==='pin'&&!/^\d{4,8}$/.test(plain))throw Error('استخدم 4 إلى 8 أرقام.')
      const pin=modal==='pin'?await hashPin(plain):''
      if(await commit(d=>({...d,pin,credential:pin?d.credential:''}),'تم تحديث القفل.'))setModal('')
    }
  })}>
  {modal==='goal'&&<><label>اسم الهدف<input name="name" required maxLength={70} list="goal-names"/></label><datalist id="goal-names">{['إصلاح جهاز الليزر','شراء جهاز جديد','صندوق الطوارئ','تحدي المليون','رأس مال مشروع'].map(s=><option key={s} value={s}/>)}</datalist><div className="fields"><label>الأيقونة<select name="icon">{Object.keys(icons).map((x,i)=><option key={x} value={x}>{['ظرف','هدف','درع','حقيبة','برق','هدية'][i]}</option>)}</select></label><label>اللون<input type="color" name="color" defaultValue="#62dfa9"/></label><NumberField label="عدد الأظرف" name="count" value={10} min={1} max={500}/><NumberField label="المبلغ الابتدائي" name="start" value={250} min={250}/><NumberField label="مقدار الزيادة" name="step" value={500}/><NumberField label="الهدف الاختياري" name="target" required={false}/></div><p className="muted">يُضاف الفرق بين الهدف ومجموع الأظرف إلى الظرف الأخير.</p><label>التاريخ المستهدف (اختياري)<input type="date" name="due"/></label></>}
  {modal==='debt'&&<><label>اسم القسط<input name="name" required maxLength={70}/></label><div className="fields"><NumberField label="الإجمالي المتبقي" name="total" min={1}/><NumberField label="الدفعة الشهرية" name="payment" min={1}/></div><label>موعد الدفعة الأولى<input name="next" type="date" defaultValue={today} required/></label></>}
  {modal==='payment'&&payDebt&&<NumberField label="عدد الدفعات" name="count" value={1} min={1} max={debtInfo(payDebt).count}/>}
  {(modal==='pin'||modal==='unpin')&&data.pin&&<label>الرمز الحالي<input name="old" type="password" inputMode="numeric" required/></label>}
  {modal==='pin'&&<><label>الرمز الجديد<input name="pin" type="password" inputMode="numeric" pattern="[0-9]{4,8}" required/></label><p className="muted">يحجب الرمز واجهة التطبيق. تبقى بيانات التخزين المحلي قابلة للقراءة من أدوات الجهاز.</p></>}
  {error&&<p role="alert" className="error">{error}</p>}<button className="primary">{modal==='payment'?'تسجيل السداد':'حفظ'}</button></form></Modal>}
  </>
}
export function awards(data:Data){
  const today=localDay(),g=data.goals.find(g=>g.id===data.active)!,overall=totalsFor(data.entries,'0000-01-01',today),active=totalsFor(data.entries,'0000-01-01',today,g.id)
  let completed=false
  if(data.entries.length){const {balances}=requireReplay(data);completed=data.goals.some(goal=>balances.get(goal.id)?.some((n,i)=>n===goal.targets[i]))}
  return [{name:'إكمال أول ظرف',done:completed},...[10000,100000,250000,500000,1000000].map(n=>({name:'ادخار '+n.toLocaleString('ar-IQ')+' د.ع',done:overall>=n})),...[25,50,75,100].map(n=>({name:'إكمال '+n+'٪ من التحدي',done:active*100>=sum(g.targets)*n})),{name:'تحقيق الهدف الشهري',done:data.plan.monthly>0&&percent(totalsFor(data.entries,today.slice(0,7)+'-01',today),data.plan.monthly)===100},{name:'إنهاء الأقساط',done:data.debts.length>0&&data.debts.every(d=>!debtInfo(d).remaining)}]
}
import {replay as runReplay} from './model'
function requireReplay(data:Data){return runReplay(data.goals,data.entries)}
