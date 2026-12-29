"""Lineups, legal random rosters, the snake draft and the three pickup windows."""
import numpy as np, numba as nb
QB,RB,WR,TE,K,DEF=range(6); PC={'QB':0,'RB':1,'WR':2,'TE':3,'K':4,'DEF':5}
# how often the k-th best player at a position starts (checked against the replays); used only for snake picks and waiver swaps
DW=np.zeros((5,12),np.float64)
DW[0,:3]=[.85,.25,.03]; DW[1,:8]=[.88,.82,.55,.28,.14,.07,.03,.01]; DW[2,:10]=[.90,.87,.80,.52,.32,.19,.11,.06,.03,.01]; DW[3,:3]=[.93,.12,.01]; DW[4,:3]=[.85,.25,.03]
CLS=np.array([0,1,2,2,3,4])   # QB RB REC REC K DEF

@nb.njit(cache=True)
def rval(vals,cls,n,DW):
    tot=0.0
    for c in range(5):
        tmp=np.empty(n); m=0
        for i in range(n):
            if cls[i]==c: tmp[m]=vals[i]; m+=1
        s=np.sort(tmp[:m])[::-1]
        for j in range(min(m,12)): tot+=DW[c,j]*s[j]
    return tot

@nb.njit(cache=True)
def lineup(ro,n,w,proj,act,pos,out,th):
    """Best lineup by projection. Returns actual points; out[k]=player index per slot; th = per class (threshold projection, displaced points)."""
    b=np.full(9,-1); bp=np.zeros(9)   # QB, RB1, RB2, R1, R2, R3, FLEX, K, DEF
    r=np.full(3,-1); rp=np.zeros(3); q=np.full(4,-1); qp=np.zeros(4)
    for i in range(n):
        p=ro[i]; v=proj[p,w]
        if v<=0: continue
        c=pos[p]
        if c==0:
            if v>bp[0]: bp[0]=v;b[0]=p
        elif c==4:
            if v>bp[7]: bp[7]=v;b[7]=p
        elif c==5:
            if v>bp[8]: bp[8]=v;b[8]=p
        elif c==1:
            for j in range(3):
                if v>rp[j]:
                    for k in range(2,j,-1): rp[k]=rp[k-1]; r[k]=r[k-1]
                    rp[j]=v;r[j]=p; break
        else:
            for j in range(4):
                if v>qp[j]:
                    for k in range(3,j,-1): qp[k]=qp[k-1]; q[k]=q[k-1]
                    qp[j]=v;q[j]=p; break
    b[1]=r[0];bp[1]=rp[0];b[2]=r[1];bp[2]=rp[1]
    for j in range(3): b[3+j]=q[j];bp[3+j]=qp[j]
    if rp[2]>=qp[3]: b[6]=r[2];bp[6]=rp[2]
    else: b[6]=q[3];bp[6]=qp[3]
    t=0.0
    for s in range(9):
        out[s]=b[s]
        if b[s]>=0: t+=act[b[s],w]
    a=lambda s: act[b[s],w] if b[s]>=0 else 0.0
    th[0,0]=bp[0];th[0,1]=a(0); th[3,0]=bp[7];th[3,1]=a(7); th[4,0]=bp[8];th[4,1]=a(8)
    if bp[2]<=bp[6]: th[1,0]=bp[2];th[1,1]=a(2)
    else: th[1,0]=bp[6];th[1,1]=a(6)
    if bp[5]<=bp[6]: th[2,0]=bp[5];th[2,1]=a(5)
    else: th[2,0]=bp[6];th[2,1]=a(6)
    return t

@nb.njit(cache=True)
def assign(price,cls,keep,cap,nt,iters,seed,lock,maxkeep):
    """Random legal rosters: 14 spots, minimum positions, the cap. lock[i]>=0 fixes player i on that team."""
    np.random.seed(seed); n=len(price); own=np.full(n,-1); cnt=np.zeros((nt,5),np.int64); tot=np.zeros(nt,np.int64); sp=np.zeros(nt); kp=np.zeros(nt,np.int64)
    mn=np.array([2,4,5,1,1])
    for i in range(n):
        if lock[i]>=0: t=lock[i]; own[i]=t; cnt[t,cls[i]]+=1; tot[t]+=1; sp[t]+=price[i]; kp[t]+=keep[i]
    order=np.random.permutation(n)
    for ps in range(2):
        for i in order:
            if own[i]>=0: continue
            best=-1; bs=1e18
            for t in range(nt):
                if tot[t]>=14: continue
                need=0
                for c in range(5): need+=max(0,mn[c]-cnt[t,c])
                if cnt[t,cls[i]]>=mn[cls[i]] and (ps==0 or tot[t]+need>=14): continue
                s=sp[t]+np.random.random()*40+(100 if keep[i] and kp[t]>=maxkeep else 0)
                if s<bs: bs=s;best=t
            if best>=0: own[i]=best; cnt[best,cls[i]]+=1; tot[best]+=1; sp[best]+=price[i]; kp[best]+=keep[i]
    for i in order:   # anything left goes wherever there is room
        if own[i]<0:
            for t in range(nt):
                if tot[t]<14: own[i]=t; cnt[t,cls[i]]+=1; tot[t]+=1; sp[t]+=price[i]; kp[t]+=keep[i]; break
    def en(s,k): return max(0.0,s-cap)**2+30.0*max(0,k-maxkeep)
    E=0.0
    for t in range(nt): E+=en(sp[t],kp[t])
    for it in range(iters):
        i=np.random.randint(n); j=np.random.randint(n)
        a=own[i];b=own[j]
        if a==b or a<0 or b<0 or lock[i]>=0 or lock[j]>=0: continue
        ci=cls[i];cj=cls[j]
        if ci!=cj and (cnt[a,ci]<=mn[ci] or cnt[b,cj]<=mn[cj]): continue
        if ci!=cj and (ci in (0,3,4) or cj in (0,3,4)): continue
        d=price[j]-price[i]; dk=keep[j]-keep[i]
        e=en(sp[a]+d,kp[a]+dk)+en(sp[b]-d,kp[b]-dk)-en(sp[a],kp[a])-en(sp[b],kp[b])
        T=max(.5,60.0*(1-2.0*it/iters))
        if e<=0 or np.random.random()<np.exp(-e/T):
            own[i]=b;own[j]=a; cnt[a,ci]-=1;cnt[a,cj]+=1;cnt[b,cj]-=1;cnt[b,ci]+=1; sp[a]+=d;sp[b]-=d;kp[a]+=dk;kp[b]-=dk; E+=e
        if it>iters//2 and E<=0: break
    return own,sp,E

