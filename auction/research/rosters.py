"""Thousands of random legal rosters played through every season, and the formula fitted to them.

usage: python3 rosters.py [rosters per setup, default 6000]     about 25 minutes per setup on one core
"""
import paths, pickle, sys, time
import numpy as np
from scipy.optimize import lsq_linear
from replay import World, by_rank, without
YS=list(range(2020,2027)); SL=['q1','q2','r1','r2','r3','r4','r5','c1','c2','c3','c4','c5','c6','c7']
KN=np.array([0,1,2,4,6,9,13,18,24,31,39,48,58.]); J=len(SL); K=len(KN)-1
def parse(p):
    """Dollars by depth: two QBs, five backs, seven receivers. Position codes: 0 QB, 1 RB, 2 WR, 3 TE."""
    q=sorted([x[1] for x in p if x[0]==0],reverse=True)[:2]; r=(sorted([x[1] for x in p if x[0]==1],reverse=True)+[0]*7)[:5]; rc=(sorted([(x[1],x[0]==3) for x in p if x[0]>=2],reverse=True)+[(0,False)]*8)[:7]
    return q+r+[a for a,_ in rc],[(a if t else 0) for a,t in rc]
def rplan(rng,fixed=None):
    while True:
        tot=int(fixed or rng.integers(95,206)); nr=int(rng.choice([4,5],p=[.4,.6])); nc=10-nr; q1=int(rng.choice([1,2,3,5,7,9,11,13,15,17,19,21,24])); q2=min(q1,int(rng.choice([1,1,2,2,3,4,6,9]))); left=tot-q1-q2; rb=int(left*rng.beta(4,4)); a=rng.choice([.3,.6,1.2,2.5])
        def split(m,t):
            if t<m: return None
            v=np.maximum(1,np.floor(1+rng.dirichlet(np.full(m,a))*(t-m))).astype(int); v[np.argmax(v)]+=int(t)-v.sum(); return np.sort(v)[::-1]
        r=split(nr,rb);c=split(nc,left-rb)
        if r is None or c is None or r.max()>58 or c.max()>58: continue
        p=[(0,q1),(0,q2)]+[(1,int(x)) for x in r]+[(2,int(x)) for x in c]; nt=int(rng.choice([0,1,2],p=[.35,.45,.2])); big=False
        for i in rng.permutation(nc)[:nt]:
            v=p[2+nr+i][1]
            if v>24 or (v>4 and big): continue
            big|=v>4; p[2+nr+i]=(3,v)
        return p

def design(P):
    S=np.array([parse(p)[0] for p in P],float); T=np.array([parse(p)[1] for p in P],float)
    X=np.clip((S[...,None]-KN[:-1])/(KN[1:]-KN[:-1]),0,1); te=np.stack([((T>0)&(T<=4)).sum(1),((T>4)&(T<=14)).sum(1),(T>14).sum(1)],1)
    return np.hstack([X.reshape(len(P),-1),te.astype(float),np.ones((len(P),1))])
def fit(P,y,lam=40.,concave=False):
    X=design(P);q=X.shape[1];w=np.diff(KN);pen=[]
    for j in range(J):
        for k in range(K-1):
            r=np.zeros(q);r[j*K+k]=1/w[k];r[j*K+k+1]=-1/w[k+1];pen.append(r*np.sqrt(lam*w[k]*4))
    lb=np.zeros(q);lb[J*K:]=-np.inf; b=lsq_linear(np.vstack([X,np.array(pen)]),np.r_[y,np.zeros(len(pen))],bounds=(lb,np.inf),max_iter=300).x; return b

def load(name):
    o=pickle.load(open(f'rosters_{name}.pkl','rb')); P=[x[0] for x in o]; V=np.array([x[1] for x in o]); C=np.array([x[2] for x in o]); S=np.array([sum(a[1] for a in p) for p in P])
    return P,V-(C-S)[:,None]*.1        # small correction when the players drawn cost a little more or less than planned
if __name__=='__main__':
    n=int(sys.argv[1]) if len(sys.argv)>1 else 6000
    W={'sales':World(ne=25),'rank':by_rank()}; pickle.dump(W,open('worlds.pkl','wb'))
    for name,w in W.items():
        w=without(w,['Josh Allen']); rng=np.random.default_rng(1); o=[]; t=time.time()
        for k in range(n):
            p=rplan(rng,fixed=147 if k%2 else None); r,_,_,c=w.value(p,n=60,seed=11,detail=True); o.append((p,[r[y] for y in YS],c))
            if k%500==499: print(name,k+1,round(time.time()-t),'s',flush=True)
        pickle.dump(o,open(f'rosters_{name}.pkl','wb'))
