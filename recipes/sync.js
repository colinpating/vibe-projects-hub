// Private sync sends an access token and an encrypted file. Only the owner-enabled
// publication path can separately send recipe text to the public feed.
// The pairing code and encryption key never go over the wire.
const endpoint='https://table-for-two-pantry-sync.cpdodger.chatgpt.site/v1/book'
const utf8=new TextEncoder()
const label=utf8.encode('table-for-two/file/v1')
const maxBox=8*1024*1024

function encode(bytes){
  let raw=''
  for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(raw).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
function decode(str){
  return Uint8Array.from(atob(str.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
}
function failure(code){
  return Object.assign(new Error(code),{code})
}
export const createCode=()=>encode(crypto.getRandomValues(new Uint8Array(32)))

async function digest(input){
  const sum=await crypto.subtle.digest('SHA-256',utf8.encode(input))
  return Array.from(new Uint8Array(sum),v=>v.toString(16).padStart(2,'0')).join('')
}

export async function connect(code,options={}){
  if(!/^[\w-]{43}$/.test(code)||encode(decode(code))!==code)throw failure('invalid')
  const subtle=crypto.subtle
  const seed=await subtle.importKey('raw',decode(code),'HKDF',false,['deriveBits','deriveKey'])
  const params=name=>({name:'HKDF',salt:label,hash:'SHA-256',info:utf8.encode(name)})
  const token=encode(new Uint8Array(await subtle.deriveBits(params('access'),seed,256)))
  const key=await subtle.deriveKey(params('encryption'),seed,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  const gcm=iv=>({name:'AES-GCM',iv,additionalData:label})
  let enabled=false,posted=''
  async function request(op,rev,box,feed){
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),22000)
    try{
      const res=await fetch(endpoint,{method:'POST',credentials:'omit',redirect:'error',
        cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal,
        headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({op,token,rev,box,feed})})
      if(!res.ok)throw failure(({404:'missing',409:'conflict',413:'large',429:'limit'})[res.status]||'offline')
      const result=await res.json()
      if(typeof result?.rev!=='string'||!result.rev)throw failure('invalid-response')
      enabled=result.publishing===true
      posted=result.posted||''
      return result
    }finally{clearTimeout(timer)}
  }
  return {
    async info(){
      // The public fingerprint can identify the room but cannot read or write it.
      const id=await digest(token)
      return {id,enabled,url:new URL('/publish?book='+id,endpoint).href}
    },
    async publish(rev,changes,project){
      // Publication adds or updates recipes by ID. Clearing local edits never
      // authorizes removing the public copy from the feed or repository.
      if(!enabled || !changes.length || !project)return
      const recipes=changes.map(project)
      const signature=await digest(JSON.stringify(recipes))
      if(posted===signature)return
      const ack=await request('publish',rev,undefined,{version:1,recipes})
      if(ack.posted!==signature)throw failure('not-published')
    },
    async read(rev=''){
      const result=await request('read',rev)
      if(!result.box && result.rev===rev)return {rev,data:null}
      try{
        if(typeof result.box!=='string'||result.box.length>maxBox)throw Error()
        const bytes=decode(result.box)
        const plain=await subtle.decrypt(gcm(bytes.subarray(0,12)),key,bytes.subarray(12))
        return {rev:result.rev,data:JSON.parse(new TextDecoder().decode(plain))}
      }catch{throw failure('damaged')}
    },
    async write(rev,data){
      if(!rev&&!options.create)throw failure('missing')
      const iv=crypto.getRandomValues(new Uint8Array(12))
      const plain=utf8.encode(JSON.stringify(data))
      if(plain.length+28>maxBox*0.75)throw failure('large')
      const sealed=await subtle.encrypt(gcm(iv),key,plain)
      const bytes=new Uint8Array(12+sealed.byteLength)
      bytes.set(iv)
      bytes.set(new Uint8Array(sealed),12)
      return (await request(rev?'write':'create',rev,encode(bytes))).rev
    }
  }
}
