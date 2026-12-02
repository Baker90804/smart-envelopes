import {initial,type Data} from './model'
const db = new Promise<IDBDatabase>((resolve,reject)=>{
  const request=indexedDB.open('smart-envelopes',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('app')
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
})
export async function read(){
  const database=await db
  return new Promise<Data>((resolve,reject)=>{
    const request=database.transaction('app').objectStore('app').get('state')
    request.onsuccess=()=>resolve(request.result??initial())
    request.onerror=()=>reject(request.error)
  })
}
export async function update(change:(d:Data)=>Data){
  const database=await db
  return new Promise<Data>((resolve,reject)=>{
    const tx=database.transaction('app','readwrite')
    const store=tx.objectStore('app')
    const request=store.get('state')
    let next:Data
    let cause:unknown
    request.onsuccess=()=>{
      try{next=change(request.result??initial());store.put(next,'state')}
      catch(error){cause=error;tx.abort()}
    }
    tx.oncomplete=()=>resolve(next)
    tx.onabort=()=>reject(cause??tx.error)
  })
}
export async function hashPin(pin:string,salt:string=crypto.randomUUID()){
  const encoder=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',encoder.encode(pin),'PBKDF2',false,['deriveBits'])
  const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:200000,hash:'SHA-256'},key,256)
  return salt+':'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
export function saveFile(data:string,name:string,type:string){
  const href=URL.createObjectURL(new Blob([data],{type}))
  const link=document.createElement('a')
  link.href=href
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(href),1000)
}
const challenge=()=>crypto.getRandomValues(new Uint8Array(32))
export async function enroll(){
  const credential=await navigator.credentials.create({publicKey:{
    challenge:challenge(),rp:{name:'أظرفي'},user:{id:challenge(),name:'local-saver',displayName:'أظرفي'},
    pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],
    authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required'},timeout:60000
  }})
  if(!credential)throw Error('لم يتم تسجيل التحقق بالجهاز.')
  return credential.id
}
export async function verify(id:string){
  const bytes=Uint8Array.from(atob(id.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
  return !!await navigator.credentials.get({publicKey:{challenge:challenge(),allowCredentials:[{type:'public-key',id:bytes}],userVerification:'required',timeout:60000}})
}

