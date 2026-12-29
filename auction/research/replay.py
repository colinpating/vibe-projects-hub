"""Play a roster through real seasons.

World() buys at recorded sale prices. by_rank() buys any ranked player, kept or not, at the usual price of his rank."""
import paths
import numpy as np, numba as nb, pandas as pd, pickle, sys, time
from engine import *; from market import pool, S, PCV, f
WIN=(4,8,12)
@nb.njit(cache=True)
def season_env(own0,pos,cls,proj,act,rv,nw,DW,seed):
    """Full league season that also records, per team: snake picks, and who was available to it at each waiver window."""
    np.random.seed(seed); P=len(pos); nt=12
    ro=np.full((nt,30),-1); n=np.zeros(nt,np.int64); free=np.ones(P,nb.boolean)
    for p in range(P):
        t=own0[p]
        if t>=0: ro[t,n[t]]=p; n[t]+=1; free[p]=False
    slot=np.random.permutation(nt); v0=rv[:,0].copy()
    for p in range(P): v0[p]*=np.exp(.12*np.random.randn())
    vals=np.empty(31);cl=np.empty(31,np.int64); snake=np.full((nt,9),-1); cand=np.full((nt,3,24),-1); pts=np.zeros((nt,nw)); out=np.empty(9,np.int64); th=np.zeros((5,2))
    def top(v,free,g1,g2):
        c=np.full(40,-1);m=0
        for k in range(6):
            g=g1 if k in (1,2) else g2
            bi=np.full(g,-1);bv=np.zeros(g)
            for p in range(P):
                if free[p] and pos[p]==k and v[p]>0:
                    for j in range(g):
                        if v[p]>bv[j]:
                            for q in range(g-1,j,-1): bv[q]=bv[q-1];bi[q]=bi[q-1]
                            bv[j]=v[p];bi[j]=p;break
            for j in range(g):
                if bi[j]>=0: c[m]=bi[j];m+=1
        return c[:m]
    for rd in range(9):
        for s in range(nt):
            t=slot[s] if rd%2==0 else slot[nt-1-s]
            for i in range(n[t]): vals[i]=v0[ro[t,i]];cl[i]=cls[ro[t,i]]
            base=rval(vals,cl,n[t],DW);bg=-1.0;bp=-1
            for c in top(v0,free,4,2):
                vals[n[t]]=v0[c];cl[n[t]]=cls[c];g=rval(vals,cl,n[t]+1,DW)-base
                if g>bg: bg=g;bp=c
            if bp>=0: ro[t,n[t]]=bp;n[t]+=1;free[bp]=False;snake[t,rd]=bp
    for w in range(nw):
        if w in (4,8,12):
            k=w//4; v=rv[:,k]; tot=np.zeros(nt)
            for t in range(nt): tot[t]=pts[t,:w].sum()
            od=np.argsort(tot); done=np.zeros(nt,nb.boolean); na=np.zeros(nt,np.int64)
            for rd in range(8):
                cs=top(v,free,4,2); moved=False
                for t in od:
                    if done[t]: continue
                    for i in range(n[t]): vals[i]=v[ro[t,i]];cl[i]=cls[ro[t,i]]
                    base=rval(vals,cl,n[t],DW);bg=.12;bc=-1;bd=-1
                    for c in cs:
                        if not free[c]: continue
                        for d in range(n[t]):
                            sv=vals[d];sc=cl[d];vals[d]=v[c];cl[d]=cls[c];g=rval(vals,cl,n[t],DW)-base;vals[d]=sv;cl[d]=sc
                            if g>bg: bg=g;bc=c;bd=d
                    if bc>=0:
                        free[ro[t,bd]]=True;free[bc]=False;ro[t,bd]=bc;moved=True
                        if na[t]<8: cand[t,k-1,na[t]]=bc;na[t]+=1
                    else: done[t]=True
                if not moved: break
            left=top(v,free,3,2)
            for t in range(nt):
                m=na[t]
                for c in left:
                    if m<24: cand[t,k-1,m]=c;m+=1
        for t in range(nt): pts[t,w]=lineup(ro[t],n[t],w,proj,act,pos,out,th)
    return pts,snake,cand
