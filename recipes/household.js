import {connect,createCode} from './sync.js'
import {emptyState,mergeState} from './merge.js'

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const fail=code=>Object.assign(Error(code),{code})

// The common snapshot can include photos. Keep it out of the recipe storage quota
// and keep the pairing secret out of exports, links and service worker caches.
function records(write,value){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('table-for-two-household',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('links')
    open.onerror=()=>reject(fail('storage'))
    open.onsuccess=()=>{
      const db=open.result
      const tx=db.transaction('links',write?'readwrite':'readonly')
      const store=tx.objectStore('links')
      const job=write?(value?store.put(value,'active'):store.delete('active')):store.get('active')
      tx.oncomplete=()=>{db.close();resolve(job.result)}
      tx.onabort=()=>{db.close();reject(fail('storage'))}
    }
  })
}
const vault={get:()=>records(false),set:pair=>records(true,pair)}
const exclusive=fn=>globalThis.navigator?.locks?.request
  ? navigator.locks.request('table-for-two-household',fn) : fn()

export function household({get,apply,validate,store=vault,paused=()=>false}){
  async function pull(link,client){
    const response=await client.read(link.rev)
    if(response.data===null)return link
    const remote=validate(response.data)
    if(paused())throw fail('busy')
    const local=get()
    const next=mergeState(link.base,local,remote)
    if(!same(next,local) && !apply(next))throw fail('storage')
    const updated={code:link.code,rev:response.rev,base:remote}
    await store.set(updated)
    return updated
  }
  async function send(link,client){
    for(let attempt=0;attempt<3;attempt++){
      const next=get()
      if(same(next,link.base))return link
      try{
        const rev=await client.write(link.rev,next)
        // A second edit could have landed while the upload was in flight.
        const updated={code:link.code,base:next,rev}
        await store.set(updated)
        return updated
      }catch(e){
        if(e.code!=='conflict')throw e
        link=await pull(link,client)
      }
    }
    throw fail('conflict')
  }
  return {
    load:()=>store.get(),
    pair:code=>exclusive(async()=>{
      if(await store.get())throw fail('linked')
      if(code===undefined){
        const code=createCode()
        const client=await connect(code,{create:true})
        const base=get()
        const rev=await client.write('',base)
        const link={code,base,rev}
        await store.set(link)
        return link
      }
      const client=await connect(code)
      return pull({code,base:emptyState(),rev:''},client)
    }),
    sync:()=>exclusive(async()=>{
      let link=await store.get()
      if(!link)return null
      const client=await connect(link.code)
      if(same(get(),link.base))link=await pull(link,client)
      return send(link,client)
    }),
    disconnect:()=>exclusive(()=>store.set(null))
  }
}
