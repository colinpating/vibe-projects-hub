import {household} from './household.js?v=8f7bbe4d'
import {icon as i} from './icons.js'
import {scaleLine, scaledIngredient} from './scale.js?v=5c9e3f76'
import {parseRecipe} from './parse.js'
const $ = (q, node=document) => node.querySelector(q)
const main = $('#main'), sheet = $('#sheet'), mast = $('#mast')
const escapeMap = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}
const esc = value => String(value ?? '').replace(/[&<>"']/g, c=>escapeMap[c])
const norm = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const storageKey = 'table-for-two:1'
const categories = ['Classics','Mix Ups','Desserts']
const filters = ['All dishes', ...categories]
const isHeading = line => /^#\s+\S/.test(line)
const hasRecipe = d => d?.ingredients?.some(line=>!isHeading(line)) || false
const slug = title => norm(title).replaceAll(' ','-')
const newId = () => crypto.randomUUID()
const getUrl = text => {
  try { const url=new URL(text); return /^https?:$/.test(url.protocol) ? url.href : '' } catch {return ''}
}
const niceTime = t=> t<60 ? `${t} min` : `${Math.floor(t/60)} hr`+(t%60 ? ` ${t%60} min` : '')
function makeModel(data) {
  const list = data.recipes.map(r=>({...r}))
  for(const collection of categories) {
    for (const title of data.ideas[collection]||[]) list.push({id:slug(title),title,collection})
  }
  return list
}
const clean = (s,n=120)=>typeof s==='string' ? s.trim().slice(0,n) : ''
function readRecipe(r, photoAllowed=false) {
  const lines = a => Array.isArray(a) ? a.slice(0,250).map(s=>clean(s,4000)).filter(Boolean) : []
  const num = v => Number.isFinite(v) && v>0 && v<=100000 ? v : null
  const recipe = {
    id: /^[\p{L}\p{N}-]{1,160}$/u.test(clean(r?.id,160)) ? clean(r.id,160) : newId(),
    title: clean(r?.title), collection: categories.includes(r?.collection) ? r.collection : 'Classics',
    minutes:num(r?.minutes), servings:num(r?.servings), estimated:!!r?.estimated,
    timingStep:Number.isInteger(r?.timingStep)?num(r.timingStep):null,
    ingredients:lines(r?.ingredients), steps:lines(r?.steps), source:getUrl(r?.source),
    extraSource:getUrl(r?.extraSource), extraCredit:clean(r?.extraCredit),
    credit:clean(r?.credit), note:clean(r?.note,4000),
    image: ['fish','stew','louie','curry','laloma',...Object.keys(dishPhotos)].includes(r?.image) ? r.image : ''
  }
  if (photoAllowed && typeof r?.photo==='string' && r.photo.length<550000 && /^data:image\/(?:jpeg|webp);base64,[a-z0-9+/=]+$/i.test(r.photo)) recipe.photo=r.photo
  if(!recipe.title || !hasRecipe(recipe)) throw Error('Incomplete recipe')
  return recipe
}
let data
const blank = ()=>({changes:[], hearts:[], groceries:[], cooking:{}})
try { data={...blank(),...JSON.parse(localStorage.getItem(storageKey))} } catch { data=blank() }
function save(next,upload=true){
  try {localStorage.setItem(storageKey,JSON.stringify(next))}
  catch { notify('Couldn’t save on this browser. Check free space or remove the photo.'); return false }
  data=next
  if(upload)changedHere()
  return true
}
let base=[], current=null, shared=null, batch=1, checked=new Set(), progress=new Set()
let page='', category=0, query='', lastChoice='', pendingPhoto='', editId='', wakeLock=null
let msgTimer
function notify(message){
  const el=sheet.open ? $('.feedback',sheet) : $('#status')
  $('#status').classList.remove('show')
  clearTimeout(msgTimer)
  el.textContent=message
  el.classList.add('show')
  msgTimer=setTimeout(()=>el.classList.remove('show'),3300)
}
const lalomaId='3077b2b7-bd12-427f-8235-a958c3c4c568'
// Identify unchanged fields from the first, line-wrapped share without storing a
// second copy of that recipe. FNV-1a over the serialized lines is a version tag.
function originalLines(lines,length,tag){
  const text=JSON.stringify(lines)
  if(text?.length!==length)return false
  let value=2166136261
  for(let k=0;k<text.length;k++)value=Math.imul(value^text.charCodeAt(k),16777619)
  return (value>>>0)===tag
}
function publishedVersion(r){
  if(r.id!==lalomaId || r.image==='laloma')return r
  const published=base.find(d=>d.id===r.id)
  if(!published)return r
  // Display the cleaned-up original without writing over either phone's edits.
  return {
    ...r,
    title:r.title==='Laloma Delight Recipe'?published.title:r.title,
    collection:r.collection==='Classics'?published.collection:r.collection,
    image:r.image||published.image,
    ingredients:originalLines(r.ingredients,329,0x7382160b)?published.ingredients:r.ingredients,
    steps:originalLines(r.steps,776,0x10b13f03)?published.steps:r.steps,
    credit:r.credit||(r.source?'':published.credit||''),
    note:r.note||published.note||''
  }
}
function catalog(){
  return [...data.changes.map(publishedVersion),...base.filter(d=>!data.changes.some(c=>c.id===d.id))]
}
const find=id=>catalog().find(r=>r.id===id)
function heart(d){
  const fav=data.hearts.includes(d.id)
  return `<button class="heart icon-btn ${fav?'liked':''}" data-do="heart" data-id="${esc(d.id)}" aria-pressed="${fav}" aria-label="${fav?'Remove from favorites':'Add to favorites'} · ${esc(d.title)}">${i('heart',21)}</button>`
}
function header(){
  const count=data.groceries.filter(g=>!g.checked).length
  mast.innerHTML=`<div class="head wrap">
    <a class="brand" href="#recipes"><img src="./assets/pot.svg" alt="">Table for Two</a>
    <nav aria-label="Cookbook">${[['recipes','book-open','Recipes'],['favorites','heart','Favorites'],['groceries','shopping-basket','Grocery list']].map(([id,icon,label])=>`<a href="#${id}" ${page===id?'aria-current="page"':''}>${i(icon,19)}${label}${id==='groceries' && count?`<span class="badge">${count}</span>`:''}</a>`).join('')}</nav>
    <div class="head-actions"><button id="sync" data-do="sync" data-state="${syncState}" title="Sync between phones">${i('link-2',19)}<span id="sync-name">${syncLabel()}</span></button>
    <button class="primary add" data-do="add" aria-label="Add recipe">${i('plus',20)}<span>Add recipe</span></button></div>
  </div>`
}
function modal(content, type='') {
  sheet.className=type
  sheet.innerHTML=`<button data-do="close" class="icon-btn close" aria-label="Close">${i('x')}</button>${content}<div class="feedback" role="status"></div>`
  if(!sheet.open) sheet.showModal()
  sheet.scrollTop=0
}
sheet.addEventListener('click', e=>{
  const r=sheet.getBoundingClientRect()
  if(e.target===sheet && !sheet.classList.contains('editor') && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)) sheet.close()
})
sheet.addEventListener('close',()=>{releaseWakeLock();sheet.innerHTML=''})
const dishPhotos = {
  'lamb': ['Pine_nut_%26_Rosemary_crusted_rack_of_lamb_(3542533355).jpg','Dennis Wong'],
  'sukiyaki': ['Sukiyaki_01.jpg','ajari'],
  'shoyu': ['Soy_Sauce_Chicken.jpg','Dennis Wong'],
  'steak': ['2019-10-04_%E2%80%93_45_Day_Dry_Aged_Reverse_Seared_Bone_In_Rib_Eye.jpg','Cayobo'],
  'yellow-curry': ['Thaiyellowcurry.jpg','yoppy'],
  'kofte': ['Izgara_k%C3%B6fte.jpg','E4024','by-sa/4.0','CC BY-SA 4.0']
}
// A phone or publisher with an older image list may send an empty image key.
// Keep the bundled artwork available without putting it in a private save.
let bundledImages=new Map()
const coverImage=r=>r.image || bundledImages.get(r.id)
function photoCredit(r){
  const image=coverImage(r)
  if(r.photo || !Object.hasOwn(dishPhotos,image)) return ''
  const [file,author,license='by/2.0',label='CC BY 2.0']=dishPhotos[image]
  return `<small class="photo-credit"><a href="https://commons.wikimedia.org/wiki/File:${file}">Photo by ${author}</a> · <a href="https://creativecommons.org/licenses/${license}/">${label}</a></small>`
}
function cover(r){
  const image=coverImage(r)
  if(r.photo || image) return `<img alt="" src="${r.photo || `./assets/${image}.webp`}">`
  return `<div class="no-photo">${i('cooking-pot',66)}<span>Table for Two</span></div>`
}
function meta(r){
  const count=r.ingredients.filter(line=>!isHeading(line)).length
  const timing=r.timingStep && !r.minutes ? r.steps[r.timingStep-1] : ''
  const time=r.minutes?(r.estimated?'~':'')+niceTime(r.minutes):timing
  return `<div class="meta${timing?' with-timing':''}">
    ${time?`<span>${i('clock',17)}${esc(time)}</span>`:''}
    <span>${i('carrot',17)}${count} ingredient${count===1?'':'s'}</span>
    ${r.steps.length?"":'<span>Ingredients only</span>'}
  </div>`
}
function card(r){
  return `<article class="card">
    <a href="#recipe/${encodeURIComponent(r.id)}">
      <div class="crop">${cover(r)}</div>
      <div class="title-line"><h2>${esc(r.title)}</h2></div>
      ${meta(r)}
    </a>${heart(r)}
  </article>`
}
function idea(r){
  return `<li>${heart(r)}<button data-do="fill" data-id="${esc(r.id)}" aria-label="Add recipe for ${esc(r.title)}">${esc(r.title)}${i('plus',18)}</button></li>`
}
function matched(){
  const terms=norm(query).split(' ')
  return catalog().filter(d=>(page!=='favorites'||data.hearts.includes(d.id)) &&
    terms.every(term=>norm([d.title,...(d.ingredients||[]),d.credit,d.extraCredit,d.note].join(' ')).includes(term)))
}
function subset(){return matched().filter(d=>!category || d.collection===filters[category])}
function libraryHash(){
  return '#'+page+(category?'?collection='+encodeURIComponent(filters[category]):'')
}
function setCategory(index){
  category=index
  const url=new URL(location.href)
  url.hash=libraryHash()
  history.replaceState(history.state,'',url.href)
}
function drawCards(){
  const all=matched(), dishes=subset(), ready=dishes.filter(hasRecipe), ideas=dishes.filter(d=>!hasRecipe(d))
  const group=categories.filter(c=>ideas.some(d=>d.collection===c))
  $('#controls').innerHTML=`<div class="filters" aria-label="Filter dishes">${filters.map((f,index)=>`<button data-do="filter" data-id="${index}" aria-pressed="${category===index}">${index?f:'<span>All<span class="dishes"> dishes</span></span>'} <span class="total">${index?all.filter(d=>d.collection===f).length:all.length}</span></button>`).join('')}</div>
    <button class="pick" aria-label="Pick for me" data-do="choose" ${dishes.length?'':'disabled'}>${i('dices',21)}Pick for me</button>`
  const none=page==='favorites' && !data.hearts.length
  $('#results').innerHTML=`${ready.length?`<div class="cards ${ready.length===1?'single':''}">${ready.map(card).join('')}</div>`:''}
    ${ideas.length?`<section class="idea-list ${ready.length?'divided':''}">
      <div class="idea-top"><h2>Dinner ideas</h2><span>Tap a dish to write down the recipe.</span></div>
      <div class="groups ${group.length===1?'one':''}">${group.map(c=>`<div><h3>${c}</h3><ul>${ideas.filter(d=>d.collection===c).map(idea).join('')}</ul></div>`).join('')}</div>
    </section>`:''}
    ${dishes.length?'':`<div class="empty">${i(none?'heart':'search',34)}<h2>${none?'Save your favorites':'No matching dishes'}</h2>
    <p>${none?'Tap the heart on any dish to keep it here.':'Try another name or ingredient.'}</p>
    ${none?'<a class="secondary" href="#recipes">Browse recipes</a>':'<button class="secondary" data-do="clear">Clear filters</button>'}</div>`}`
}
function library(){
  main.innerHTML=`<section class="hero">
    <img class="city sf" src="./assets/sf.webp" alt="">
    <div class="hero-center"><div class="byline">Colin &amp; Brittany’s</div>
    <h1>${page==='favorites'?'Favorites':'Cookbook'}</h1>
    <label class="search">${i('search',21)}<input type="search" aria-label="Search recipes or ingredients" placeholder="Search recipes or ingredients" value="${esc(query)}" autocomplete="off"></label></div>
    <img class="city hi" src="./assets/honolulu.webp" alt="">
  </section>
  <div id="controls"></div><div id="results"></div>`
  $('.search input').oninput=e=>{query=e.target.value;drawCards()}
  drawCards()
}
function choose(){
  const all=subset()
  if(!all.length)return
  const pool=all.length===1?all:all.filter(r=>r.id!==lastChoice)
  const d=pool[Math.floor(Math.random()*pool.length)]
  lastChoice=d.id
  modal(`<div class="picked">
    ${hasRecipe(d)?`<div class="crop">${cover(d)}</div>`:`<div class="illustrated">${i('dices',54)}</div>`}
    <em>How about…</em><h2 id="sheet-title">${esc(d.title)}</h2>
    <p>${d.collection}${hasRecipe(d)?(d.minutes?' · '+niceTime(d.minutes):''):' · Dinner idea'}</p>
    <div class="actions">${all.length>1?`<button class="secondary" data-do="choose">${i('dices')}Roll again</button>`:''}
    ${hasRecipe(d)?`<a class="primary" href="#recipe/${encodeURIComponent(d.id)}">View recipe</a>`:`<button class="primary" data-do="fill" data-id="${esc(d.id)}">Add recipe</button>`}</div>
  </div>`,'random')
}
const pct=()=> Number((batch*100).toFixed(2))
const multiplier=()=>`${Number(batch.toFixed(4))}×`
const options=[.5,1,1.5,2,3]
const quantity=line=>scaledIngredient(line,batch,current.id)
function cleanCooking(input, recipes=catalog()){
  if(!input || typeof input!=='object' || Array.isArray(input))return {}
  const result={}
  for(const r of recipes){
    if(!hasRecipe(r) || Object.hasOwn(result,r.id) || !Object.hasOwn(input,r.id))continue
    const saved=input[r.id]
    if(!saved || typeof saved!=='object' || Array.isArray(saved))continue
    const indexes=(values,lines,ingredients=false)=>{
      const keys=new Set(Array.isArray(values)?values.slice(0,250):[])
      return lines.flatMap((line,k)=>keys.has(k)&&(!ingredients||!isHeading(line))?[k]:[])
    }
    result[r.id]={
      batch:Number.isFinite(saved.batch)&&saved.batch>=.0001&&saved.batch<=100?saved.batch:1,
      checked:indexes(saved.checked,r.ingredients,true),
      progress:indexes(saved.progress,r.steps)
    }
  }
  return result
}
function restoreCooking(){
  if(!current || shared)return
  const state=cleanCooking(data.cooking,[current])[current.id]
  batch=state?.batch??1
  checked=new Set(state?.checked)
  progress=new Set(state?.progress)
}
function saveCooking(){
  const label=$('#cook-label')
  if(label)label.textContent=progress.size?'Resume cooking':'Start cooking'
  $('#reset-option').hidden=!checked.size&&!progress.size
  if(shared)return
  const state={batch,checked:[...checked].sort((a,b)=>a-b),progress:[...progress].sort((a,b)=>a-b)}
  save({...data,cooking:{...data.cooking,[current.id]:state}})
}
function withoutCooking(id){
  const cooking={...data.cooking}
  delete cooking[id]
  return cooking
}
function checklist(shopping=false){
  return current.ingredients.map((line,k)=>{
    if(isHeading(line))return `<li class="ingredient-group"><h3>${esc(line.slice(1).trim())}</h3></li>`
    const attrs=shopping?`name="item" value="${k}"`:`data-tick="${k}"`
    const tick=shopping?!checked.has(k):checked.has(k)
    return `<li><label><input type="checkbox" ${attrs} ${tick?'checked':''}><span>${esc(quantity(line))}</span></label></li>`
  }).join('')
}
function sourceCredit(url,label){
  if(!url)return label?`<p class="credit">${esc(label)}</p>`:''
  return `<a class="credit" href="${esc(url)}" rel="noopener noreferrer">${i('link',16)}${esc(label||new URL(url).hostname)}</a>`
}
function updateScale(){
  for(const btn of document.querySelectorAll('[data-do="batch"]')) btn.setAttribute('aria-pressed',Number(btn.dataset.id)===batch)
  $('#yield').textContent=current.servings?`${current.estimated?'About ':''}${Number((current.servings*batch).toFixed(2))} ${current.servings*batch===1?'serving':'servings'}`:`${multiplier()} batch`
  $('#ingredients').innerHTML=checklist()
  const url=new URL(location.href)
  url.hash=url.hash.split('?')[0]+(batch!==1?'?scale='+pct():'')
  history.replaceState(history.state,'',url.href)
  const equivalent=$('#equivalent')
  if(equivalent)equivalent.textContent=`Sugar in teaspoons · ${scaleLine('2 tsp',batch)}.`
}
function detail(){
  const r=current, local=data.changes.some(x=>x.id===r.id)
  main.innerHTML=`<div class="detail">
    <div class="bar">
      <a class="back" href="${libraryHash()}">${i('book-open',19)} ${page==='favorites'?'Favorites':category?filters[category]:'All recipes'}</a>
      <div class="actions">${!shared?heart(r):''}
      <button data-do="print" aria-label="Print recipe" class="icon-btn print">${i('printer')}</button>
      <button data-do="share" class="icon-btn" aria-label="Share recipe">${i('share')}</button>
      <button data-do="${shared?'import-recipe':'edit'}" class="secondary">${i(shared?'plus':'pencil',17)}${shared?'Save recipe':'Edit'}</button></div>
    </div>
    <div class="detail-head">
      <div><div class="crop">${cover(r)}</div>
      ${photoCredit(r)}</div>
      <div><div class="kicker">${esc(r.collection)}${shared?' · Shared recipe':local?(linked?' · Shared cookbook':' · On this device'):''}</div>
      <h1>${esc(r.title)}</h1>
      ${meta(r)}
      ${sourceCredit(r.source,r.credit)}
      ${sourceCredit(r.extraSource,r.extraCredit)}
      <div class="actions">
        ${r.steps.length?`<button class="primary" data-do="cook">${i('cooking-pot')}<span id="cook-label">${progress.size?'Resume cooking':'Start cooking'}</span></button>`:shared?'':'<button class="secondary" data-do="edit">Add cooking steps</button>'}
        <span id="reset-option" ${checked.size||progress.size?'':'hidden'}><button class="secondary" data-do="reset-progress">${i('rotate-ccw',16)}Reset progress</button></span>
      </div>
      </div>
    </div>
    <div class="columns">
      <section><div class="section-head"><h2>Ingredients</h2><span id="yield" aria-live="polite"></span></div>
      <div class="scale" role="group" aria-label="Scale ingredients">
        ${options.map(n=>`<button data-do="batch" data-id="${n}" aria-pressed="${batch===n}">${n===.5?'½':n===1.5?'1½':n}×</button>`).join('')}
        <label class="percent"><input id="percent" type="number" value="${pct()}" aria-label="Custom scale percentage" min="0.01" step=".01" max="10000" inputmode="decimal">%</label>
      </div>
      <div class="hint scale-note" id="scale-note">Pick a multiplier or enter a percentage.</div>
      <ul id="ingredients" class="checks"></ul>
      ${r.id==='panya-fish' && r.ingredients.includes('⅔ tbsp sugar')?'<p id="equivalent" class="hint"></p>':''}
      <button class="secondary grocery-add" data-do="shop">${i('shopping-basket')}Add to grocery list</button>
      </section>
      <section class="instructions"><h2>Method</h2>
      ${r.steps.length?`<ol>${r.steps.map((s,k)=>`<li><button data-do="step" data-id="${k}" aria-pressed="${progress.has(k)}"><span>${progress.has(k)?i('check',18):k+1}</span><span>${esc(s)}</span></button></li>`).join('')}</ol>`:`<p>The ingredients are here. The cooking steps haven’t been written down yet.</p>`}
      ${r.note?`<div class="note"><h3>Kitchen notes</h3><p>${esc(r.note)}</p></div>`:''}
      <p class="hint">Scaling changes ingredient amounts only. Check the timing as you cook.</p>
      </section>
    </div>
    ${local&&!shared?`<button class="remove" data-do="reset-recipe">${i('rotate-ccw',16)}${base.some(x=>x.id===r.id)?'Restore published version':linked?'Delete recipe':'Delete local recipe'}</button>`:''}
  </div>`
  updateScale()
  const field=$('#percent')
  field.onfocus=()=>field.select()
  field.oninput=()=>{
    const v=Number(field.value)
    const valid=Number.isFinite(v)&&v>=.01&&v<=10000 && field.validity.valid
    $('#scale-note').textContent=valid?'Pick a multiplier or enter a percentage.':'Enter 0.01% to 10,000% (up to two decimals).'
    if(valid){ batch=v/100;updateScale();saveCooking() }
  }
  field.onblur=()=>{field.value=pct();$('#scale-note').textContent='Pick a multiplier or enter a percentage.'}
}
function releaseWakeLock(){wakeLock?.release().catch(()=>{});wakeLock=null}
async function stayOn(){
  if(!navigator.wakeLock || wakeLock || !sheet.open || !sheet.classList.contains('cooking')) return
  try {
    const token=await navigator.wakeLock.request('screen')
    if (!sheet.open|| !sheet.classList.contains('cooking')) {token.release();return}
    wakeLock=token
    token.addEventListener('release',()=>{if(wakeLock===token)wakeLock=null})
  }catch {}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')stayOn()})
function refreshCookView(){
  if(!current?.steps.length){sheet.close();return}
  const first=current.steps.findIndex((_,k)=>!progress.has(k))
  const expanded=sheet.open && $('details',sheet)?.open
  const scroll=sheet.scrollTop
  cook(first<0?current.steps.length-1:first)
  if(expanded){
    $('details',sheet).open=true
    sheet.scrollTop=scroll
  }
}
function cook(n){
  const r=current
  if(n>=r.steps.length){
    sheet.close()
    progress.clear()
    checked.clear()
    saveCooking()
    detail()
    notify('All done. Enjoy!')
    return
  }
  modal(`<div class="kicker">${esc(r.title)} · ${multiplier()}</div>
    <h2 id="sheet-title">Step ${n+1} of ${r.steps.length}</h2>
    <progress value="${n+1}" max="${r.steps.length}"></progress>
    <p class="instruction">${esc(r.steps[n])}</p>
    <div class="actions">
      <button data-do="cook-step" data-id="${n-1}" class="secondary" ${n===0?'disabled':''}>Previous</button>
      <button data-do="cook-step" data-id="${n+1}" class="primary">${n===r.steps.length-1?'Finish':'Next step'}</button>
    </div>
    <details><summary>Ingredients · ${multiplier()}</summary><ul class="checks">${checklist()}</ul></details>`, 'cooking')
  stayOn()
}
function shop(){
  const items=current.ingredients.map(quantity)
  modal(`<h2 id="sheet-title">Add groceries</h2><p class="hint">${esc(current.title)} · ${multiplier()}</p>
  <div class="row"><button data-do="select-all">Select all</button><button data-do="select-none">Clear</button></div>
  <form id="shopping"><ul class="checks">${checklist(true)}</ul>
  <div class="actions sticky"><button class="primary">${i('shopping-basket')}Add selected</button></div></form>`, 'shopping')
  $('#shopping').onsubmit=e=>{
    e.preventDefault()
    const keys=new FormData(e.target).getAll('item')
    if(!keys.length){notify('Choose at least one ingredient.');return}
    const keep=data.groceries.filter(g=>g.recipe!==current.id)
    const added=keys.map(k=>({id:newId(),recipe:current.id,group:`${current.title} · ${multiplier()}`,text:items[k],checked:false}))
    if(save({...data,groceries:[...keep,...added]})){
      header()
      modal(`<h2 id="sheet-title">Groceries updated</h2>
        <p>${added.length} ${added.length===1?'item':'items'} for ${esc(current.title)} at ${multiplier()}.</p>
        <div class="actions"><button data-do="close" class="secondary">Keep cooking</button><a class="primary" href="#groceries">View list</a></div>`)
    }
  }
  const already=data.groceries.find(g=>g.recipe===current.id)
  if(already)$('#shopping .sticky').insertAdjacentHTML('afterbegin','<p class="hint">Replaces the previous list for this dish.</p>')
}
function clearGroceries(){
  // Keep items added on another phone or tab after this prompt opened.
  const items=new Set(data.groceries.map(g=>g.id))
  if(!items.size)return
  modal(`<h2 id="sheet-title">Clear the grocery list?</h2>
    <p>Remove ${items.size===1?'1 item':'all '+items.size+' items'} from ${linked?'the shared list on all paired devices':'this list'}?</p>
    <div class="actions"><button class="secondary" data-do="close">Cancel</button><button class="primary" id="confirm-clear">Clear all</button></div>`)
  $('#confirm-clear').onclick=()=>{
    const previous=data
    const groceries=data.groceries.filter(g=>!items.has(g.id))
    if(!save({...data,groceries}))return
    sheet.close()
    redraw(previous)
    notify(groceries.length?'New items kept':'Grocery list cleared')
  }
}
function groceriesPage(){
  const list=data.groceries, count=list.filter(x=>x.checked).length
  const groups=Array.from(new Set(list.map(g=>g.group)))
  main.innerHTML=`<section class="shopping-list"><div class="bar"><h1>Grocery list</h1>
    ${list.length?`<button class="secondary" data-do="share-list">${i('share',18)}Share</button>`:''}</div>
    <form id="extra"><input name="item" autocomplete="off" placeholder="Add an item" aria-label="New item" required maxlength="180"><button class="primary">${i('plus',18)}Add</button></form>
    ${list.length?`<div class="bar hint grocery-tools"><span>${count} of ${list.length} checked</span>
      <div><button data-do="clear-done" ${count?'':'disabled'}>Clear checked</button><button data-do="clear-all">Clear all</button></div>
    </div>
    ${groups.map(group=>`<h2>${esc(group)}</h2><ul class="checks">${list.filter(x=>x.group===group).map(x=>`<li><label><input type="checkbox" data-grocery="${x.id}" ${x.checked?'checked':''}><span>${esc(x.text)}</span></label><button class="icon-btn" aria-label="Remove ${esc(x.text)}" data-do="remove-item" data-id="${x.id}">${i('x',17)}</button></li>`).join('')}</ul>`).join('')}`:
    `<div class="empty">${i('shopping-basket',38)}<h2>Your list is empty</h2><p>Add ingredients from a recipe or type an item above.</p><a href="#recipes" class="secondary">Browse recipes</a></div>`}
  </section>`
  $('#extra').onsubmit=e=>{
    e.preventDefault()
    const text=$('input',e.target).value.trim()
    if(text&&save({...data,groceries:[...data.groceries,{text,id:newId(),group:'Other items',checked:false,recipe:''}]})){
      header();groceriesPage();$('#extra input').focus()
    }
  }
}
async function resizePhoto(file){
  const source=URL.createObjectURL(file)
  try {
    const picture=new Image()
    picture.src=source
    await picture.decode()
    const canvas=document.createElement('canvas')
    const ratio=Math.min(1,960/Math.max(picture.width,picture.height))
    canvas.width=Math.max(1,picture.width*ratio)
    canvas.height=Math.max(1,picture.height*ratio)
    canvas.getContext('2d').drawImage(picture,0,0,canvas.width,canvas.height)
    return canvas.toDataURL('image/jpeg',.76)
  }finally{URL.revokeObjectURL(source)}
}
function editor(r={}){
  editId=r.id||''
  pendingPhoto=r.photo||''
  const existing=hasRecipe(r)
  modal(`<h2 id="sheet-title">${existing?'Edit recipe':'Add a recipe'}</h2>
    <p class="hint">${linked?.publishing?.enabled?'Saving publishes the recipe, notes and source links to the public cookbook. Your photo stays private.':linked?'Changes will sync with your shared cookbook.':'Saved only here. Open Sync to share your cookbook between phones.'}</p>
    <details class="paste"><summary>${i('clipboard-paste',18)}Paste recipe text${editId?'':' or link'} ${i('chevron-down',16)}</summary>
      <textarea id="raw" aria-label="Paste recipe text${editId?'':' or link'}" rows="7" placeholder="Paste ${editId?'':'a Table for Two link or '}a title, ingredients and steps."></textarea>
      <button data-do="parse" class="secondary">${editId?'Fill in the form':'Review recipe'}</button>
    </details>
    <form id="editor">
      <label>Dish name<input name="title" placeholder="Recipe title" maxlength="120" required value="${esc(r.title)}"></label>
      <div class="fields"><label>Collection<select name="collection">${categories.map(c=>`<option ${c===(r.collection || filters[category])?'selected':''}>${c}</option>`).join('')}</select></label>
      <label>Minutes<input type="number" inputmode="numeric" min="1" max="9999" placeholder="Total" name="minutes" value="${r.minutes||''}"></label>
      <label>Servings<input type="number" inputmode="decimal" min=".25" step=".25" max="9999" placeholder="Yield" name="servings" value="${r.servings||''}"></label></div>
      <label>Ingredients <small>One per line, quantity first. Use # Sauce for a heading.</small><textarea rows="5" name="ingredients" required placeholder="1½ cups rice&#10;2 eggs&#10;Salt to taste">${esc(r.ingredients?.join('\n'))}</textarea></label>
      <label>Steps <small>One per line. You can add these later.</small><textarea rows="5" name="steps" placeholder="How do you make it?">${esc(r.steps?.join('\n'))}</textarea></label>
      <label>Kitchen notes<textarea name="note" maxlength="4000" rows="2" placeholder="Swaps, serving suggestions, things to remember…">${esc(r.note)}</textarea></label>
      <label>Source link<input type="url" name="source" value="${esc(r.source)}" placeholder="https://" pattern="https?://.+" maxlength="3000"></label>
      <label>Second source (optional)<input type="url" name="extraSource" value="${esc(r.extraSource)}" placeholder="https://" pattern="https?://.+" maxlength="3000"></label>
      <div class="photo-row"><label class="secondary">${i('camera',18)}${r.photo||coverImage(r)?'Change':'Add'} photo<input type="file" id="photo" accept="image/*" class="hidden-input"></label><span id="photo-name" class="hint">${r.photo?'Photo attached':'Optional'}</span></div>
      <div class="actions sticky"><button type="button" class="secondary" data-do="close">Cancel</button><button class="primary" id="save">Save recipe</button></div>
    </form>`,'editor')
  const form=$('#editor')
  $('#photo').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    const btn=$('#save'),message=$('#photo-name')
    btn.disabled=true
    try{
      const photo=await resizePhoto(file)
      if(photo.length>550000)throw Error()
      if(form.isConnected){pendingPhoto=photo;message.textContent='Photo attached'}
    }catch{message.textContent='Try a smaller JPEG or PNG.'}
    finally{btn.disabled=false}
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const fields=Object.fromEntries(new FormData(form))
    const title=fields.title.trim()
    const lines=(s,steps=false)=>s.split(/\r?\n/).map(line=>line.trim().replace(/^[•*-]\s+/,'').replace(steps?/^\d+[.)]\s+/:/^$/,'')).filter(Boolean)
    const ingredients=lines(fields.ingredients), steps=lines(fields.steps,true)
    if(!title||!hasRecipe({ingredients})){notify('Add a title and at least one ingredient.');return}
    if(ingredients.length>250||steps.length>250||[...ingredients,...steps].some(s=>s.length>4000)){notify('Use up to 250 lines per section and 4,000 characters per line.');return}
    const match=catalog().find(d=>norm(d.title)===norm(title)&&d.id!==editId)
    if(match && (hasRecipe(match)||editId)){notify('That dish already exists. Edit it or give this version a different name.');return}
    const timingStep=r.timingStep ? steps.indexOf(r.steps[r.timingStep-1])+1 || (steps.length===r.steps.length?r.timingStep:null) : null
    const recipe=readRecipe({...fields,id:editId||match?.id||newId(),title,ingredients,steps,minutes:Number(fields.minutes),servings:Number(fields.servings),
      timingStep,
      collection:match?.collection||fields.collection,photo:pendingPhoto,image:r.image,credit:r.source===fields.source?r.credit:'',
      extraCredit:r.extraSource===fields.extraSource?r.extraCredit:'',
      estimated:r.estimated&&Number(fields.minutes)===r.minutes},true)
    saveRecipe(recipe)
  }
}
function sameInstructions(recipe){
  const before=find(recipe.id)
  return ['ingredients','steps'].every(key=>JSON.stringify(before?.[key])===JSON.stringify(recipe[key]))
}
function saveRecipe(recipe){
  const cooking=sameInstructions(recipe)?{...data.cooking}:withoutCooking(recipe.id)
  if(recipe===shared)cooking[recipe.id]={batch,checked:[],progress:[]}
  if(!save({...data,cooking,changes:[recipe,...data.changes.filter(x=>x.id!==recipe.id)]}))return
  sheet.close()
  query='';category=0
  const dest='#recipe/'+encodeURIComponent(recipe.id)
  if(location.hash===dest)route()
  else location.hash=dest
  notify(linked?'Recipe saved':'Saved on this device')
}
function parse(){
  const raw=$('#raw').value.trim()
  if(/^https?:\/\/\S+$/i.test(raw)){
    if(editId)return notify('Use Add recipe to open a shared link.')
    try {
      const link=new URL(raw), home=new URL('./',location.href)
      if(link.origin!==home.origin || ![home.pathname,home.pathname+'index.html'].includes(link.pathname))throw Error()
      const match=link.hash.match(/^#(shared|recipe)\/([^/?]+)(?:\?.*)?$/)
      if(!match || !hasRecipe(match[1]==='shared'?unpack(match[2]):find(decodeURIComponent(match[2]))))throw Error()
      sheet.close()
      if(location.hash===link.hash)route()
      else location.hash=link.hash
    }catch{notify('Paste a valid Table for Two link or the full recipe text.')}
    return
  }
  const draft=parseRecipe(raw)
  if(!draft.ingredients.length){notify('Paste the recipe text, including the ingredient list.');return}
  const f=$('#editor').elements
  for(const [key,value] of Object.entries(draft)){
    if(!value || !value.length && Array.isArray(value)) continue
    if(key==='title'&&f.title.value.trim())continue
    f[key].value=Array.isArray(value)?value.join('\n'):value
  }
  $('.paste').open=false
  notify('Review the ingredients and steps before saving.')
}
function pack(obj){
  const bytes=new TextEncoder().encode(JSON.stringify(obj))
  let binary=''
  for(const b of bytes)binary+=String.fromCharCode(b)
  return btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
function unpack(str){
  if(!str||str.length>70000) throw Error()
  const bytes=Uint8Array.from(atob(str.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
  return readRecipe(JSON.parse(new TextDecoder().decode(bytes)))
}
function shareUrl(r){
  if(!shared&&!data.changes.some(c=>c.id===r.id))return `${location.href.split('#')[0]}#recipe/${encodeURIComponent(r.id)}?scale=${pct()}`
  const {photo,...recipe}=r
  const payload=pack(recipe)
  if(payload.length>7500)return ''
  return `${location.href.split('#')[0]}#shared/${payload}?scale=${pct()}`
}
async function send(text,title,url=''){
  const contents=url?{title,url}:{title,text}
  if(navigator.share) {
    try {await navigator.share(contents);return} catch(e){if(e.name==='AbortError')return}
  }
  try {await navigator.clipboard.writeText(url||text);notify(url?'Recipe link copied':'Copied to clipboard')}
  catch {
    modal(`<h2 id="sheet-title">${esc(title)}</h2><textarea readonly rows="8">${esc(url||text)}</textarea>`)
    $('textarea',sheet).select()
  }
}
function shareRecipe(){
  const r=current, url=shareUrl(r)
  const lines=r.ingredients.map(line=>isHeading(line)?'\n'+line.slice(1).trim():quantity(line))
  const text=[r.title+' · '+multiplier(),...lines,'',...r.steps.map((t,k)=>(k+1)+'. '+t),r.note||'',r.source||'',r.extraSource||''].join('\n').trim()
  modal(`<h2 id="sheet-title">Share recipe</h2>
    <p>${esc(r.title)} · ${multiplier()}</p>
    <p class="hint">${url.includes('#shared/')?'Anyone with the link can save a copy. In the Home Screen app, paste it under Add recipe.':url?'The link opens at this batch size.':'This recipe is too long for a link. Share the text instead.'} ${r.photo?'The link leaves out your photo.':''}</p>
    <div class="actions"><button class="secondary" id="astext">Share text</button>${url?`<button class="primary" id="aslink">${i('link')}Share link</button>`:''}</div>`)
  $('#astext').onclick=()=>send(text,r.title)
  if(url)$('#aslink').onclick=()=>send('',r.title,url)
}
let installPrompt
function setupApp(){
  const button=$('#install')
  button.hidden=navigator.standalone || window.matchMedia('(display-mode: standalone)').matches
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault()
    installPrompt=event
  })
  window.addEventListener('appinstalled',()=>{button.hidden=true})
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
      .then(()=>navigator.serviceWorker.ready)
      .then(registration=>{
        if(registration.scope===new URL('./',location.href).href)$('#offline').hidden=false
      })
      .catch(()=>{/* The online cookbook still works without offline storage. */})
  }
}
async function installApp(){
  if(installPrompt){
    const prompt=installPrompt
    installPrompt=null
    try{await prompt.prompt();return}catch{}
  }
  modal(`<h2 id="sheet-title">Add Table for Two</h2>
    <p>On iPhone, open this page in Safari. Tap <b>Share</b>, then <b>Add to Home Screen</b>. Leave <b>Open as Web App</b> on if shown, then tap <b>Add</b>.</p>
    <p>On Android, open the Chrome menu and choose <b>Add to Home screen</b> or <b>Install app</b>.</p>
    <p class="hint">Open the pot icon online once. Look for “Ready offline” at the bottom of the cookbook.</p>
    <p class="hint">Already saved recipes here? On iPhone, download a backup here first, then restore it in the Home Screen app.</p>
    <div class="actions"><button class="secondary" data-do="data">Backup &amp; restore</button><button class="primary" data-do="close">Done</button></div>`)
}
// Only the cookbook content syncs. Navigation, open forms and credentials stay here.
let kitchen, linked=null, syncing=false, syncTimer, lastSync=0, syncMessage='', syncState='off'
const pairingChange='table-for-two:link-change'
function readSnapshot(raw){
  const validId=id=>typeof id==='string' && /^[\p{L}\p{N}-]{1,160}$/u.test(id) && id!=='prototype' && !Object.hasOwn(Object.prototype,id)
  if(!Array.isArray(raw?.changes)||!Array.isArray(raw.hearts)||!Array.isArray(raw.groceries)||
      !raw.hearts.every(validId)||![...raw.changes,...raw.groceries].every(r=>validId(r?.id)))throw Error()
  const changes=raw.changes.map(r=>readRecipe(r,true))
  const groceries=raw.groceries.map(g=>({
    id:g.id,text:clean(g.text,4100),group:clean(g.group,180)||'Other items',
    checked:!!g.checked,recipe:clean(g.recipe,160)
  }))
  return {changes,hearts:raw.hearts,groceries,cooking:cleanCooking(raw.cooking,[...changes,...base])}
}
function redraw(previous){
  header()
  if(shared)return
  if(current){
    const id=current.id, updated=find(id)
    if(!hasRecipe(updated)){location.hash='recipes';return}
    const changed=JSON.stringify(current)!==JSON.stringify(updated) ||
        JSON.stringify(previous.cooking?.[id])!==JSON.stringify(data.cooking?.[id])
    if(changed || previous.hearts.includes(id)!==data.hearts.includes(id)){
      current=updated
      if(changed)restoreCooking()
      document.title=current.title+' · Table for Two'
      detail()
      if(changed && sheet.open && sheet.classList.contains('cooking'))refreshCookView()
    }
  }else if(page==='groceries'){
    const field=$('#extra input'), value=field?.value, focus=field===document.activeElement
    groceriesPage()
    if(value)$('#extra input').value=value
    if(focus)$('#extra input').focus({preventScroll:true})
  }else drawCards()
}
function syncBlocked(){
  return (sheet.open && !sheet.classList.contains('cooking') && !sheet.classList.contains('pairing')) ||
    document.activeElement?.id==='percent'
}
function syncError(error){
  return ({
    invalid:'That code looks incomplete. Copy the full code from the other phone.',
    missing:'No cookbook found for this code. Copy it again from the other phone.',
    conflict:'Another edit just arrived. Trying again shortly.',
    storage:'Storage is full or unavailable. Download a backup and check free space.',
    large:'This cookbook is too large to sync. Back it up before reducing photo sizes.',
    damaged:'Couldn’t verify the shared cookbook. Your local copy is unchanged.',
    limit:'The sync service has reached its storage limit.',
    linked:'This browser is already paired. Reopen Sync to see its status.'
  })[error?.code]||'Couldn’t reach the cookbook. Check your connection and try again.'
}
function syncLabel(){return syncState==='warning'?'Retry':linked?(syncState==='waiting'?'Syncing':'Synced'):'Sync'}
function paintSync(){
  const el=$('#sync')
  if(el?.dataset){
    el.dataset.state=syncState
    el.title=syncMessage||'Sync between phones'
    $('#sync-name').textContent=syncLabel()
  }
  const label=$('#sync-info')
  if(label)label.textContent=syncMessage
  const publisher=$('#publisher')
  if(publisher && linked?.publishing){
    const {id,enabled,url}=linked.publishing
    publisher.innerHTML=`<a rel="noreferrer" href="${esc(url)}">${enabled?'Auto-publish is on':'Auto-publish'}${i('link',16)}</a>
      <p class="hint">${enabled?'Recipe text and notes are public. GitHub checks for updates hourly.':'Connect this cookbook once to publish recipes and notes to GitHub.'} Cookbook <b>${esc(id.slice(0,8))}</b>.</p>`
  }
  for(const button of document.querySelectorAll('[data-sync]'))button.disabled=syncing
}
function statusSync(state,message){
  syncState=state;syncMessage=message
  paintSync()
}
function scheduleSync(ms=12000){
  clearTimeout(syncTimer)
  if(linked && (!document.hidden || ms===0))syncTimer=setTimeout(syncNow,ms)
}
function changedHere(){
  if(!linked)return
  statusSync('waiting','Saved here. Waiting to sync…')
  scheduleSync(500)
}
async function syncNow(){
  if(!linked || syncing)return
  if(syncBlocked()){scheduleSync(3000);return}
  syncing=true
  let next=12000
  if(syncState!=='ok')statusSync('waiting','Syncing changes…')
  try{
    linked=await kitchen.sync()
    if(!linked){statusSync('off','');return}
    if(JSON.stringify(data)!==JSON.stringify(linked.base)){
      next=500
      statusSync('waiting','Saved here. Waiting to sync…')
    }else{
      if(linked.publicationPending){
        next=30000
        statusSync('warning','Private sync is complete. Public updates are waiting to retry.')
        return
      }
      lastSync=Date.now()
      statusSync('ok','Last synced at '+new Date(lastSync).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+'.')
    }
  }catch(e){
    if(e.code==='busy')next=3000
    else{
      next=30000
      statusSync('warning',navigator.onLine===false?'Offline. Changes are saved here and will sync when you reconnect.':syncError(e))
    }
  }finally{
    syncing=false;paintSync();scheduleSync(next)
  }
}
async function loadPair(){
  try{
    linked=await kitchen.load()||null
    if(linked){statusSync('waiting','Checking for changes…');scheduleSync(0)}
    else statusSync('off','')
  }catch{statusSync('warning',syncError({code:'storage'}))}
}
function setupHousehold(){
  kitchen=household({
    get:()=>data,
    validate:readSnapshot,
    // Rebuild from our allowlist. The default reader deliberately drops photo data.
    publicRecipe:r=>readRecipe(publishedVersion(r)),
    paused:syncBlocked,
    apply:next=>{
      const previous=data
      if(!save(next,false))return false
      redraw(previous)
      return true
    }
  })
  loadPair()
  window.addEventListener('online',()=>scheduleSync(0))
  window.addEventListener('pageshow',()=>scheduleSync(0))
  document.addEventListener('visibilitychange',()=>{
    if(!linked)return
    if(!document.hidden || syncState==='waiting')scheduleSync(0)
    else clearTimeout(syncTimer)
  })
}
function syncPanel(){
  if(!linked){
    modal(`<h2 id="sheet-title">Sync your cookbook</h2>
      <p>Pair your phones once to share recipes, photos, favorites, groceries, batch sizes and cooking progress.</p>
      <div class="pair-choices">
        <button data-sync class="primary" data-do="create-code">${i('link-2',19)}Create a code</button>
        <button data-sync class="secondary" data-do="join-code">Join with a code</button>
      </div>
      <p class="hint">Create a code on one phone only. Joining combines both cookbooks. If you’ve edited the same dish differently, we’ll keep both versions.</p>
      <p class="hint">Your phones encrypt the cookbook before sharing it. Anyone with the code can read and change it. When auto-publish is on, saved recipes and notes become public.</p>
      <p id="sync-info" role="status" class="hint"></p>`,'pairing')
  }else{
    modal(`<h2 id="sheet-title">Shared cookbook</h2>
      <p id="sync-info" role="status" class="hint"></p>
      <p>On the other phone, open <b>Sync</b>, tap <b>Join with a code</b> and paste this phone’s code.</p>
      <div class="pair-choices">
        <button class="primary" data-do="copy-code">${i('copy',18)}Copy code</button>
        <button class="secondary" data-sync data-do="sync-now">${i('rotate-ccw',18)}Sync now</button>
      </div>
      <div id="publisher"></div>
      <details class="code"><summary>Show private code</summary><input id="pair-secret" aria-label="Private code" autocomplete="off" readonly></details>
      <p class="hint">Save this code somewhere private. Anyone with it can read and edit your cookbook. It’s separate from your backup.</p>
      <div class="pair-footer"><button data-do="data">Backup &amp; restore</button><button data-sync data-do="unlink">Disconnect</button></div>`,'pairing')
    $('.code').ontoggle=e=>{if(e.target.isConnected && linked)$('#pair-secret').value=e.target.open?linked.code:''}
  }
  paintSync()
}
function showJoin(){
  modal(`<h2 id="sheet-title">Join a cookbook</h2>
    <p>Paste the code from the other phone to combine your recipes, photos, favorites, groceries and cooking progress. If the owner enabled auto-publishing, your saved recipes and notes will be public.</p>
    <form id="pair-form">
      <input aria-label="Pairing code" id="pair-input" type="text" placeholder="Paste private code" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" maxlength="90" required>
      <p id="sync-info" class="hint" role="status"></p>
      <div class="actions"><button class="secondary" type="button" data-do="sync">Back</button><button class="primary" data-sync>Join cookbook</button></div>
    </form>`,'pairing')
  $('#pair-form').onsubmit=e=>{e.preventDefault();pairPhones($('#pair-input').value.trim())}
}
function announcePair(){
  try{localStorage.setItem(pairingChange,newId())}catch{}
}
async function pairPhones(code){
  if(syncing || linked)return
  syncing=true
  statusSync('waiting',code?'Combining cookbooks…':'Creating a private code…')
  try{
    linked=await kitchen.pair(code)
    announcePair()
    header()
    if(current&&!shared)detail()
    statusSync('waiting',code?'Sending changes…':'Code ready. Pair the other phone with this code.')
    if(sheet.open && sheet.classList.contains('pairing'))syncPanel()
    else notify('Cookbook connected. Open Sync to see your code.')
    scheduleSync(0)
  }catch(e){
    statusSync('off',syncError(e))
  }finally{syncing=false;paintSync()}
}
async function copyCode(){
  if(!linked)return
  try{await navigator.clipboard.writeText(linked.code);notify('Code copied. Send it privately.')}
  catch{$('.code').open=true;$('#pair-secret').value=linked.code;$('#pair-secret').select()}
}
function unlink(){
  modal(`<h2 id="sheet-title">Disconnect this phone?</h2>
    <p>This copy will keep all saved dishes and lists. Changes will stop syncing. Other devices and the shared copy will stay connected.</p>
    <p class="hint">Save your code before disconnecting. You’ll need it to rejoin.</p>
    <div class="actions"><button class="secondary" data-do="sync">Cancel</button><button class="primary" data-sync data-do="unlink-confirm">Disconnect</button></div>`,'pairing')
}
async function disconnectPhone(){
  if(syncing)return
  clearTimeout(syncTimer)
  syncing=true;paintSync()
  try{
    await kitchen.disconnect()
    linked=null;announcePair();statusSync('off','');sheet.close()
    header()
    if(current&&!shared)detail()
    notify('Disconnected. Your recipes are still here.')
  }catch{notify('Couldn’t disconnect. Try again.')}
  finally{syncing=false;paintSync();scheduleSync()}
}

function manage(){
  modal(`<h2 id="sheet-title">Backup &amp; restore</h2><p>${linked?`Your paired devices share recipes, photos, favorites, groceries and cooking progress. Restored changes will sync too.${linked?.publishing?.enabled?' Restored recipes and notes will be public.':''}`:'Recipes, photos, favorites, groceries and cooking progress stay here until you pair this device.'} Your pairing code is never included in a backup.</p>
    <p>Download a backup here, then choose Restore in the other app or browser. On iPhone, Safari and the Home Screen app have separate storage.</p>
    <div class="actions"><button class="primary" id="backup">${i('download')}Download</button><label class="secondary">${i('upload')}Restore<input class="hidden-input" type="file" id="restore" accept=".json,application/json"></label></div>
    <p class="hint">Restoring adds recipes and favorites. You’ll review any matching dishes before replacing them.</p>`)
  $('#backup').onclick=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify({format:'table-for-two-v1',...data},null,2)],{type:'application/json'}))
    const a=document.createElement('a')
    a.download='table-for-two.json'
    a.href=url;a.click()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
  }
  $('#restore').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    try{
      if(file.size>12000000)throw Error()
      const parsed=JSON.parse(await file.text())
      if(parsed.format!=='table-for-two-v1'||!Array.isArray(parsed.hearts))throw Error()
      const entries=parsed.changes.map(r=>readRecipe(r,true))
      const clashes=data.changes.filter(c=>entries.some(d=>d.id===c.id))
      const changes=[...entries,...data.changes.filter(c=>!clashes.includes(c))]
      const hearts=[...new Set([...data.hearts,...parsed.hearts.filter(h=>[...base,...changes].some(r=>r.id===h))])]
      const restored=cleanCooking(parsed.cooking,[...changes,...base])
      const cooking=cleanCooking(data.cooking,[...changes,...base])
      for(const r of entries)if(!sameInstructions(r))delete cooking[r.id]
      Object.assign(cooking,restored)
      const groceries=[...data.groceries]
      for(const g of parsed.groceries){
        if(clean(g.text,4000)&&!groceries.some(l=>l.group===g.group&&l.text===g.text))groceries.push({id:newId(),text:clean(g.text,4000),group:clean(g.group,160)||'Other items',checked:!!g.checked,recipe:clean(g.recipe,160)})
      }
      modal(`<h2 id="sheet-title">Restore this backup?</h2>
        <p>${entries.length} saved recipes and ${groceries.length-data.groceries.length} new grocery items. Favorites will be combined.</p>
        ${Object.keys(restored).length?'<p>Saved batch sizes and cooking progress will replace matching entries.</p>':''}
        ${clashes.length?`<p>Replace these local versions? ${esc(clashes.map(c=>c.title).join(', '))}</p>`:''}
        <div class="actions"><button class="secondary" data-do="close">Cancel</button><button id="apply" class="primary">Restore backup</button></div>`)
      $('#apply').onclick=()=>{
        if(save({changes,hearts,groceries,cooking})){sheet.close();route(false);notify('Backup restored')}
      }
    }catch{notify('Choose a Table for Two JSON backup.')}
  }
}
function route(useLinkScale=true){
  sheet.close()
  const [path,params]=location.hash.slice(1).split('?')
  const [view,id]=path.split('/')
  checked.clear(); progress.clear()
  batch=1
  current=null;shared=null
  if(['recipe','shared'].includes(view)){
    const value=Number(new URLSearchParams(params).get('scale'))
    try{
      if(view==='shared'){shared=publishedVersion(unpack(id));current=shared}
      else current=find(decodeURIComponent(id))
    }catch{current=null}
    if(!hasRecipe(current)){notify('This recipe link is unavailable.');current=null}
    restoreCooking()
    if((shared||useLinkScale)&&value>=.01&&value<=10000)batch=value/100
  }
  const nextPage=current?(page==='favorites'?'favorites':'recipes'):['groceries','favorites'].includes(view)?view:'recipes'
  if(page!==nextPage){category=0;query=''}
  page=nextPage
  if(view==='recipes'||view==='favorites'){
    category=Math.max(0,filters.indexOf(new URLSearchParams(params).get('collection')))
  }
  header()
  if(current)detail()
  else if(page==='groceries')groceriesPage()
  else library()
  document.title=`${current?.title || (page==='groceries'?'Grocery list':page==='favorites'?'Favorites':'Our Cookbook')} · Table for Two`
  window.scrollTo(0,0)
}
function resetRecipe(){
  const old=base.find(d=>d.id===current.id)
  const message=old?'Remove your changes?':'Delete this recipe?'
  const notice=linked?.publishing?.enabled?' Any version already published stays public on the web and GitHub.':''
  modal(`<h2 id="sheet-title">${message}</h2><p>${esc(current.title)} ${old?'will return to its published version.':linked?'will be removed from the shared cookbook.':'will be removed from this device.'}${old&&linked?' This affects both phones.':''}${notice}</p><div class="actions"><button class="secondary" data-do="close">Cancel</button><button id="yes" class="primary">${old?'Restore':'Delete'}</button></div>`)
  $('#yes').onclick=()=>{
    if(save({...data,changes:data.changes.filter(x=>x.id!==current.id),hearts:data.hearts.filter(id=>old||id!==current.id),cooking:withoutCooking(current.id)})){
      if(hasRecipe(old))route(false)
      else location.hash='recipes'
    }
  }
}
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-do]')
  if(!button)return
  const {do:action,id}=button.dataset
  switch(action){
    case 'add':editor();break
    case 'fill':editor(find(id));break
    case 'edit':editor(current);break
    case 'close':sheet.close();break
    case 'filter':setCategory(Number(id));drawCards();break
    case 'clear':setCategory(0);query='';library();break
    case 'choose':choose();break
    case 'heart':{
      const hearts=data.hearts.includes(id)?data.hearts.filter(n=>n!==id):[...data.hearts,id]
      if(save({...data,hearts})){
        if(page==='favorites'&&!current)drawCards()
        else button.outerHTML=heart(find(id))
      }
      break
    }
    case 'batch':batch=Number(id);$('#percent').value=pct();updateScale();saveCooking();break
    case 'reset-progress':{
      checked.clear();progress.clear()
      saveCooking();detail()
      break
    }
    case 'step':{
      const key=Number(id)
      if(progress.has(key))progress.delete(key);else progress.add(key)
      button.setAttribute('aria-pressed',progress.has(key))
      button.firstElementChild.innerHTML=progress.has(key)?i('check',18):key+1
      saveCooking()
      break
    }
    case 'cook':refreshCookView();break
    case 'cook-step':{
      const n=Number(id)
      if(n>=current.steps.length){cook(n);break}
      // Keep independently checked steps when advancing or going back.
      const first=current.steps.findIndex((_,k)=>!progress.has(k))
      if(first<0 || n<first)progress.delete(n)
      else progress.add(n-1)
      saveCooking()
      detail()
      refreshCookView()
      break
    }
    case 'print':window.print();break
    case 'share':shareRecipe();break
    case 'shop':shop();break
    case 'select-all':case 'select-none':
      sheet.querySelectorAll('input[name="item"]').forEach(c=>c.checked=action==='select-all');break
    case 'clear-all':clearGroceries();break
    case 'clear-done':case 'remove-item':{
      const groceries=data.groceries.filter(g=>action==='clear-done'?!g.checked:g.id!==id)
      if(save({...data,groceries})){header();groceriesPage()}
      break
    }
    case 'share-list':{
      const groups=Array.from(new Set(data.groceries.map(g=>g.group)))
      send(groups.map(group=>[group,...data.groceries.filter(g=>g.group===group).map(g=>(g.checked?'☑ ':'☐ ')+g.text)].join('\n')).join('\n\n'),'Grocery list')
      break
    }
    case 'parse':parse();break
    case 'import-recipe':{
      if(find(shared.id)){
        modal(`<h2 id="sheet-title">Save this version?</h2><p>This will replace ${esc(find(shared.id).title)} ${linked?'in the shared cookbook':'on this device'}.</p><div class="actions"><button class="secondary" data-do="close">Cancel</button><button class="primary" data-do="replace">Save version</button></div>`)
      }else saveRecipe(shared)
      break
    }
    case 'replace':saveRecipe(shared);break
    case 'reset-recipe':resetRecipe();break
    case 'sync':syncPanel();break
    case 'join-code':showJoin();break
    case 'create-code':pairPhones();break
    case 'copy-code':copyCode();break
    case 'sync-now':syncNow();break
    case 'unlink':unlink();break
    case 'unlink-confirm':disconnectPhone();break
    case 'data':manage();break
    case 'install':installApp();break
  }
})
document.addEventListener('change',e=>{
  const {tick,grocery}=e.target.dataset
  if(tick!==undefined) {
    if(e.target.checked)checked.add(Number(tick));else checked.delete(Number(tick))
    document.querySelectorAll(`[data-tick="${tick}"]`).forEach(el=>el.checked=e.target.checked)
    saveCooking()
  }
  if(grocery){
    if(save({...data,groceries:data.groceries.map(g=>g.id===grocery?{...g,checked:e.target.checked}:g)})){
      header();groceriesPage()
    }
  }
})
// Pin an offline copy of the public recipe list without touching private saves.
async function publicEdits(){
  const url='https://table-for-two-pantry-sync.cpdodger.chatgpt.site/v1/recipes'
  const backup='https://raw.githubusercontent.com/colinpating/Recipes/main/published.json'
  const cache=await globalThis.caches?.open('table-for-two-public-v1').catch(()=>null)
  for(const source of [url,backup,'offline']){
    try{
      const res=source==='offline'?await cache?.match(url):await fetch(source,{
        signal:AbortSignal.timeout(2300),cache:'no-store',referrerPolicy:'no-referrer',credentials:'omit'
      })
      if(!res?.ok)continue
      const feed=await res.json()
      if(feed?.version!==1||!Array.isArray(feed.recipes))continue
      const entries=feed.recipes.map(r=>readRecipe(r))
      if(cache && source!=='offline')await cache.put(url,Response.json(feed)).catch(()=>{})
      return entries
    }catch{}
  }
  return []
}
async function init(){
  setupApp()
  try{
    const [res,edits]=await Promise.all([fetch('./book.json?v=074b06f6',{cache:'no-cache'}),publicEdits()])
    if(!res.ok)throw Error()
    const published=makeModel(await res.json())
    bundledImages=new Map(published.filter(r=>r.image).map(r=>[r.id,r.image]))
    base=[...new Map([...published,...edits].map(dish=>[dish.id,dish])).values()]
    route()
    setupHousehold()
    window.addEventListener('hashchange',route)
    window.addEventListener('storage',e=>{
      if(e.key===pairingChange){sheet.close();loadPair();return}
      if(e.key!==storageKey || !e.newValue)return
      const previous=data
      try{data=readSnapshot(JSON.parse(e.newValue))}catch{return}
      redraw(previous)
    })
  }catch(e){
    console.error(e)
    main.innerHTML='<div class="empty"><h2>Couldn’t open the cookbook</h2><p>Check your connection and try again.</p><a class="primary" href="./">Try again</a></div>'
  }
}
init()
