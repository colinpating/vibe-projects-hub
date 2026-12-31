'use strict';
const $=sel=>document.querySelector(sel);
const main=$('#main'),sheet=$('#sheet');
const icons={
  workout:'M6 5v14M3 8v8m15-11v14m3-11v8M6 12h12M1 12h2m18 0h2',
  history:'M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v5l3 2',
  progress:'M3 3v18h18M7 15l4-5 4 2 6-8m-5 0h5v5',
  settings:'M3 7h5m4 0h9M3 17h10m4 0h4M8 5h4v4H8zm5 10h4v4h-4z',
  saved:'M20 12a8 8 0 1 1-6-8m-6 7 4 4L21 5',
  check:'M4 12l5 5L20 6',close:'M5 5l14 14M19 5 5 19',
  next:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',up:'M5 15l7-7 7 7',
  back:'M19 12H4l7-7m-7 7 7 7',play:'M7 4l13 8-13 8z',
  calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  edit:'M4 16 17 3l4 4-13 13-5 1zM14 6l4 4',
  plus:'M12 4v16M4 12h16',import:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  timer:'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M9 2h6M12 14l3-4m2-3 2-2',
  guide:'M3 4q6-2 9 1 3-3 9-1v15q-5-2-9 1-3-3-9-1zM12 5v15',
  swap:'M4 8h16l-4-4M20 16H4l4 4',more:'M4 12h1m6 0h1m6 0h1',
  note:'M5 3h14v13l-5 5H5zM14 21v-5h5M8 8h8M8 12h5',
  trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'
};
const ico=k=>'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>';
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const dateText=(d,year=false)=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',...(year?{year:'numeric'}:{weekday:'short'})});
const clock=ms=>pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60);
const uid=()=>'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const key='liftbook:v1', picKey=key+':pictures';
const clone=x=>JSON.parse(JSON.stringify(x));
let db=emptyLog(),pictures={},raw=null,blocked=false,stale=false;
function warning(message){$('#warning').hidden=false;$('#warning').textContent=message;}
try{
  raw=localStorage.getItem(key);
  if(raw){db=validate(JSON.parse(raw));prepareDraft(db);}
  localStorage.setItem(key+':test','ok');localStorage.removeItem(key+':test');
}catch(e){blocked=true;warning('Storage is unavailable or an earlier save could not be read. Export before closing this page.');}
if(!blocked)try{
  const photos=localStorage.getItem(picKey);
  if(photos)pictures=validate({...db,photos:JSON.parse(photos)}).photos;
}catch(e){warning('Could not read the optional pictures. Your log is available with the built-in illustrations.');}
function save(){
  if(stale||blocked)return;
  try {
    if(localStorage.getItem(key)!==raw){conflict();return;}
    const next=JSON.stringify(db);
    localStorage.setItem(key,next);raw=next;
  }catch(e){blocked=true;warning('Storage is full or unavailable. Export your log before leaving.');statusText();}
}
function conflict(){
  stale=true;warning('This log changed in another tab. Reload before continuing. Unsaved changes here can be exported from Settings.');statusText();
}
window.addEventListener('storage',e=>{if((e.key===key||e.key===null)&&e.newValue!==raw)conflict();});
const def=id=>movements[id]||db.custom[id];
const weightLabel=(w,id)=>{
  const unit=def(id).unit;
  if(w==='')return 'No weight';
  if(Number(w)===0){
    if(unit==='cable')return 'Cable only';
    if(unit==='body')return 'Body weight';
    if(unit==='bar')return 'Bar only';
    if(unit==='side')return 'Unloaded';
  }
  return w+' '+(unit==='stack'?'lb':units[unit]);
};
function performance(id,s){return weightLabel(s.w,id)+(s.r?' × '+s.r:' · reps unknown');}
function summarySets(r){return r.sets.filter(s=>s.done).map(s=>performance(r.id,s)).join('  /  ');}
const completed=s=>s.items.flatMap(r=>r.sets.filter(x=>x.done&&x.r)).length;
const total=items=>items.reduce((a,x)=>a+(x.sets?.length||x.n),0);
const choice=()=>db.draft?.day||(sorted(db.sessions)[0]?.day==='A'?'B':'A');
let day=choice(),tab='workout',when=db.draft?.date||today(),expanded=-1,review=null,planDay=day;
let selected=sorted(db.sessions)[0]?.items[0]?.id||'hack',restUntil=0,toastId,baseTime=Date.now();
const session=()=>review||db.draft;
const working=()=>session()?.items||db.plan[day];
const activeDay=()=>session()?.day||day;
function statusText(){
  $('#status').innerHTML=ico(stale||blocked?'note':'saved')+(stale?'Reload tab':blocked?'Unsaved':'On device');
}
function flash(msg){
  const t=$('#toast');t.textContent=msg;clearTimeout(toastId);toastId=setTimeout(()=>t.textContent='',2450);
}
function modal(title,html){
  sheet.innerHTML='<div class="between dialoghead"><h2 id="title">'+esc(title)+'</h2><button class="icon" aria-label="Close" data-do="close">'+ico('close')+'</button></div><div class="flow content">'+html+'<p class="error" role="alert" id="err" hidden></p></div>';
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;
}
function error(text){$('#err').textContent=text;$('#err').hidden=false;}
const button=(a,text,cls='secondary',data='')=>'<button type="button" class="'+cls+'" data-do="'+a+'" '+data+'>'+text+'</button>';
const idx=i=>' data-i="'+i+'" ';
const icoBtn=(act,ic,label,data='')=>button(act,ico(ic),'icon','aria-label="'+esc(label)+'" '+data);
const actBar=(title,action,label)=>'<div class="between"><h2>'+title+'</h2>'+button(action,label,'link')+'</div>';
function dayPicker(value,act){
  return '<div class="seg">'+['A','B'].map(d=>button(act,'Day '+d+' · '+(d==='A'?'Mon':'Thu'),value===d?'on':'','data-day="'+d+'" aria-pressed="'+(d===value)+'"')).join('')+'</div>';
}
function go(next){
  if(sheet.open)sheet.close();
  if(next!=='workout')review=null;
  expanded=-1;tab=next;render();window.scrollTo(0,0);
}
function render(){
  statusText();
  $('#nav').innerHTML=['workout','history','progress','settings'].map((n,i)=>button(n,ico(n)+['Workout','History','Progress','Settings'][i],tab===n?'on':'',tab===n?'aria-current="page"':'')).join('');
  if(tab==='workout')main.innerHTML=workout();
  if(tab==='history')main.innerHTML=historyPage();
  if(tab==='progress')main.innerHTML=progressPage();
  if(tab==='settings')main.innerHTML=settingsPage();
  tick();
}
function hero(){
  const s=session(), n=s?completed(s):0, all=total(working()), d=activeDay();
  return '<div class="hero"><div class="between">'+button('date',ico('calendar')+dateText(s?.date||when,true)+ico('down'),'date')+
   (s&&!review?'<span class="line eyebrow">'+ico('timer')+'<b id="duration">00:00</b></span>':'<span class="eyebrow">'+(review?'Editing history':'60 min')+'</span>')+
   '</div><div class="between heroLine"><div><h1>Full body '+d+'</h1><div class="sub">'+working().length+' exercises · '+all+' sets</div></div>'+
   '<div class="ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" stroke="#ffffff25" stroke-width="7" fill="none"/><circle cx="50" cy="50" r="45" pathLength="100" stroke="#adf4c6" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="'+(100*n/all)+' 100"/></svg><strong>'+n+'<span>/'+all+'</span></strong><div class="eyebrow">Sets</div></div></div>'+
   button(s?'finish':'start',ico(s?'check':'play')+(review?'Save changes':s?'Finish workout':'Start workout'),'primary fill')+'</div>';
}
function workout(){
  const s=session();
  const reminder=review?'Use the checks to select the sets to keep. Changes save when you tap Save changes.':'Alternate the A and B exercises in each pair. Aim to finish with two clean reps left.';
  const sidebar=!s?dayPicker(day,'choose'):button(review?'cancelEdit':'sessionMenu',ico(review?'back':'more')+(review?'Cancel changes':'Session options'),'lite fill');
  return '<div class="grid"><aside class="flow">'+sidebar+hero()+
   (!s&&!db.sessions.length?button('import',ico('import')+'<span class="grow">Import starter or backup<small>Bring your previous weights into this browser</small></span>'+ico('next'),'import fill'):'')+
   '<div class="mini desktop"><h3>'+(review?'Edit saved session':'Session guide')+'</h3><p class="sub">'+reminder+'</p>'+button('timing','See timing & rest','link')+'</div></aside>'+
   '<section><div class="between exerciseHead"><h2>Exercises</h2>'+(s?button('timing',ico('timer')+'Timing','link'):button('plan',ico('edit')+'Edit routine','link'))+'</div>'+
   '<div class="list">'+working().map(card).join('')+'</div>'+
   (s?'<div class="flow" style="margin-top:16px">'+button('addLive',ico('plus')+'Add exercise','lite fill')+'<label>Workout notes<textarea id="sessionNote" maxlength="3000" placeholder="What felt good? What would you change?">'+esc(s.note)+'</textarea></label>'+button('finish',review?'Save changes':'Finish workout','primary fill')+'</div>':
   '<div class="between footline">'+button('timing',ico('timer')+'Session guide','link')+button('import','Import log','link')+'</div>')+'</section></div>';
}
function previousFor(r){
  const s=session();
  return previous(db,r.id,s?.date||when,s?.key);
}
function card(r,i){
  const d=def(r.id),open=expanded===i,done=r.sets?.filter(v=>v.done&&v.r).length||0;
  const last=previousFor(r),lead=last?.sets[0],trial=db.targets[r.id];
  const info=lead?'Last '+performance(r.id,lead):trial!==undefined?'Start '+weightLabel(trial,r.id):d.muscles;
  const target=r.n+' × '+r.lo+'–'+r.hi;
  return '<article class="card '+(open?'open':'')+'" id="lift'+i+'"><button type="button" class="summary" aria-expanded="'+open+'" data-do="expand" '+idx(i)+'>'+
  '<span class="thumb">'+pose(r.id==='inclstack'?'incline':r.id)+'</span><span class="grow"><span class="name"><span class="tag">'+esc(r.tag)+'</span>'+esc(d.name)+'</span><span class="sub"><b>'+target+'</b> · '+esc(info)+'</span>'+
  (db.reminders[r.id]&&!open?'<span class="noteDot">Form reminder</span>':'')+'</span>'+
  (done?'<span class="complete">'+(done===r.sets.length?ico('check'):done+'/'+r.sets.length)+'</span>':'')+ico(open?'up':'down')+'</button>'+
  (open?panel(r,i,last):'')+'</article>';
}
function setInputs(r,i,j,shared=false){
  const x=r.sets[j];
  const unit=def(r.id).unit;
  const attr=idx(i)+'data-j="'+j+'" '+(shared?'data-shared="true" ':'');
  const scope=shared?' for unlogged sets':' for set '+(j+1);
  const field=(type,val,caption,amount)=>'<div class="step">'+button('step','−','',attr+'data-field="'+type+'" data-delta="-'+amount+'" aria-label="Decrease '+caption+'"')+
   '<input inputmode="'+(type==='w'?'decimal':'numeric')+'" autocomplete="off" aria-label="'+esc(caption)+scope+'" maxlength="'+(type==='w'?8:3)+'" data-field="'+type+'" '+attr+'value="'+esc(val)+'" placeholder="–">'+
   button('step','+','',attr+'data-field="'+type+'" data-delta="'+amount+'" aria-label="Increase '+caption+'"')+'</div>';
  return field('w',x.w,'Weight',unit==='hand'||unit==='bar'?2.5:5)+field('r',x.r,'Reps',1);
}
function setRow(r,i,x,j){
  const attr=idx(i)+'data-j="'+j+'" ';
  return '<div class="setgrid '+(x.done?'checked':'')+'"><strong>'+(j+1)+'</strong>'+
    setInputs(r,i,j)+
    button('check',ico('check'),'check',attr+'aria-label="Complete set '+(j+1)+'" aria-pressed="'+x.done+'"')+'</div>'+
    (x.loadOnly&&!x.r?'<p class="sub missing">Weight logged · reps unrecorded</p>':'');
}
function entryControls(r,i){
  const pending=r.sets.filter(x=>!x.done).length;
  const shared=!review&&pending>0&&!r.individual&&matchingPending(r);
  const labels='<span>'+esc(units[def(r.id).unit])+'</span><span>Reps</span>';
  const mode=(!review&&pending>0&&r.sets.length>1)?
    '<div class="seg modes">'+button('shared',pending===r.sets.length?'Same for all':'Remaining sets',shared?'on':'',idx(i)+'aria-pressed="'+shared+'"')+
    button('individual','Per set',shared?'':'on',idx(i)+'aria-pressed="'+(!shared)+'"')+'</div>':'';
  if(!shared)return mode+'<div class="setgrid labels"><span>Set</span>'+labels+'<span>Done</span></div>'+
    r.sets.map((x,j)=>setRow(r,i,x,j)).join('');
  const j=r.sets.findIndex(x=>!x.done);
  const logLabel=pending===r.sets.length?'Log all '+pending+' sets':'Log '+pending+' remaining';
  const logged=pending===r.sets.length?'':'<div class="logged break">Logged · '+esc(summarySets(r))+'</div>';
  return mode+logged+'<div class="setgrid together labels">'+labels+'</div>'+
    '<div class="setgrid together">'+setInputs(r,i,j,true)+'</div>'+
    '<div class="quickActions">'+(pending>1?button('logAll',ico('check')+logLabel,'primary grow',idx(i)):'')+
    button('logOne',pending>1?'Log 1 set':ico('check')+'Log set',pending>1?'secondary':'primary grow',idx(i))+'</div>';
}
function panel(r,i,last){
  const d=def(r.id),s=session(),tip=db.reminders[r.id];
  const lastText=last?'<div class="last">Last · '+dateText(last.date,true)+'<br>'+esc(summarySets({id:r.id,sets:last.sets}))+(last.note?'<br>'+esc(last.note):'')+'</div>':'';
  const info='<div class="tools">'+button('form',ico('guide')+'Form','',idx(i))+
  (d.swaps.length?button('swap',ico('swap')+'Swap','',idx(i)):'')+
  button('notes',ico('note')+(r.note?'Notes •':'Notes'),'',idx(i))+'</div>';
  let body='';
  if(!s){
    body='<p class="sub">'+esc(d.cues[0]||d.muscles)+'</p>'+lastText+
      button('start','Start here '+ico('next'),'primary fill',idx(i)+'style="margin-top:10px"');
  }else{
    body=lastText+(review?'<p class="sub">Edit the numbers directly. Keep sets checked to save them.</p>':'')+entryControls(r,i)+
     (d.unit==='bar'?'<p class="sub" id="totalWeight">'+barNote(r)+'</p>':'')+
     (['side','cable'].includes(d.unit)?'<p class="sub">'+(d.unit==='cable'?'Use 0 for cable only. Log after both arms.':'Exclude the machine. Use 0 when unloaded.')+'</p>':'')+
     '<div class="rowbtn">'+button('addSet','+ Set','',idx(i))+
     (r.sets.length>1?button('removeSet','− Set','',idx(i)):'')+
     (i<working().length-1?button('expand','Next '+ico('next'),'',idx(i+1)+'style="margin-left:auto"'):'')+'</div>'+
     (r.note?'<p class="sub break">'+esc(r.note)+'</p>':'');
  }
  return '<div class="panel">'+info+(tip?'<p class="hint">'+esc(tip)+'</p>':'')+body+'</div>';
}
function barNote(r){
  if(!review&&!r.individual&&r.sets.some(s=>!s.done)&&matchingPending(r)){
    const value=r.sets.find(s=>!s.done).w;
    return db.prefs.bar+' lb bar · '+(weightOK(value)?(2*Number(value)+db.prefs.bar)+' lb total':'Enter plates per side');
  }
  return db.prefs.bar+' lb bar · Totals '+r.sets.map(s=>weightOK(s.w)?(2*Number(s.w)+db.prefs.bar)+' lb':'–').join(' / ');
}
function sessionOverview(s){
  return '<p class="sub">'+dateText(s.date,true)+' · '+completed(s)+' completed sets'+(s.duration?' · '+clock(s.duration):'')+'</p>'+
  s.items.filter(r=>r.sets.some(v=>v.done)).map(r=>'<div class="movement"><h3>'+esc(def(r.id).name)+'</h3><p class="sub">'+esc(summarySets(r))+'</p>'+(r.note?'<p class="break">'+esc(r.note)+'</p>':'')+'</div>').join('')+(s.note?'<p class="break">'+esc(s.note)+'</p>':'');
}
function historyPage(){
  return '<section class="narrow flow"><div class="between"><h1>History</h1>'+button('export',ico('import')+'Backup','link')+'</div><p class="sub">Tap a session to view or correct your sets. Weight-only entries are saved separately from completed sets.</p>'+
  (db.draft?button('workout',ico('timer')+'Resume full body '+db.draft.day,'primary fill'):'')+
  (db.sessions.length?sorted(db.sessions).map(s=>{
    const names=s.items.filter(r=>r.sets.some(x=>x.done)).map(r=>def(r.id).name);
    const pending=s.items.flatMap(r=>r.sets.filter(x=>x.done&&!x.r)).length;
    return button('view','<span class="grow"><span class="eyebrow">'+dateText(s.date,true)+'</span><h3>Full body '+s.day+'</h3><small>'+completed(s)+' sets'+(pending?' · '+pending+' weight only':'')+' · '+esc(names.slice(0,2).join(', '))+(names.length>2?' + '+(names.length-2):'')+'</small></span>'+ico('next'),'historyItem','data-key="'+s.key+'"');
  }).join(''):'<div class="mini flow"><h3>Your log starts here</h3><p class="sub">Finish a workout to save it here or bring in an existing log.</p>'+button('workout','Go to workout','primary')+button('import','Import starter or backup')+'</div>')+'</section>';
}
function historyFor(id){
  return sorted(db.sessions).flatMap(s=>s.items.filter(r=>r.id===id&&r.sets.some(x=>x.done)).map(r=>{
    const sets=r.sets.filter(x=>x.done);
    const best=[...sets].sort((a,b)=>Number(b.w)-Number(a.w)||Number(b.r)-Number(a.r))[0];
    return {s,r,best};
  }));
}
function graph(entries){
  const points=entries.slice(0,12).reverse(), loads=points.map(x=>Number(x.best.w));
  if(loads.length<2)return '<p class="sub">A trend will appear after a second session with this lift.</p>';
  const top=Math.max(...loads), low=Math.min(...loads),diff=Math.max((top-low)*1.25,2);
  const base=Math.max(0,low-diff*.12);
  const xy=loads.map((n,i)=>[42+294*i/(loads.length-1),140-(n-base)*112/diff]);
  const path=xy.map(([x,y])=>x+','+y).join(' ');
  return '<svg class="chart" role="img" aria-label="Top weight by workout, oldest to newest in pounds: '+loads.join(', ')+'" viewBox="0 0 360 175">'+
    [0,.5,1].map(q=>'<text x="32" y="'+(144-112*q)+'" text-anchor="end">'+Number((base+diff*q).toFixed(1))+'</text><path stroke="#daebe2" d="M42 '+(140-q*112)+'H340"/>').join('')+
    '<polygon fill="#ddf6e4" opacity=".75" points="42,140 '+path+' 336,140"/><polyline fill="none" points="'+path+'" stroke="#16674f" stroke-width="3" stroke-linejoin="round"/>'+
    xy.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="4.5" fill="#14664d" stroke="white" stroke-width="2"/>').join('')+
    '<text x="42" y="163">'+points[0].s.date.slice(5)+'</text><text x="336" y="163" text-anchor="end">'+points.at(-1).s.date.slice(5)+'</text></svg>';
}
function allIds(){return [...Object.keys(movements),...Object.keys(db.custom)];}
function progressPage(){
  if(!own(movements,selected)&&!own(db.custom,selected))selected='hack';
  const rows=historyFor(selected),counted=rows.filter(v=>v.r.sets.some(x=>x.done&&x.r));
  const stats=rows.length?'<div class="stats"><div class="mini"><div class="eyebrow">Last top set</div><strong>'+esc(performance(selected,rows[0].best))+'</strong><small>'+dateText(rows[0].s.date,true)+'</small></div>'+
    '<div class="mini"><div class="eyebrow">Sessions</div><strong>'+rows.length+'</strong><small>'+counted.length+' with reps</small></div></div>':'';
  return '<section class="narrow flow"><h1>Progress</h1><label>Exercise<select id="filter">'+allIds().sort((a,b)=>historyFor(b).length-historyFor(a).length||def(a).name.localeCompare(def(b).name)).map(id=>'<option value="'+id+'" '+(selected===id?'selected':'')+'>'+esc(def(id).name)+'</option>').join('')+'</select></label>'+
    stats+'<div class="mini flow"><div class="between"><h3>Heaviest weight</h3><span class="sub">'+esc(units[def(selected).unit])+'</span></div>'+graph(rows)+'<p class="sub">Up to 12 sessions. Compare the same equipment and check reps below.</p></div>'+
    (rows.length?rows.map(({s,r})=>button('view','<span class="grow">'+dateText(s.date,true)+'<small>'+esc(summarySets(r))+'</small>'+(r.note?'<small class="break">'+esc(r.note)+'</small>':'')+'</span>'+ico('next'),'historyItem','data-key="'+s.key+'"')).join(''):'<p class="sub">No saved sets for this exercise yet.</p>')+'</section>';
}
function settingsPage(){
  return '<section class="narrow flow"><h1>Settings</h1><div class="mini flow"><h3>Workout</h3>'+button('plan',ico('edit')+'Edit routines')+
    '<label class="between">Start rest timer after each set<input type="checkbox" id="timer" '+(db.prefs.timer?'checked':'')+'></label>'+
    button('bar','Bar weight · '+db.prefs.bar+' lb','lite')+
    button('fallback','Default weight · '+(db.prefs.fallback??'10')+' lb','lite')+
    '<p class="sub">Each lift starts with the first set you logged last time. New lifts use their starting weight, then the default if none is set.</p></div>'+
    '<div class="mini flow"><h3>Backups & transfers</h3><p class="sub">Your log is stored in this browser. There is no account or automatic sync. Clearing site data or switching devices can lose it. Save a backup to Files regularly.</p>'+
    button('export',ico('import')+'Save full backup','primary')+button('import','Import starter or backup')+button('csv','Export sets as CSV','lite')+
    '<p class="sub">Backups include your plans, history, notes and any active session. Keep them somewhere private. CSV is for spreadsheets only.</p></div>'+
    '<div class="mini flow"><h3>On your phone</h3><p class="sub">On iPhone, use Safari’s Share menu and Add to Home Screen. Open the new icon before importing so you keep logging in the same place. Load once online for offline access.</p>'+
    '<p class="sub">Liftbook sends no workout entries to a server. Site storage is shared with other pages at this web origin. Use a personal browser profile.</p></div></section>';
}
function renderPlan(){
  const p=db.plan[planDay];
  const rows=p.map((r,i)=>'<div class="editor">'+button('editRow',esc(r.tag)+' &nbsp; '+esc(def(r.id).name)+'<small>'+r.n+' × '+r.lo+'–'+r.hi+' · Rest '+r.rest+' sec</small>','grow',idx(i))+
    icoBtn('moveUp','up','Move up',idx(i)+(i===0?'disabled':''))+icoBtn('moveDown','down','Move down',idx(i)+(i===p.length-1?'disabled':''))+'</div>').join('');
  main.innerHTML='<section class="narrow flow"><div class="between"><h1>Edit routine</h1>'+button('workout','Done','primary')+'</div>'+dayPicker(planDay,'choosePlan')+
    '<p class="sub">Tap to edit, or move with the arrows. Changes apply to future workouts. A and B after a number mark an alternating pair.</p>'+rows+
    button('addPlan',ico('plus')+'Add exercise','secondary fill')+'</section>';
}
const options=(ids,value)=>ids.map(id=>'<option value="'+id+'" '+(value===id?'selected':'')+'>'+esc(def(id).name)+'</option>').join('');
function numeric(id,label,v,min,max,step=1){
  return '<label>'+label+'<input id="'+id+'" type="number" inputmode="'+(step===1?'numeric':'decimal')+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(v)+'"></label>';
}
function num(id,optional=false){
  const el=$('#'+id);if(optional&&el.value===''&&!el.validity.badInput)return null;
  if(!el.checkValidity()||el.value==='')throw Error('Check '+el.parentElement.textContent.toLowerCase()+' ('+el.min+'–'+el.max+').');
  return el.valueAsNumber;
}
function editRow(i,live=false){
  const plan=live?session().items:db.plan[planDay];
  const r=plan[i]||{id:'',n:3,lo:8,hi:12,rest:90,tag:String(plan.length+1)};
  const ids=allIds().filter(id=>!plan.some((t,j)=>i!==j&&t.id===id));
  modal(plan[i]?'Edit exercise':'Add exercise',
    '<label>Movement<select id="chooseMove">'+options(ids,r.id)+'<option value="custom">Create new exercise…</option></select></label>'+
    '<div class="flow" id="customFields" hidden><label>Exercise name<input id="newName" maxlength="55"></label><label>Weight entry<select id="unit">'+Object.keys(units).map(u=>'<option value="'+u+'">'+({bar:'Plates per side + bar',side:'Plates per side',cable:'Extra cable weight',body:'Extra body weight'}[u]||units[u])+'</option>').join('')+'</select></label></div>'+
    '<div class="line spread"><label>Slot<input maxlength="8" id="tag" value="'+esc(r.tag)+'"></label>'+numeric('sets','Sets',r.n,1,20)+numeric('restSec','Rest (s)',r.rest,0,600)+'</div>'+
    '<div class="line spread">'+numeric('low','Min reps',r.lo,1,999)+numeric('high','Max reps',r.hi,1,999)+'</div>'+
    numeric('startWeight','Starting weight (lb)',db.targets[r.id]??'',0,9999,.001)+
    '<p class="sub" id="seedHelp"></p>'+button('saveRow','Save exercise','primary',idx(i)+'data-live="'+Number(live)+'"')+
    (plan[i]?button('dropRow','Remove from routine','danger',idx(i)+(plan.length===1?'disabled':'')):''));
  movementChanged();
}
function movementChanged(){
  const id=$('#chooseMove').value;
  $('#customFields').hidden=id!=='custom';
  $('#startWeight').value=db.targets[id]??'';
  $('#seedHelp').textContent=(id==='custom'?'':units[def(id).unit]+'. ')+'The first set from your latest workout takes priority over a starting weight.';
}
function saveRow(i,live){
  try{
    let id=$('#chooseMove').value;
    const tag=$('#tag').value.trim(),lo=num('low'),hi=num('high'),n=num('sets'),rest=num('restSec'),weight=num('startWeight',true);
    if(!tag||lo>hi)throw Error('Enter a slot and a valid rep range.');
    const plan=live?session().items:db.plan[planDay];
    if(i>=40)throw Error('The limit is 40 exercises per day.');
    if(id==='custom'){
      const name=$('#newName').value.trim(); if(!name)throw Error('Enter the exercise name.');
      id=uid();db.custom[id]={name,unit:$('#unit').value,muscles:'Custom',cues:[],swaps:[]};
    }
    if(weight===null)delete db.targets[id];else db.targets[id]=String(weight);
    const spec={id,tag,lo,hi,n,rest};
    plan[i]=live?fillRow(db,spec,session().date):spec;
    sheet.close();save();
    if(live)focusRow(i);else renderPlan();
  }catch(e){error(e.message);}
}
function showForm(i){
  const r=working()[i],d=def(r.id),pic=pictures[r.id];
  modal(d.name,'<div class="guide">'+(pic?'<img alt="Exercise positions" src="'+pic+'">':pose(r.id==='inclstack'?'incline':r.id))+'</div>'+
    '<p class="eyebrow">'+esc(d.muscles)+' · '+r.n+' × '+r.lo+'–'+r.hi+' · '+r.rest+'s rest</p>'+
    (d.cues.length?'<ol>'+d.cues.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ol>':'<p>Use Notes to record your own cues.</p>')+
    (d.demo?'<a class="btn lite" rel="noreferrer" href="'+d.demo+'">Technique guide ↗</a>':'')+
    button('notes','Edit reminder','secondary',idx(i))+button('close','Back to workout','primary'));
}
function showNotes(i){
  const r=working()[i];
  modal(def(r.id).name,
    '<label>Reminder for next time<textarea id="rem" maxlength="3000" placeholder="Seat position, setup, cues…">'+esc(db.reminders[r.id])+'</textarea></label>'+
    (session()?'<label>Note for this workout<textarea id="lognote" maxlength="3000" placeholder="How did the sets feel?">'+esc(r.note)+'</textarea></label>':'')+
    button('saveNotes','Save notes','primary',idx(i)));
}
function swapMenu(i){
  const row=working()[i],d=def(row.id);
  const available=d.swaps.filter(id=>!working().some(r=>r.id===id));
  modal('Swap exercise','<p class="sub">'+(session()?'Change just this session. Any sets and notes for this slot will be replaced.':'Change this slot for future workouts. Your history stays intact.')+'</p>'+
  (available.length?available.map(id=>button('swapTo','<span class="thumb">'+pose(id==='inclstack'?'incline':id)+'</span><span class="grow">'+esc(def(id).name)+'<small>'+esc(units[def(id).unit])+'</small></span>'+ico('next'),'historyItem',idx(i)+' data-id="'+id+'"')).join(''):'All alternatives are already in this session.'));
}
function focusRow(i){
  expanded=i;render();
  if(i<0)return;
  const row=$('#lift'+i);
  if(row&& (row.getBoundingClientRect().top<0||row.getBoundingClientRect().bottom>innerHeight-130))
    row.scrollIntoView({block:'start'});
}
function start(i){
  if(db.draft||review)return;
  if(!dateOK(when)||when>today())return flash('Choose today or a past date.');
  db.draft={key:uid(),day,date:when,started:Date.now(),duration:0,note:'',items:db.plan[day].map(r=>fillRow(db,r,when))};
  save();focusRow(i>=0?i:0);
}
function allowed(set){
  return weightOK(set.w)&&(repOK(set.r)||(set.loadOnly===true&&set.r===''));
}
function saveSetValue(el,val){
  const i=Number(el.dataset.i),j=Number(el.dataset.j),field=el.dataset.field;
  const row=working()[i],s=row.sets[j];
  if(el.dataset.shared){
    setPending(row,field,val.replace(',','.'));
    if($('#totalWeight'))$('#totalWeight').textContent=barNote(row);
    save();return;
  }
  const counted=Boolean(s.done&&s.r);
  if(!s.done)s.touched=true;
  s[field]=val.replace(',','.');
  if(s.loadOnly&&repOK(s.r)){
    s.loadOnly=false;
    const hint=el.closest('.setgrid').nextElementSibling;
    if(hint?.classList.contains('missing'))hint.remove();
  }
  if(s.done&&!allowed(s)){
    s.done=false;
    row.individual=true;
    const line=el.closest('.setgrid');line.classList.remove('checked');
    line.querySelector('.check').setAttribute('aria-pressed','false');
    flash('Check the set again after editing.');
  }
  if(counted!==Boolean(s.done&&s.r)){
    $('#main .hero').outerHTML=hero();
    const tmp=document.createElement('template');
    tmp.innerHTML=card(row,i);
    $('#lift'+i+' .summary').replaceWith(tmp.content.querySelector('.summary'));
    tick();
  }
  if($('#totalWeight'))$('#totalWeight').textContent=barNote(row);
  save();
}
function checkSet(i,j){
  const row=working()[i],x=row.sets[j];
  if(!x.done&&!allowed(x)){
    flash('Enter the weight and reps. Use 0 for no added weight.');
    $('#lift'+i+' input[data-j="'+j+'"][data-field="'+(weightOK(x.w)?'r':'w')+'"]').focus();return;
  }
  x.done=!x.done;
  if(x.done){
    if(x.r)x.loadOnly=false;
    for(const next of row.sets.slice(j+1)){
      if(!next.done&&!next.touched&&next.w==='')next.w=x.w;
    }
  }else row.individual=true;
  afterLog(i,x.done);
}
function quickLog(i,all){
  const row=working()[i];
  if(review||row.individual)return;
  if(!logPending(row,all)){
    flash('Enter the weight and reps. Use 0 for no added weight.');
    const next=row.sets.find(s=>!s.done);
    if(next)$('#lift'+i+' input[data-field="'+(weightOK(next.w)?'r':'w')+'"]')?.focus();
    return;
  }
  afterLog(i,true);
}
function afterLog(i,logged){
  const row=working()[i];
  if(!review)restUntil=logged&&db.prefs.timer&&row.rest?Date.now()+row.rest*1000:0;
  save();
  const last=row.sets.every(x=>x.done);
  if(logged&&!review){
    const a=working(),pair=row.tag.match(/^(\d+)([AB])$/);
    const same=pair?a.findIndex(r=>r.tag===pair[1]+(pair[2]==='A'?'B':'A')&&r.sets.some(q=>!q.done)):-1;
    if(!last&&same<0)return render();
    const next=a.findIndex((r,k)=>k>i&&r.sets.some(q=>!q.done));
    const left=a.findIndex(r=>r.sets.some(q=>!q.done));
    focusRow(same>=0?same:next>=0?next:left);
    if(left<0){restUntil=0;window.scrollTo(0,0);tick();flash('All sets checked. Ready to finish.');}
  }else render();
}
function tick(){
  const elapsed=$('#duration');if(elapsed&&db.draft)elapsed.textContent=clock(Math.max(0,Date.now()-db.draft.started));
  const rest=$('#rest'),ms=restUntil-Date.now();
  if(ms<=0||!db.draft||review||tab!=='workout'){
    if(restUntil&&ms<=0){restUntil=0;if(tab==='workout')flash('Rest complete');}
    rest.hidden=true;return;
  }
  rest.hidden=false;
  if(!$('#countdown'))rest.innerHTML='<span class="line">'+ico('timer')+'<b id="countdown"></b></span>'+button('shorten','−15s','')+button('lengthen','+15s','')+button('skipRest','Skip','skip');
  $('#countdown').textContent=clock(ms+999);
}
function confirmFinish(){
  const s=session();
  if(!s.items.some(r=>r.sets.some(x=>x.done)))return flash('Check at least one set to save this workout.');
  modal(review?'Save these changes?':'Finish workout?',sessionOverview(s)+
    '<p class="hint">Only checked sets and notes for those exercises will be saved. Review any skipped sets before finishing.</p>'+
    button('saveSession',review?'Save changes':'Save workout','primary')+button('close','Back to sets'));
}
function finish(){
  const s=session();
  if(!review)s.duration=Math.max(0,Date.now()-s.started);
  for(const r of s.items)r.sets=r.sets.filter(x=>x.done);
  s.items=s.items.filter(r=>r.sets.length);
  if(review)db.sessions=db.sessions.map(t=>t.key===s.key?s:t);
  else {db.sessions.push(s);db.draft=null;restUntil=0;}
  selected=s.items[0].id;review=null;day=choice();when=db.draft?.date||today();save();go('history');
  if(!blocked&&!stale)flash('Workout saved');
}
function exportFile(csv=false){
  let contents,ext;
  if(csv){
    const cell=v=>{
      const s=String(v??'');return '"'+(/^\s*[=+\-@]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
    };
    const rows=[['Date','Day','Exercise','Set','Weight (lb)','Unit','Reps','Exercise note','Workout note']];
    for(const s of sorted(db.sessions))for(const r of s.items)r.sets.filter(x=>x.done).forEach((x,j)=>{
      rows.push([s.date,s.day,def(r.id).name,j+1,x.w,units[def(r.id).unit],x.r,r.note,s.note]);
    });
    contents=rows.map(r=>r.map(cell).join(',')).join('\r\n');ext='csv';
  }else{contents=JSON.stringify({...db,photos:pictures});ext='json';}
  const a=document.createElement('a');a.download='Liftbook-'+today()+'.'+ext;
  a.href=URL.createObjectURL(new Blob([contents],{type:csv?'text/csv;charset=utf-8':'application/json'}));
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
let incoming=null;
async function readFile(file){
  if(!file)return;
  try{
    if(file.size>12000000)throw Error();
    const data=validate(JSON.parse(await file.text()));
    prepareDraft(data);
    incoming=data;
    const old=db.sessions.length||db.draft||raw;
    modal('Import to this device?', '<div class="mini"><h3>'+esc(file.name)+'</h3><p class="sub">'+data.sessions.length+' saved session(s) · '+(total(data.plan.A)+total(data.plan.B))+' planned weekly sets</p></div>'+
      (old?'<p class="hint">Importing replaces this browser’s current history, routine and any workout in progress. Save a backup first.</p>'+button('export','Save current backup'):'<p>Load both routines and your exercise history into this browser.</p>')+
      button('applyImport',old?'Replace and import':'Import workout log','primary')+button('close','Cancel'));
  }catch(e){incoming=null;modal('Couldn’t import file','<p>Select a valid Liftbook JSON starter or backup. Your log is unchanged.</p>'+button('import','Choose another file'));}
}
function applyImport(){
  if(!incoming||blocked||stale)return error('Reload with browser storage enabled before importing.');
  const {photos={},...data}=incoming;
  try{
    if(localStorage.getItem(key)!==raw){conflict();return error('Reload before importing.');}
    const next=JSON.stringify(data);
    localStorage.setItem(key,next);raw=next;
  }catch(e){return error('Not enough browser storage. Your current log is unchanged.');}
  db=data;pictures=photos;
  try{localStorage.setItem(picKey,JSON.stringify(pictures));}
  catch(e){localStorage.removeItem(picKey);warning('Log imported. There was not enough space for the optional pictures.');}
  incoming=null;review=null;day=choice();selected=sorted(db.sessions)[0]?.items[0].id||'hack';
  when=db.draft?.date||today();restUntil=0;go('workout');flash('Log imported');
}
function chooseTab(a){
  if(review){
    modal('Leave without saving?', '<p>Discard your edits to the saved session?</p>'+button('abandon','Discard changes','danger','data-dest="'+a+'"')+button('close','Stay here'));return;
  }
  if(a==='workout'&&!db.draft)when=today();
  go(a);
}
function showTiming(){
  modal('60-minute plan','<p class="sub">Warm up for 5 minutes. Add lighter practice sets for the big lifts.</p>'+
  [['5–17 min','First lift'],['17–35 min','Alternate 2A and 2B'],['35–45 min','Second leg exercise'],['45–55 min','Alternate 4A and 4B'],['55–60 min','Final exercise']].map(([k,v])=>'<div class="between"><b>'+k+'</b>'+v+'</div>').join('')+
  '<p>Rest 2–3 minutes after heavy leg sets and 60–90 seconds between paired exercises. Edit rest times in your routine.</p><p>When you can reach the top of the rep range on every set with two clean reps to spare, try the smallest weight increase. Stop if a movement causes pain.</p>'+button('close','Got it','primary'));
}
function showSaved(s){
  modal('Full body '+s.day,sessionOverview(s)+button('editSaved','Edit session','primary','data-key="'+s.key+'"')+button('removeSaved','Delete session','danger','data-key="'+s.key+'"'));
}
document.addEventListener('click',ev=>{
  const btn=ev.target.closest('button[data-do]');if(!btn||btn.disabled)return;
  const {do:a,day:d,id,key:k}=btn.dataset,i=Number(btn.dataset.i),j=Number(btn.dataset.j);
  const r=working()[i],s=session();
  if(['workout','history','progress','settings'].includes(a))return chooseTab(a);
  switch(a){
    case 'close':sheet.close();break;
    case 'abandon':review=null;go(btn.dataset.dest);break;
    case 'choose':day=d;expanded=-1;render();break;
    case 'choosePlan':planDay=d;renderPlan();break;
    case 'start':start(i);break;
    case 'expand':focusRow(expanded===i?-1:i);break;
    case 'date':
      modal('Workout date','<label>Date<input id="dayInput" type="date" max="'+today()+'" value="'+(s?.date||when)+'"></label>'+button('saveDate','Set date','primary'));break;
    case 'saveDate':{
      const v=$('#dayInput').value;
      if(!dateOK(v)||v>today())return error('Use today or a past date.');
      if(s){s.date=v;save();}else when=v;
      sheet.close();render();break;
    }
    case 'form':showForm(i);break;
    case 'notes':showNotes(i);break;
    case 'saveNotes':
      db.reminders[r.id]=$('#rem').value.trim();
      if(s)r.note=$('#lognote').value.trim();save();sheet.close();render();break;
    case 'swap':swapMenu(i);break;
    case 'swapTo':{
      const {tag,n,lo,hi,rest}=r;const spec={id,tag,n,lo,hi,rest};
      working()[i]=s?fillRow(db,spec,s.date):spec;
      save();sheet.close();focusRow(i);break;
    }
    case 'individual':r.individual=true;save();focusRow(i);break;
    case 'shared':
      if(!matchingPending(r)){
        const first=r.sets.find(x=>!x.done);
        if(!weightOK(first.w)||!repOK(first.r))return flash('Fill in the first unchecked set to use it for the others.');
        modal('Match the unchecked sets?', '<p>Use '+esc(performance(r.id,first))+' for every unchecked set? Logged sets will stay as they are.</p>'+
          button('matchPending','Match sets','primary',idx(i))+button('close','Cancel'));
      }else{r.individual=false;save();focusRow(i);}
      break;
    case 'matchPending':{
      const first=r.sets.find(x=>!x.done);
      setPending(r,'w',first.w);setPending(r,'r',first.r);
      r.individual=false;sheet.close();save();focusRow(i);break;
    }
    case 'logAll':case 'logOne':quickLog(i,a==='logAll');break;
    case 'check':checkSet(i,j);break;
    case 'step':{
      const inp=btn.parentElement.querySelector('input'),min=btn.dataset.field==='w'?0:1;
      const next=Number(inp.value.replace(',','.'))+Number(btn.dataset.delta);
      if(min&&!Number.isInteger(next))return flash('Enter a whole number of reps.');
      if(!Number.isFinite(next)||next>(min?999:9999))return;
      inp.value=String(Number(Math.max(min,next).toFixed(3)));
      saveSetValue(inp,inp.value);break;
    }
    case 'addSet':{
      if(r.sets.length>=40)return flash('Up to 40 sets per exercise.');
      const prior=r.sets.at(-1);
      r.sets.push({w:prior.w,r:prior.r||String(r.lo),done:false});save();render();break;
    }
    case 'removeSet':
      if(r.sets.length<=1)break;
      if(r.sets.at(-1).done)return flash('Uncheck the last set before removing it.');
      r.sets.pop();save();render();break;
    case 'shorten':restUntil-=15000;tick();break;
    case 'lengthen':restUntil+=15000;tick();break;
    case 'skipRest':restUntil=0;tick();break;
    case 'finish':confirmFinish();break;
    case 'saveSession':finish();break;
    case 'sessionMenu':
      modal('Session options',button('timing','Rest & pacing')+button('addLive','Add exercise')+button('discard','Discard workout','danger'));break;
    case 'discard':
      modal('Discard workout?', '<p>This will clear the sets in progress. Your saved workouts will stay.</p>'+button('confirmDiscard','Discard session','danger')+button('close','Keep workout'));break;
    case 'confirmDiscard':
      db.draft=null;restUntil=0;save();when=today();go('workout');break;
    case 'view':showSaved(db.sessions.find(x=>x.key===k));break;
    case 'editSaved':
      review=clone(db.sessions.find(x=>x.key===k));go('workout');focusRow(0);break;
    case 'cancelEdit':chooseTab('history');break;
    case 'removeSaved':
      modal('Delete this workout?','<p>This cannot be undone.</p>'+button('confirmDelete','Delete session','danger','data-key="'+k+'"')+button('close','Cancel'));break;
    case 'confirmDelete':
      db.sessions=db.sessions.filter(x=>x.key!==k);day=choice();sheet.close();save();render();break;
    case 'timing':showTiming();break;
    case 'plan':planDay=day;tab='plan';sheet.close();renderPlan();window.scrollTo(0,0);break;
    case 'addLive':editRow(s.items.length,true);break;
    case 'addPlan':editRow(db.plan[planDay].length);break;
    case 'editRow':editRow(i);break;
    case 'saveRow':saveRow(i,btn.dataset.live==='1');break;
    case 'dropRow':
      modal('Remove this exercise?', '<p>Your existing workout records will stay.</p>'+button('confirmDrop','Remove from routine','danger',idx(i))+button('close','Cancel'));break;
    case 'confirmDrop':db.plan[planDay].splice(i,1);sheet.close();save();renderPlan();break;
    case 'moveUp':case 'moveDown':{
      const rows=db.plan[planDay],other=i+(a==='moveUp'?-1:1);
      [rows[i],rows[other]]=[rows[other],rows[i]];save();renderPlan();break;
    }
    case 'bar':
      modal('Bar weight',numeric('barWeight','Empty bar (lb)',db.prefs.bar,0,200,.25)+'<p>Changes the displayed total for barbell lifts. Logged plates per side stay the same.</p>'+button('saveBar','Save','primary'));break;
    case 'saveBar':
      try{db.prefs.bar=num('barWeight');save();sheet.close();render();}catch(e){error(e.message);}break;
    case 'fallback':
      modal('Default weight',numeric('fallbackWeight','Weight (lb)',db.prefs.fallback??'10',0,9999,.001)+
        '<p>Used for weighted exercises with no history or starting weight. Changes apply to future workouts.</p>'+
        button('saveFallback','Save','primary'));break;
    case 'saveFallback':
      try{db.prefs.fallback=String(num('fallbackWeight'));save();sheet.close();render();}catch(e){error(e.message);}break;
    case 'import':$('#file').value='';$('#file').click();break;
    case 'applyImport':applyImport();break;
    case 'export':exportFile();break;
    case 'csv':exportFile(true);break;
  }
});
document.addEventListener('input',ev=>{
  const t=ev.target;
  if(t.matches('input[data-field]'))saveSetValue(t,t.value);
  if(t.id==='sessionNote'){session().note=t.value;save();}
});
document.addEventListener('change',ev=>{
  const t=ev.target;
  if(t.id==='file')readFile(t.files[0]);
  if(t.id==='timer'){db.prefs.timer=t.checked;if(!t.checked)restUntil=0;save();}
  if(t.id==='filter'){selected=t.value;render();}
  if(t.id==='chooseMove')movementChanged();
});
document.addEventListener('focusin',e=>{if(e.target.matches('input[data-field]'))e.target.select();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();if(!session()&&when===new Date(baseTime).toLocaleDateString('sv-SE')){when=today();baseTime=Date.now();if(tab==='workout')render();}}});
sheet.addEventListener('click',e=>{if(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top)sheet.close();});
render();setInterval(tick,500);
if('serviceWorker' in navigator&&location.protocol==='https:'){
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
}
