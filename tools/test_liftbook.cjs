// Run with node tools/test_liftbook.cjs. All fixtures are synthetic.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const filename = path.join(__dirname, '../liftbook/program.js');
const scope = vm.createContext({});
vm.runInContext(fs.readFileSync(filename, 'utf8'), scope, { filename });
const { emptyLog, validate, fillRow, previous, weightOK, repOK, dateOK, movements,
        prepareDraft, matchingPending, setPending, logPending } =
  vm.runInContext('({emptyLog,validate,fillRow,previous,weightOK,repOK,dateOK,movements,prepareDraft,matchingPending,setPending,logPending})', scope);
const copy = value => JSON.parse(JSON.stringify(value));

const db = validate(emptyLog());
assert.equal(db.sessions.length, 0);
assert.equal(db.draft, null);
assert.equal(Object.keys(db.targets).length, 0);
for (const rows of [db.plan.A, db.plan.B]) {
  assert.equal(rows.length, 7);
  assert.equal(rows.reduce((n, x) => n + x.n, 0), 18);
  for (const spec of rows) {
    const row = fillRow(db, spec, '2024-02-29');
    assert.equal(row.sets.length, spec.n);
    assert.ok(row.sets.every(s => s.w === '10' && s.r === String(spec.lo) && !s.done));
    for (const id of movements[spec.id].swaps) assert.ok(movements[id]);
  }
}

for (const v of ['0', '7.5', '23.125']) assert.ok(weightOK(v));
for (const v of [0, null, '', '-1', '1e2', '3.4567', '12 lb']) assert.ok(!weightOK(v));
for (const v of [null, '0', '', '-1', '0.1', '5e2']) assert.ok(!repOK(v));
assert.ok(repOK('7') && dateOK('2024-02-29') && !dateOK('2023-02-29'));

const bench = db.plan.A.find(x => x.id === 'bench');
db.startReps = { bench: '7' };
assert.equal(fillRow(db, bench, '2024-02-29').sets[0].r, '7');
assert.equal(fillRow(db, { ...bench, lo: 8 }, '2024-02-29').sets[0].r, '8');
const alt = { ...bench, id: 'dbbench' };
const set = (w, r, done = true) => ({ w, r, done });
const session = (key, date, spec, sets, started = 1) => ({
  key, date, started, day: 'A', duration: 0, note: '',
  items: [{ ...spec, sets, note: '' }]
});
db.targets.bench = '17.5';
db.targets.dbbench = '0';
db.sessions.push(
  session('later', '2024-03-03', bench, [set('27', '6')]),
  session('partial', '2024-03-01', bench, [set('22.5', '9'), set('21', '8'), set('18', '7', false)]),
  session('empty', '2024-03-02', bench, [set('28', '8', false)]),
  session('swap', '2024-03-01', alt, [{ ...set('0', ''), loadOnly: true }])
);
db.draft = session('draft', '2024-03-02', bench, [set('34', '7')]);
validate(copy(db));
assert.equal(previous(db, 'bench', '2024-02-29'), undefined);
assert.equal(fillRow(db, bench, '2024-02-29').sets[0].w, '17.5');
assert.equal(previous(db, 'bench', '2024-03-03', 'later').sets.length, 2);
const next = fillRow(db, bench, '2024-03-02');
assert.deepEqual(copy(next.sets), Array(3).fill(set('22.5', '9', false)));
assert.equal(new Set(next.sets).size,3);
next.sets[0].w = '1';
assert.equal(next.sets[1].w,'22.5');
assert.equal(matchingPending(next),false);
assert.equal(logPending(next,true),0);
setPending(next,'w','0');
assert.ok(matchingPending(next));
assert.equal(logPending(next,false),1);
setPending(next,'w','12.5');
setPending(next,'r','');
assert.equal(logPending(next,true),0);
assert.deepEqual(next.sets.map(s=>s.done).join(','),'true,false,false');
setPending(next,'r','7');
assert.equal(logPending(next,true),2);
assert.equal(logPending(next,true),0);
assert.deepEqual(copy(next.sets.map(({w,r,done})=>({w,r,done}))),[set('0','9'),set('12.5','7'),set('12.5','7')]);
assert.equal(db.sessions[1].items[0].sets[1].w,'21');
assert.equal(db.sessions[1].items[0].sets[0].w, '22.5');
assert.equal(db.sessions[0].key, 'later');
const swapped = fillRow(db, alt, '2024-03-02');
assert.ok(swapped.sets.every(s => s.w === '0' && s.r === String(alt.lo) && !s.done));
assert.equal(previous(db, 'dbbench', '2024-03-02').sets[0].r, '');
assert.equal(bench.id, 'bench');
const older = copy(db);
delete older.prefs.fallback;
delete older.targets.bench;
older.draft.items[0].sets = [set('0','9'), set('','8',false), {...set('','9',false),touched:true}];
prepareDraft(validate(older));
assert.deepEqual(older.draft.items[0].sets.map(s=>s.w),['0','0','']);
assert.equal(fillRow(older,bench,'2024-02-29').sets[0].w,'10');
older.prefs.fallback='7.5';
assert.equal(fillRow(older,bench,'2024-02-29').sets[0].w,'7.5');
assert.equal(fillRow(older,alt,'2024-02-29').sets[0].w,'0');
older.custom.dips={name:'Dips',unit:'body',muscles:'Custom',cues:[],swaps:[]};
assert.equal(fillRow(older,{...bench,id:'dips'},'2024-02-29').sets[0].w,'0');
validate(older);

for (const change of [
  x => { x.schema = 'other'; },
  x => { x.prefs.fallback = '-1'; },
  x => { x.draft.items[0].individual = 'false'; },
  x => { x.targets.bench = '-2.5'; },
  x => { x.plan.A[0].id = 'absent'; },
  x => { x.plan.B[0].hi = 0; },
  x => { x.plan.B[0].sets = []; },
  x => { x.plan.B[0].note = 'invalid'; },
  x => { x.startReps.bench = '7.5'; },
  x => { x.sessions[0].items[0].sets[0].loadOnly = 1; },
  x => { x.sessions[0].date = '2024-04-31'; },
  x => { x.draft.key = x.sessions[0].key; },
  x => { x.sessions[0].items[0].sets[0].r = '0'; },
  x => { x.sessions[0].items[0].sets[0].w = '-2'; },
  x => { delete x.sessions[3].items[0].sets[0].loadOnly; },
  x => { x.photos = { bench: 'https://example.invalid/not-local.png' }; }
]) {
  const invalid = copy(db);
  change(invalid);
  assert.throws(() => validate(invalid), /valid Liftbook/);
}
// A rendered action must have a click handler, including the import confirmation.
const client = fs.readFileSync(path.join(__dirname, '../liftbook/app.js'), 'utf8');
const handled = new Set(['workout','history','progress','settings']);
for (const [,action] of client.matchAll(/case '(\w+)'/g)) handled.add(action);
for (const [,action] of client.matchAll(/(?:button|icoBtn)\('(\w+)'/g)) {
  assert.ok(handled.has(action), 'Missing click handler for '+action);
}
console.log('Liftbook program tests passed.');