@nb.njit(cache=True)
def season(own0,pos,cls,proj,act,rv,nw,DW,seed,snake,noise,fwm,usage):
    """own0[p]=team after the auction (or -1). Snake draft, weekly lineups, waiver windows. Returns weekly points and thresholds."""
    np.random.seed(seed); P=len(pos); nt=12
    ro=np.full((nt,30),-1); n=np.zeros(nt,np.int64); free=np.ones(P,nb.boolean)
    for p in range(P):
        t=own0[p]
        if t>=0: ro[t,n[t]]=p; n[t]+=1; free[p]=False
    slot=np.random.permutation(nt)
    v0=rv[:,0].copy()
    for p in range(P): v0[p]*=np.exp(noise*np.random.randn())
    def cands(v,free):
        c=np.full(30,-1); m=0
        for k in range(6):
            g=5 if k in (1,2) else 3
            bi=np.full(g,-1); bv=np.zeros(g)
            for p in range(P):
                if free[p] and pos[p]==k and v[p]>0:
                    for j in range(g):
                        if v[p]>bv[j]:
                            for q in range(g-1,j,-1): bv[q]=bv[q-1];bi[q]=bi[q-1]
                            bv[j]=v[p];bi[j]=p;break
            for j in range(g):
                if bi[j]>=0: c[m]=bi[j];m+=1
        return c[:m]
    vals=np.empty(31); cl=np.empty(31,np.int64)
    if snake:
        for rd in range(9):
            for s in range(nt):
                t=slot[s] if rd%2==0 else slot[nt-1-s]
                if n[t]>=23: continue
                for i in range(n[t]): vals[i]=v0[ro[t,i]];cl[i]=cls[ro[t,i]]
                base=rval(vals,cl,n[t],DW); bg=-1.0;bp=-1
                for c in cands(v0,free):
                    vals[n[t]]=v0[c];cl[n[t]]=cls[c]; g=rval(vals,cl,n[t]+1,DW)-base
                    if g>bg: bg=g;bp=c
                if bp>=0: ro[t,n[t]]=bp;n[t]+=1;free[bp]=False
    draft=ro.copy(); nd=n.copy()
    pts=np.zeros((nt,nw)); th=np.zeros((nt,nw,5,2)); out=np.empty(9,np.int64); adds=0
    for w in range(nw):
        if fwm and w in (4,8,12):
            k={4:1,8:2,12:3}[w]; v=rv[:,k]
            tot=np.zeros(nt)
            for t in range(nt): tot[t]=pts[t,:w].sum()
            od=np.argsort(tot)
            done=np.zeros(nt,nb.boolean)
            for rd in range(8):
                cs=cands(v,free); moved=False
                for t in od:
                    if done[t]: continue
                    for i in range(n[t]): vals[i]=v[ro[t,i]];cl[i]=cls[ro[t,i]]
                    base=rval(vals,cl,n[t],DW); bg=.12;bc=-1;bd=-1
                    for c in cs:
                        if not free[c]: continue
                        for d in range(n[t]):
                            sv=vals[d];sc=cl[d]; vals[d]=v[c];cl[d]=cls[c]; g=rval(vals,cl,n[t],DW)-base; vals[d]=sv;cl[d]=sc
                            if g>bg: bg=g;bc=c;bd=d
                    if bc>=0: free[ro[t,bd]]=True; free[bc]=False; ro[t,bd]=bc; moved=True; adds+=1
                    else: done[t]=True
                if not moved: break
        for t in range(nt):
            pts[t,w]=lineup(ro[t],n[t],w,proj,act,pos,out,th[t,w])
            for s in range(9):
                if out[s]>=0: usage[s,pos[out[s]]]+=1
                else: usage[s,6]+=1
    return pts,th,draft,nd,adds
