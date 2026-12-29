"""The page's claims, tested: price bands, simple roster shapes scored blind, the flex, tight ends, a second kicker, Josh Allen.

usage: python3 checks.py     after rosters.py; writes values.pkl and shapes.pkl
"""
import paths, itertools, pickle, sys
import numpy as np, pandas as pd, numba as nb
from engine import *; from market import pool, S, PCV, f
from replay import World, by_rank, without, mysim
from rosters import YS
@nb.njit(cache=True)
def gains(th,owner,idx,cls,proj,act,nw):
    nt=th.shape[0]; G=np.zeros(len(idx)); N=np.zeros(len(idx)); ST=np.zeros(len(idx))
    for a in range(len(idx)):
        p=idx[a]; c=cls[p]
        for t in range(nt):
            if owner[p]==t: continue
            s=0.0;u=0
            for w in range(nw):
                if proj[p,w]>0 and proj[p,w]>th[t,w,c,0]: s+=act[p,w]-th[t,w,c,1]; u+=1
            G[a]+=s/nw; N[a]+=1; ST[a]+=u/nw
    return G,N,ST
def run(y,n=300,seed0=0,fwm=True,store=False):
    s=S[y];T=s['T'];pos=T.pos.map(PC).values.astype(np.int64);cls=CLS[pos];pr,kp=pool(y);i=np.where(np.isfinite(pr))[0]
    pj,ac,rv=[s[k].astype(np.float64) for k in('proj','act','rv')]; G=np.zeros(len(T));N=np.zeros(len(T));ST=np.zeros(len(T));U=np.zeros((9,7),np.int64); teams=[]
    ids=np.where((rv[:,0]>0)|np.isfinite(pr))[0]
    for k in range(n):
        own,sp,E=assign(pr[i],cls[i],kp[i].astype(np.int64),150.0,12,60000,seed0+k+1000*y,np.full(len(i),-1),3)
        o=np.full(len(T),-1);o[i]=own
        pts,th,dr,nd,_=season(o,pos,cls,pj,ac,rv,s['nw'],DW,seed0+k+1000*y,True,.12,fwm,U)
        own2=np.full(len(T),-1)
        for t in range(12): own2[dr[t,:nd[t]]]=t
        g,m,u=gains(th,own2,ids,cls,pj,ac,s['nw']); G[ids]+=g;N[ids]+=m;ST[ids]+=u
        if store:
            for t in range(12): teams.append((y,k,t,pts[t].mean(),pts[t].std(),[int(p) for p in i[own==t]]))
    R=T[['pid','name','pos','prer','state']].copy(); R['year']=y; R['price']=pr; R['keep']=kp; R['V']=np.where(N>0,G/np.maximum(N,1),np.nan); R['start']=np.where(N>0,ST/np.maximum(N,1),np.nan)
    R['ppw']=ac.sum(1)/s['nw']; R['rv0']=rv[:,0]
    return R,teams,U

TYP=[(0,11),(0,2),(1,44),(1,17),(1,6),(1,2),(2,38),(2,14),(2,7),(2,3),(2,1),(2,1)]
PLAN=[(0,14),(0,2),(1,35),(1,33),(1,8),(1,5),(1,2),(2,16),(2,13),(2,9),(2,6),(2,4)]
def by_year(W,p,n=1500,seed=44): r=W.value(p,n=n,seed=seed,detail=True)[0]; return np.array([r[y] for y in YS])
def say(name,d): print(f'{name:44s} {d.mean():+.2f}  {np.round(d,1)}  {int((d>0).sum())} of {len(d)}')
def bands(n):
    R=pd.concat([run(y,n)[0] for y in YS]); R.to_pickle('values.pkl')
