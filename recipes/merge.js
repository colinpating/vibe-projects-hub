// A common snapshot lets each phone distinguish an offline edit from stale data.
export function emptyState(){
  return {changes:[], hearts:[], groceries:[], cooking:{}}
}

const safeId=id=>typeof id==='string' && /^[\p{L}\p{N}-]{1,160}$/u.test(id) &&
  id!=='prototype' && !Object.hasOwn(Object.prototype,id)

function same(a,b){
  if(a===b)return true
  if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b))return false
  const keys=Object.keys(a)
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && same(a[k],b[k]))
}

// New checks from either phone count. Previously checked items may be cleared
// by either phone without a stale check on the other phone bringing them back.
function flags(before,local,remote){
  const old=new Set(before), here=new Set(local), there=new Set(remote)
  return [...new Set([...there,...here])].filter(x=>!old.has(x) || (here.has(x) && there.has(x)))
}

function records(before,local,remote,conflict){
  const byId=rows=>new Map((rows||[]).filter(r=>safeId(r?.id)).map(r=>[r.id,r]))
  const old=byId(before), here=byId(local), there=byId(remote), result=new Map()
  for(const id of new Set([...there.keys(),...here.keys()])){
    const a=old.get(id), b=here.get(id), c=there.get(id)
    let row
    if(same(b,a) || same(b,c))row=c
    else if(same(c,a))row=b
    else row=conflict(a,b,c)
    if(row)result.set(id,row)
  }
  return result
}

function addCopy(rows,recipe){
  // Reuse a matching copy if a write succeeded but its acknowledgement was lost.
  for(let n=1; ;n++){
    const number=n===1?'':'-'+n
    const label=n===1?' (conflict copy)':' (conflict copy '+n+')'
    const suffix='-conflict'+number
    const id=recipe.id.slice(0,160-suffix.length).replace(/[\uD800-\uDBFF]$/,'')+suffix
    const title=recipe.title.slice(0,120-label.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd()+label
    const copy={...recipe,id,title}
    if(same(rows.get(id),copy))return
    if(!rows.has(id)){rows.set(id,copy);return}
  }
}

function recipes(before,local,remote){
  const copies=[]
  const rows=records(before,local,remote,(_,here,there)=>{
    // If an edit races a deletion, keep the edited recipe. A text-only import
    // of the same dish should also keep the photo from the other phone.
    if(!here || !there)return here || there
    if(!here.photo && same({...here,photo:there.photo},there))return there
    if(!there.photo && same({...there,photo:here.photo},here))return here
    copies.push(here)
    return there
  })
  for(const recipe of copies)addCopy(rows,recipe)
  return [...rows.values()]
}

function cooking(before={},local={},remote={}){
  const result={}
  for(const id of new Set([...Object.keys(remote),...Object.keys(local)])){
    if(!safeId(id))continue
    const a=before[id], b=local[id], c=remote[id]
    // Removing the entry on a recipe edit invalidates the old step indices.
    if(a && (!b || !c))continue
    if(!b || !c){result[id]=b || c;continue}
    result[id]={
      batch:b.batch!==(a?.batch??1)?b.batch:c.batch,
      checked:flags(a?.checked,b.checked,c.checked),
      progress:flags(a?.progress,b.progress,c.progress)
    }
  }
  return result
}

export function mergeState(base,local,remote){
  const groceries=records(base.groceries,local.groceries,remote.groceries,(old,here,there)=>{
    // Clearing the list takes priority over a concurrent check.
    if(!here || !there)return
    return {...there,checked:here.checked!==old?.checked?here.checked:there.checked}
  })
  return {
    changes:recipes(base.changes,local.changes,remote.changes),
    hearts:flags(base.hearts,local.hearts,remote.hearts).filter(safeId),
    groceries:[...groceries.values()],
    cooking:cooking(base.cooking,local.cooking,remote.cooking)
  }
}