@nb.njit(cache=True)
def mysim(ros,pos,cls,proj,act,rv,nw,DW,snake,cand,wpts,use,flexc):
    """One team's season: its auction roster, that slot's snake picks, its waiver options."""
    ro=np.full(40,-1);n=0
    for p in ros:
        if p>=0: ro[n]=p;n+=1
    for p in snake:
        ok=p>=0
        for i in range(n):
            if ro[i]==p: ok=False
        if ok: ro[n]=p;n+=1
    vals=np.empty(41);cl=np.empty(41,np.int64);out=np.empty(9,np.int64);th=np.zeros((5,2));tot=0.0
    for w in range(nw):
        if w in (4,8,12):
            k=w//4;v=rv[:,k]
            for it in range(5):
                for i in range(n): vals[i]=v[ro[i]];cl[i]=cls[ro[i]]
                base=rval(vals,cl,n,DW); worst=-1;wl=1e9
                for d in range(n):
                    sv=vals[d];vals[d]=0.0;g=base-rval(vals,cl,n,DW);vals[d]=sv
                    if g<wl: wl=g;worst=d
                bg=.12;bc=-1; sv=vals[worst];sc=cl[worst]
                for c in cand[k-1]:
                    if c<0: continue
                    dup=False
                    for i in range(n):
                        if ro[i]==c: dup=True
                    if dup: continue
                    vals[worst]=v[c];cl[worst]=cls[c];g=rval(vals,cl,n,DW)-base
                    if g>bg: bg=g;bc=c
                vals[worst]=sv;cl[worst]=sc
                if bc<0: break
                ro[worst]=bc
        x=lineup(ro,n,w,proj,act,pos,out,th); wpts[w]=x; tot+=x
        for s in range(9):
            if out[s]>=0:
                for j in range(len(ros)):
                    if ros[j]==out[s]: use[j]+=1.0/nw
        if out[6]>=0: flexc[pos[out[6]]]+=1.0/nw
    return tot/nw
class World:
    def __init__(s,years=range(2020,2027),ne=40,seed=7):
        s.E={}
        for y in years:
            q=S[y];T=q['T'];pos=T.pos.map(PC).values.astype(np.int64);cls=CLS[pos];pr,kp=pool(y);i=np.where(np.isfinite(pr))[0]
            pj,ac,rv=[q[k].astype(np.float64) for k in('proj','act','rv')]; L=[]
            for k in range(ne):
                own,sp,_=assign(pr[i],cls[i],kp[i].astype(np.int64),150.0,12,60000,seed+k+1000*y,np.full(len(i),-1),3)
                o=np.full(len(T),-1);o[i]=own; pts,sn,cd=season_env(o,pos,cls,pj,ac,rv,q['nw'],DW,seed+k+1000*y)
                for t in range(12):
                    m=i[own==t]; kd=[int(p) for p in m if pos[p]>=4]; L.append((kd,sn[t],cd[t],pts[t].mean(),[int(p) for p in m if pos[p]<4]))
            buy=[j for j in i if kp[j]==0 and pos[j]<4]
            s.E[y]=dict(L=L,pos=pos,cls=cls,pj=pj,ac=ac,rv=rv,nw=q['nw'],pr=pr,buy={c:np.array([j for j in buy if pos[j]==c]) for c in range(4)},name=T.name.values,base=np.mean([l[3] for l in L]))
    def draw(s,y,plan,rng,h=.16):
        e=s.E[y];ros=[];cost=0
        for c,target in plan:
            idx=e['buy'][c]; p=e['pr'][idx]; w=np.exp(-.5*((np.log(p+1.5)-np.log(target+1.5))/h)**2)+1e-9
            for r in ros: w[idx==r]=0
            j=rng.choice(len(idx),p=w/w.sum()); ros.append(int(idx[j])); cost+=p[j]
        return ros,cost
    def value(s,plan,years=None,n=300,seed=1,h=.16,detail=False,nokd=False):
        res={};use=np.zeros(len(plan));fc=np.zeros(6);cs=[]
        for y in (years or s.E):
            e=s.E[y];rng=np.random.default_rng(seed*100+y);z=[]
            for k in range(n):
                kd,sn,cd,_,_=e['L'][k%len(e['L'])]; ros,c=s.draw(y,plan,rng,h); cs.append(c)
                wp=np.zeros(e['nw']);u=np.zeros(len(ros)+len(kd)); z.append(mysim(np.array(ros+kd),e['pos'],e['cls'],e['pj'],e['ac'],e['rv'],e['nw'],DW,sn,cd,wp,u,fc)); use+=u[:len(plan)]
            res[y]=np.mean(z)
        tot=n*len(res)
        return (res,use/tot,fc/fc.sum(),np.mean(cs)) if detail else np.mean(list(res.values()))
LIM={0:30,1:56,2:70,3:20}; PN=['QB','RB','WR','TE']
def curve(c,r): return np.maximum(1.0,f(np.asarray(r,float),*PCV[PN[c]]))
def by_rank(ne=25,seed=7):
    W=World(ne=ne,seed=seed)
    for y,e in W.E.items():
        T=S[y]['T']; pr=np.full(len(T),np.nan); buy={}
        for c in range(4):
            k=T.index[(T.pos==PN[c])&(T.prer<=LIM[c])]; pr[k]=curve(c,T.prer[k].values); buy[c]=np.array(k)
        e['pr2']=e['pr']; e['pr']=pr; e['buy']=buy; e['rank']=T.prer.values
    return W
def without(W,names):
    import copy; X=copy.copy(W);X.E={}
    for y,e in W.E.items():
        e=dict(e); bad=np.array([any(k in str(n) for k in names) for n in e['name']]); e['buy']={c:v[~bad[v]] for c,v in e['buy'].items()}; X.E[y]=e
    return X
