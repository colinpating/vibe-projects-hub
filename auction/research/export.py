"""Write ../data.json, everything the page reads.

No league, owner or team names, and no player names. The only player-level row is one quarterback's scoring by season.
usage: python3 export.py     after rosters.py and checks.py
"""
import paths, json, os, pickle, subprocess
import numpy as np, pandas as pd
from paths import HUB
from market import PCV, f
from prize import sim
from rosters import YS, KN, J, K, design, fit, load
from checks import TYP

def table(b):
    b=b.copy();b[J*K:J*K+3]=0;G=np.concatenate([np.zeros((J,1)),np.cumsum(b[:J*K].reshape(J,K),1)],1)
    return [[round(float(np.interp(v,KN,g)),3) for v in range(61)] for g in G],round(float(b[-1]),3)
curves={p:[int(max(1,round(float(f(r,*PCV[p]))))) for r in range(1,m+1)] for p,m in (('QB',30),('RB',56),('WR',70),('TE',20))}
def node(d,code):
    """Ask the page's own model.mjs, so the sheet and the draft room can't disagree."""
    json.dump(d,open('model_input.json','w')); src=f"import {{model}} from 'file://{HUB}model.mjs';import fs from 'fs';const data=JSON.parse(fs.readFileSync('model_input.json'));const m=model(data);"+code
    r=subprocess.run(['node','--input-type=module','-e',src],capture_output=True,text=True); assert r.returncode==0,r.stderr; return json.loads(r.stdout)
def topack(b): t,base=table(b); return dict(points=t,base=base,curves=curves,top=[max(curves[p]) for p in ('QB','RB','WR')],prize=[[0,0],[1,1]])

# both ways of pricing players count the same; line up their averages first
PA,VA=load('rank'); PS,VS=load('sales'); P=PA+PS; y=np.r_[VA.mean(1),VS.mean(1)-(VS.mean()-VA.mean())]
LAMX=float(os.environ.get('LAMX','400')); te=np.arange(len(P))%5==0
b=fit([p for p,t in zip(P,te) if not t],y[~te],LAMX);e=design([p for p,t in zip(P,te) if t])@b;r2=1-((e-y[te])**2).sum()/((y[te]-y[te].mean())**2).sum(); print('rosters',len(P),'R2 unseen',round(r2,3),'miss',round(np.abs(e-y[te]).mean(),2))
b=fit(P,y,LAMX); d=topack(b); d['points'][13]=[0.0]*61   # a seventh receiver never matters
if os.path.exists('prize.json'): d['prize']=json.load(open('prize.json'))
else:
    d['prize']=[[int(x),int(round(sim(float(x),60000,seed=3)[0]))] for x in range(-14,17,2)]; json.dump(d['prize'],open('prize.json','w'))
# points a week each extra dollar adds at the best split
d['slope']=round(node(d,"console.log(JSON.stringify((m.best([],158,12).points-m.best([],148,12).points)/10))"),4)
bo=pd.read_csv('boards.csv'); bo=bo[bo.paid.notna()&bo.npos.isin(['QB','RB','WR','TE'])]
lim={'QB':30,'RB':56,'WR':70,'TE':20}
d['sales']=[[r.npos,int(r.prank),float(r.paid) if r.paid%1 else int(r.paid),int(r.year),int(r.state=='keeper')] for r in bo.itertuples() if r.prank<=lim[r.npos]]
PLAN=[('QB1',0,16,12,18,11),('QB2',0,1,1,3,2),('RB1',1,34,30,40,44),('RB2',1,33,28,38,17),('RB3',1,9,7,10,6),('RB4',1,7,5,9,2),('RB5',1,4,2,6,None),('REC1',2,14,12,18,38),('REC2',2,11,9,14,14),('REC3',2,8,6,10,7),('REC4',2,6,4,8,3),('REC5',2,4,2,6,1)]
d['plan']=[dict(slot=s,g=g,v=v,lo=lo,hi=hi,typical=t) for s,g,v,lo,hi,t in PLAN]
d['typical']=[list(x) for x in TYP]
# points a week each price band added to a typical lineup
usual=lambda r,p: np.maximum(1,f(np.asarray(r,float),*PCV[p]))
R=pd.read_pickle('values.pkl')
R=R[R.pos.isin(['QB','RB','WR','TE'])&R.prer.notna()].copy(); R['m']=[float(usual(r,p)) for r,p in zip(R.prer,R.pos)]; R=R[R.prer<=R.pos.map({'QB':30,'RB':56,'WR':70,'TE':20})]
BAND=[(1,1.99,'$1'),(2,5.5,'$2–5'),(5.5,11.5,'$6–11'),(11.5,23.5,'$12–23'),(23.5,35.5,'$24–35'),(35.5,47.5,'$36–47'),(47.5,60,'$48+')]
lam=R.V.sum()/ (R.m-1).sum(); par=round(10*lam,1)
T={}
for lo,hi,l in BAND:
    row={}
    for p in ('QB','RB','WR','TE'):
        z=R[(R.pos==p)&(R.m>=lo)&(R.m<hi)]
        if len(z)<7: continue
        x=z[z.name!='Josh Allen'] if p=='QB' else z
        row[p]=dict(pts=round(x.V.mean(),2),n=len(x),per10=round(10*x.V.mean()/max(x.m.mean()-1,.5),2),avg=round(x.m.mean(),1))
    T[l]=row