def shapes(N2,N1,n):
    QBS={'cheap QBs 3/2':[3,2],'QB 9/2':[9,2],'QB 14/2':[14,2],'QB 20/2':[20,2]}
    RBS={'star 52/11/7/3/1':[52,11,7,3,1],'two 32/30/7/4/2':[32,30,7,4,2],'flat 19/17/15/13/10':[19,17,15,13,10],'ladder 40/18/9/5/2':[40,18,9,5,2],'light 20/9/6/3':[20,9,6,3]}
    WRS={'star 50/7/4/2/1':[50,7,4,2,1],'mid 28/25/6/3/2':[28,25,6,3,2],'spread 17/15/13/10/8':[17,15,13,10,8],'ladder 36/13/7/4/2':[36,13,7,4,2],'cheap 10/8/6/4/2':[10,8,6,4,2]}
    def scale(l,t):
        l=np.array(l,float); v=np.maximum(1,np.round(1+(l-1)*(t-len(l))/(l.sum()-len(l)))).astype(int); d=int(t-v.sum()); i=0
        while d!=0: v[i%len(v)]+=np.sign(d); d-=np.sign(d); i+=1
        return [int(x) for x in v]
    res={}
    for q,r,c in itertools.product(QBS,RBS,WRS):
        left=147-sum(QBS[q]); a,b=sum(RBS[r]),sum(WRS[c]); extra=12-2-len(RBS[r])-len(WRS[c]); rb=int(round(left*a/(a+b))); wr=left-rb
        w=scale(WRS[c]+[1]*extra,wr); rr=scale(RBS[r],rb)
        if max(rr+w)>58: continue
        p=[(Q,x) for x in QBS[q]]+[(R,x) for x in rr]+[(C,x) for x in w]
        res[(q,r,c)]=(p,)+tuple(np.array([W.value(p,n=n,seed=12,detail=True)[0][y] for y in YS]) for W in ()) if False else None
        v=[W.value(p,n=n,seed=12,detail=True)[0] for W in (N2,N1)]; res[(q,r,c)]=(p,np.array([v[0][y] for y in YS]),np.array([v[1][y] for y in YS]))
    t=[np.array([W.value(TYP,n=4*n,seed=12,detail=True)[0][y] for y in YS]) for W in (N2,N1)]
    pickle.dump((res,t),open('shapes.pkl','wb')); print('shapes',len(res))
    for m,nm in ((1,'rank'),(2,'sales')):
        A=np.array([v[m] for v in res.values()])-t[m-1]; keys=list(res)
        print('==',nm,'mean over shapes',A.mean().round(2))
        for i,fam in enumerate((QBS,RBS,WRS)):
            for f in fam:
                k=[j for j,x in enumerate(keys) if x[i]==f]; print(f'  {f:22s}',A[k].mean().round(2),A[k].mean(0).round(1),int((A[k].mean(0)>A.mean(0)).sum()),'of 7 above average')
        g=[];g5=[]
        for h in range(7):
            tr=[j for j in range(7) if j!=h]; o=np.argsort(-A[:,tr].mean(1)); g.append(A[o[0],h]); g5.append(A[o[:10],h].mean()); print('  held out',YS[h],keys[o[0]],A[o[0],h].round(2),'top ten',A[o[:10],h].mean().round(2))
        print('  blind: best shape',np.mean(g).round(2),sum(x>0 for x in g),'of 7; average of top ten',np.mean(g5).round(2),sum(x>0 for x in g5),'of 7')
def flex(W,n):
    rest=[(0,16),(0,2),(1,33),(1,24),(1,4),(1,2),(2,27),(2,15),(2,9),(2,5),(2,2)]
    for x in (3,6,9,13,18,25,32):
        a=[by_year(W,rest+[(c,x)],n,8) for c in (1,2,3)]; say(f'${x} flex, back minus receiver',a[0]-a[1])
        if x<=25: say(f'${x} tight end minus receiver',a[2]-a[1])
if __name__=='__main__':
    n=int(sys.argv[1]) if len(sys.argv)>1 else 1500
    W=pickle.load(open('worlds.pkl','rb')); N={k:without(w,['Josh Allen']) for k,w in W.items()}
    for k in W: say(f'plan minus typical, {k} prices, no Allen',by_year(N[k],PLAN,n)-by_year(N[k],TYP,n))
    for k in W:      # Allen at a price, against the plan without him
        bad=without(W[k],['Josh Allen'])
        for x in (9,14,20): q=[(0,x)]+PLAN[1:2]+[(1,35-(x-14)//2),(1,33-(x-14)+(x-14)//2)]+PLAN[4:]; say(f'QB1 at ${x}, {k}, with and without Allen',by_year(W[k],q,n)-by_year(N[k],q,n))
        flex(W[k],n)
    bands(max(20,n//5)); shapes(N['rank'],N['sales'],max(20,n//3))
