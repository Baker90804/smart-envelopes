import type { ReactNode } from 'react'
import { Mail, Target, Shield, BriefcaseBusiness, Zap, Gift, X } from 'lucide-react'
import {fmt,percent} from './model'
export const icons={mail:Mail,target:Target,shield:Shield,briefcase:BriefcaseBusiness,zap:Zap,gift:Gift}
export function GoalIcon({name,size=22}:{name:string;size?:number}){
  const Icon=icons[name as keyof typeof icons]??Mail
  return <Icon size={size}/>
}
export function Money({n,hide=false}:{n:number;hide?:boolean}){
  return <span className="money"><b>{hide?'••••':fmt(n)}</b><small>د.ع</small></span>
}
export function Progress({value,total}:{value:number;total:number}){
  return <div className="meter" role="progressbar" aria-label="نسبة الإنجاز" aria-valuenow={percent(value,total)} aria-valuemin={0} aria-valuemax={100}><i style={{width:percent(value,total)+'%'}}/></div>
}
export function Card({children,className=''}:{children:ReactNode;className?:string}){
  return <section className={'card '+className}>{children}</section>
}
export function Modal({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  return <dialog className="dialog" ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}><div className="dialog-inner"><header><h2>{title}</h2><button className="icon-button" aria-label="إغلاق" onClick={close}><X size={21}/></button></header>{children}</div></dialog>
}
export const fieldNumber=(data:FormData,key:string)=>Number(data.get(key)??0)
export const fieldText=(data:FormData,key:string)=>String(data.get(key)??'').trim()
export function NumberField({label,name,value,min=0,max=1000000000,required=true}:{label:string;name:string;value?:number;min?:number;max?:number;required?:boolean}){
  return <label>{label}<input type="number" name={name} defaultValue={value} min={min} max={max} step="1" required={required} inputMode="numeric"/></label>
}
export function downloadCsv(rows:(string|number)[][]){
  return '\ufeff'+rows.map(row=>row.map(v=>'"'+String(typeof v==='string'&&/^[=+@\-\t\r]/.test(v)?"'"+v:v).replaceAll('"','""')+'"').join(',')).join('\r\n')
}