d['bands']=[dict(label=k,**{p:(v[p]['pts'] if p in v else None) for p in ('QB','RB','WR','TE')},per={p:(v[p]['per10'] if p in v else None) for p in ('QB','RB','WR','TE')},n={p:(v[p]['n'] if p in v else 0) for p in ('QB','RB','WR','TE')}) for k,v in T.items()]
a=R[R.name=='Josh Allen'].sort_values('year'); d['allen']=[[int(r.year),(int(r.price) if r.year>=2023 else None),int(r.keep),round(float(r.ppw),1)] for r in a.itertuples()]
# typed from checks.py's printout: gain over the plan when he costs this much
d['allenGain']=[[18,4.6],[24,4.1],[30,3.4],[36,2.6],[42,2.1],[48,1.3],[54,0.6]]
d['asOf']='2026-12-28';d['through']='Week 16 of 2026'
sheet=node(d,"""const ranks={QB:[1,2,3,4,5,6,8,10,12,15,18,21,24],RB:[1,2,3,4,5,6,8,10,12,14,16,18,20,22,24,26,28,30,33,36,40,45,50],WR:[1,2,3,4,5,6,8,10,12,14,16,18,20,22,24,27,30,33,36,40,45,50,55,60],TE:[1,2,3,4,5,6,8,10,12,15]};
const out={};for(const p in ranks)out[p]=ranks[p].filter(r=>m.price(p,r)>1).map(r=>[r,m.price(p,r),m.ceiling([],148,12,[m.group(p),m.price(p,r)])]);console.log(JSON.stringify({out,best:m.best([],148,12),plan:m.score(data.plan.map(x=>[x.g,x.v])),typ:m.score(data.typical)}))""")
from scipy.optimize import isotonic_regression
for p,v in sheet['out'].items():
    y=isotonic_regression([a[2] for a in v],increasing=False).x; sheet['out'][p]=[[a[0],a[1],int(round(float(q)))] for a,q in zip(v,y)]
d['sheet']=sheet['out']; d['formula']=dict(plan=round(sheet['plan'],2),typical=round(sheet['typ'],2)); print('best',sheet['best'],'plan',sheet['plan'],'typical',sheet['typ'])
for p,v in sheet['out'].items(): print(p,v)

# Numbers quoted in the page's sentences. gain, flex, allenAt24 and dollarsPerPoint are typed from checks.py and prize.py.
au=bo[bo.state!='keeper']; r2=lambda p: int(round(100*(1-((au[au.npos==p].paid-usual(au[au.npos==p].prank,p))**2).sum()/((au[au.npos==p].paid-au[au.npos==p].paid.mean())**2).sum())))
res,tt=pickle.load(open('shapes.pkl','rb')); keys=list(res); A=(np.array([v[1] for v in res.values()])-tt[0]+np.array([v[2] for v in res.values()])-tt[1])/2
def fam(i,names): return [[lab,round(float(A[[j for j,x in enumerate(keys) if x[i]==k]].mean()),1)] for k,lab in names]
F=dict(gain=dict(rank=2.4,sales=3.7,seasons=6,blind=1.0),mid=dict(rb=round(T['$24–35']['RB']['pts'],1),wr=round(T['$24–35']['WR']['pts'],1),seasons=7),par=par,
 shapes=dict(qb=fam(0,[('cheap QBs 3/2','$3 and $2'),('QB 9/2','$9 and $2'),('QB 14/2','$14 and $2'),('QB 20/2','$20 and $2')]),
             rb=fam(1,[('star 52/11/7/3/1','One star: 52, 11, 7, 3'),('two 32/30/7/4/2','Two: 32, 30, 7, 4'),('ladder 40/18/9/5/2','Ladder: 40, 18, 9, 5'),('flat 19/17/15/13/10','Even: 19, 17, 15, 13')]),
             wr=fam(2,[('star 50/7/4/2/1','One star: 50, 7, 4, 2'),('mid 28/25/6/3/2','Two: 28, 25, 6, 3'),('spread 17/15/13/10/8','Even: 17, 15, 13, 10'),('cheap 10/8/6/4/2','Cheap: 10, 8, 6, 4')])),
 flex=[[3,.3],[6,.4],[9,.7],[13,.4],[18,-.1],[25,1.0],[32,1.5]],flexBack=.8,allenLow=min(x[3] for x in d['allen']),allenHigh=max(x[3] for x in d['allen']),allenAt24=4,dollarsPerPoint=30,
 fit={p:r2(p) for p in ('QB','RB','WR','TE')},keepers=dict(perYear=32,saved=11,perTeam=29,rookies=[9,40],others=[11,118]))
x=node(d,"const a=m.best([],148,12).points,k=m.best([],177,12).points,j=m.best([[0,data.top[0]]],148-36,11).points;console.log(JSON.stringify({k:k-a,j:a-j}))")
# how much of the split's gain held up blind
d['trust']=round(F['gain']['blind']/((F['gain']['rank']+F['gain']['sales'])/2),2)
# three average keepers: this formula says 2.8, the separate replay of real keepers says 2.2, so state the middle
F['keepers']['points']=round((x['k']+2.23)/2,1); F['allenBonus']=round(x['j'],2); d['facts']=F; print('facts',json.dumps(F)); print('three keepers',x)
json.dump(d,open(HUB+'data.json','w'),separators=(',',':')); print('data.json',os.path.getsize(HUB+'data.json'),'bytes; sales',len(d['sales'])); print('prize',d['prize'])
