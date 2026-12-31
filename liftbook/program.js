/* The public routine contains instructions and targets only. User data is local. */
'use strict';
const movements = {};
function movement(id,name,unit,muscles,cues,swaps=[],demo='') {
  movements[id]={name,unit,muscles,cues,swaps,demo};
}
movement('hack','Hack squat','side','Quads · glutes',[
 'Set your feet shoulder-width apart near the middle of the platform, toes slightly out.',
 'Let your knees track over your toes. Keep your heels planted and hips and back against the pad.',
 'Go below 90° if comfortable. Move your feet an inch or two higher if your heels lift. Establish a pain-free depth before adding plates.'
]);
movement('bench','Barbell bench press','bar','Chest · triceps',[
 'Keep your feet planted and upper back steady on the bench. Use a spotter or safety arms.',
 'Stack wrists above elbows. Lower with control, pause lightly and press up.',
 'Enter plates on one side. The bar is included only in the calculated total.'
],['dbbench']);
movement('dbbench','Flat dumbbell press','hand','Chest · triceps',[
 'Set up on a flat bench with feet planted. Choose weights you can position securely.',
 'Keep wrists over elbows and lower under control. Stop if your grip becomes insecure.'
],['bench']);
movement('pulldown','Lat pulldown','stack','Lats · biceps',[
 'Set the thigh pad snugly and grip the bar just outside shoulder width.',
 'Drive elbows down toward your sides. Bring the bar toward your upper chest.',
 'A slight lean is fine. If you need to swing, reduce the weight. Reach up slowly.'
],[],'https://jeffnippard.com/blogs/news/the-ultimate-pull-workout-for-muscle-growth-back-biceps-rear-delts-2023');
movement('legcurl','Seated leg curl','stack','Hamstrings',[
 'Align your knees with the pivot and position the roller just above your heels.',
 'Keep your hips on the seat. Curl smoothly and control the return.'
]);
movement('cablelat','Cable lateral raise','cable','Side delts',[
 'Use the low pulley. Raise one arm at a time without leaning or swinging.',
 'Lead with your elbow and lower slowly. Log one set after both sides. Enter 0 for no added weight.'
],['dblat']);
movement('dblat','Dumbbell lateral raise','hand','Side delts',[
 'Keep a slight bend in each elbow. Raise both arms out toward shoulder height.',
 'Lower slowly. Choose a lighter weight if you need momentum.'
],['cablelat']);
movement('curl','Incline dumbbell curl','hand','Biceps',[
 'Start with the bench at 45° above flat. Try 60° if the lower angle is uncomfortable.',
 'Keep your back on the pad. Let your arms hang, keep upper arms still and lower slowly.'
]);
movement('crunch','Kneeling cable crunch','stack','Abs',[
 'Kneel facing a high pulley. Keep the ends of the rope by your temples.',
 'Exhale and round your back to bring ribs toward hips. Keep hips still.',
 'Pause for a second, then uncurl over two seconds, maintaining cable tension.',
 'Check a few lighter reps from the side. Lower the weight if you sit back or pull with your arms.'
],[],'https://www.youtube.com/watch?v=3qjoXDTuyOE');
movement('rdl','Romanian deadlift','bar','Hamstrings · glutes',[
 'Start standing with soft knees. Brace and push your hips back.',
 'Keep the bar close. Stop when your hamstrings feel stretched and before your back rounds.',
 'Drive hips forward to stand. Keep the plates off the floor between reps.'
]);
movement('incline','Incline machine press','side','Upper chest · triceps',[
 'Set the handles around upper chest height. Test the empty machine first.',
 'Press smoothly and return slowly. Keep your back against the pad.'
],['inclinebb','inclinedb','inclstack']);
movement('inclstack','Incline press · stack','stack','Upper chest · triceps',[
 'Set the handles near upper chest height. Keep your back on the pad.',
 'Use the number on this machine’s stack. Adjust by feel when changing machines.'
],['incline','inclinebb','inclinedb']);
movement('inclinebb','Incline barbell press','bar','Upper chest · triceps',[
 'Use a moderate incline. Keep both feet planted and use a spotter or safety arms.',
 'Lower the bar toward your upper chest under control.'
],['incline','inclinedb','inclstack']);
movement('inclinedb','Incline dumbbell press','hand','Upper chest · triceps',[
 'Choose an incline of 30–45°. Keep feet planted and back supported.',
 'Use a secure grip. Keep your wrists above your elbows and lower smoothly.'
],['incline','inclinebb','inclstack']);
movement('row','Chest-supported row','stack','Back · biceps',[
 'Adjust the seat for comfortable reach. Keep your chest against the pad.',
 'Drive elbows back and then let your shoulder blades reach forward with control.'
],['cablerow']);
movement('cablerow','Seated cable row','stack','Back · biceps',[
 'Keep your torso steady. Pull toward your lower ribs without rocking back.',
 'Reach forward under control. Use the same machine when comparing weights.'
],['row']);
movement('legpress','45° leg press','side','Quads · glutes',[
 'Start with the empty sled. Keep feet flat, with knees following your toes.',
 'Stop before your hips roll off the pad. Press smoothly without snapping your knees straight.'
]);
movement('triceps','Overhead rope extension','stack','Triceps',[
 'Brace with a stable stance and keep your upper arms still beside your head.',
 'Straighten your elbows under control and lower back into a comfortable stretch.'
]);
movement('calf','Standing calf raise','stack','Calves',[
 'Begin at the lowest stack setting. Let your heels descend under control.',
 'Pause briefly at the bottom, then rise onto the balls of your feet without bouncing.'
]);
const units={side:'lb / side',bar:'lb / side',hand:'lb / hand',stack:'lb · stack',cable:'lb added',total:'lb total',body:'lb added'};
const routine = (ids,targets)=>ids.map((id,i)=>{
  const [n,lo,hi,rest]=targets[i];
  return {id,n,lo,hi,rest,tag:['1','2A','2B','3','4A','4B','5'][i]};
});
function emptyLog(){
  return {schema:'liftbook-1', custom:{}, targets:{}, plan:{
    A:routine(['hack','bench','pulldown','legcurl','cablelat','curl','crunch'],
      [[3,6,10,150],[3,6,10,90],[3,8,12,90],[3,8,12,90],[2,12,20,60],[2,10,15,60],[2,10,15,60]]),
    B:routine(['rdl','incline','row','legpress','dblat','triceps','calf'],
      [[3,6,10,150],[3,8,12,90],[3,8,12,90],[3,10,15,120],[2,12,20,60],[2,10,15,60],[2,10,15,60]])
  },sessions:[], draft:null,prefs:{timer:true,bar:45,fallback:'10'}, reminders:{}};
}
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const weightOK=v=>typeof v==='string'&&/^\d{1,4}(\.\d{1,3})?$/.test(v);
const repOK=v=>typeof v==='string'&&/^\d{1,3}$/.test(v)&&Number(v)>0;
const dateOK=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const idOK=k=>typeof k==='string'&&/^[a-z][a-z0-9_-]{0,64}$/i.test(k)&&!own(Object.prototype,k);
function validate(data){
  const assert=(test)=>{if(!test)throw Error('Choose a valid Liftbook backup or starter file.');};
  const record=x=>x && typeof x==='object' && !Array.isArray(x);
  const str=(x,max=3000)=>typeof x==='string'&&x.length<=max;
  const int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
  assert(record(data)&&data.schema==='liftbook-1');
  for(const key of ['plan','custom','targets','prefs','reminders'])assert(record(data[key]));
  const known=id=>idOK(id)&&(own(movements,id)||own(data.custom,id));
  for(const [id,d] of Object.entries(data.custom)){
    assert(idOK(id)&&id!=='custom'&&!own(movements,id)&&record(d)&&str(d.name,55)&&d.name.trim()&&typeof d.unit==='string'&&own(units,d.unit));
    assert(str(d.muscles,60)&&Array.isArray(d.cues)&&d.cues.length<=10&&d.cues.every(c=>str(c))&&Array.isArray(d.swaps)&&!d.swaps.length&&!d.demo);
  }
  for(const [id,v] of Object.entries(data.targets))assert(known(id)&&weightOK(v));
  if(data.startReps!==undefined){
    assert(record(data.startReps));
    for(const [id,v] of Object.entries(data.startReps))assert(known(id)&&repOK(v));
  }
  for(const [id,v] of Object.entries(data.reminders))assert(known(id)&&str(v));
  assert(typeof data.prefs.timer==='boolean'&&Number.isFinite(data.prefs.bar)&&data.prefs.bar>=0&&data.prefs.bar<=200);
  assert(data.prefs.fallback===undefined||weightOK(data.prefs.fallback));
  const validRows=(rows,session)=>{
    assert(Array.isArray(rows)&&int(rows.length,1,40));
    for(const r of rows){
      assert(record(r)&&known(r.id)&&int(r.n,1,20)&&int(r.lo,1,999)&&int(r.hi,r.lo,999)&&int(r.rest,0,600)&&str(r.tag,8));
      if(!session){assert(!own(r,'sets')&&!own(r,'note'));continue;}
      assert(r.individual===undefined||typeof r.individual==='boolean');
      assert(str(r.note)&&Array.isArray(r.sets)&&int(r.sets.length,1,40));
      for(const s of r.sets){
        assert(record(s)&&str(s.w,9)&&str(s.r,3)&&typeof s.done==='boolean');
        assert(s.loadOnly===undefined||typeof s.loadOnly==='boolean');
        if(s.done)assert(weightOK(s.w)&&(repOK(s.r)||(s.r===''&&s.loadOnly===true)));
      }
    }
  };
  for(const d of ['A','B'])validRows(data.plan[d],false);
  assert(Array.isArray(data.sessions));
  const ids=new Set();
  for(const s of data.sessions.concat(data.draft?[data.draft]:[])){
    assert(record(s)&&idOK(s.key)&&!ids.has(s.key)&&['A','B'].includes(s.day)&&dateOK(s.date)&&str(s.note));
    ids.add(s.key);
    assert(Number.isSafeInteger(s.started)&&s.started>=0&&Number.isSafeInteger(s.duration)&&s.duration>=0);
    validRows(s.items,true);
  }
  assert(data.draft===null||record(data.draft));
  if(data.photos!==undefined){
    assert(record(data.photos));
    for(const [id,p] of Object.entries(data.photos))assert(known(id)&&str(p,350000)&&/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(p));
  }
  return data;
}
function sorted(list){
  return [...list].sort((a,b)=>b.date.localeCompare(a.date)||b.started-a.started);
}
function previous(db,id,before,exclude){
  for(const s of sorted(db.sessions)){
    if(s.key===exclude||s.date>before)continue;
    const row=s.items.find(it=>it.id===id&&it.sets.some(x=>x.done));
    if(row)return {date:s.date,sets:row.sets.filter(x=>x.done),note:row.note};
  }
}
// This is an input convenience for unfamiliar lifts, never a completed set.
function fallbackWeight(db,id){
  const movement=movements[id]||db.custom[id];
  return movement.unit==='body'?'0':(db.prefs.fallback??'10');
}
function fillRow(db,spec,date){
  const prior=previous(db,spec.id,date)?.sets[0];
  const initial=db.startReps?.[spec.id];
  const reps=initial>=spec.lo&&initial<=spec.hi?initial:String(spec.lo);
  const w=prior?.w??db.targets[spec.id]??fallbackWeight(db,spec.id);
  const sets=Array.from({length:spec.n},()=>({w,r:prior?.r||reps,done:false}));
  return {...spec,sets,note:''};
}
// Leave edits, explicit zeroes and checked records in older drafts alone.
function prepareDraft(db){
  if(!db.draft)return;
  for(const row of db.draft.items){
    const example=row.sets.find(s=>s.done&&weightOK(s.w));
    for(const set of row.sets){
      if(!set.done&&!set.touched&&set.w===''){
        set.w=example?.w??db.targets[row.id]??fallbackWeight(db,row.id);
      }
    }
  }
}
function matchingPending(row){
  const pending=row.sets.filter(s=>!s.done);
  return pending.every(s=>s.w===pending[0].w&&s.r===pending[0].r);
}
function setPending(row,field,value){
  for(const s of row.sets){
    if(s.done)continue;
    s[field]=value;
    s.touched=true;
  }
}
function logPending(row,all){
  const pending=row.sets.filter(s=>!s.done);
  const first=pending[0];
  if(!first||!matchingPending(row)||!weightOK(first.w)||!repOK(first.r))return 0;
  const selected=all?pending:[first];
  for(const s of selected){s.done=true;s.loadOnly=false;}
  return selected.length;
}
