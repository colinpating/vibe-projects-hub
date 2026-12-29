"""Expected prize money as a function of lineup points per week above an average team."""
import numpy as np
def schedule(nw,rng):
    """Division rivals twice (10), everyone else once (6), then filler against the other division."""
    A=list(range(6));B=list(range(6,12))
    def rr(t):
        t=list(t);r=[]
        for _ in range(5):
            r.append([(t[i],t[5-i]) for i in range(3)]); t=[t[0]]+[t[-1]]+t[1:-1]
        return r
    w=[]
    a=rr(rng.permutation(A));b=rr(rng.permutation(B))
    for k in range(5): w+= [a[k]+b[k]]*2
    pb=rng.permutation(B);pa=rng.permutation(A)
    x=[[(pa[i],pb[(i+k)%6]) for i in range(6)] for k in range(6)]; w+=x
    while len(w)<nw: w.append(x[rng.integers(6)])
    w=w[:nw]; rng.shuffle(w); M=np.zeros((nw,12),int)
    for k,g in enumerate(w):
        for i,j in g: M[k,i]=j;M[k,j]=i
    return M
def sim(edge=0.0,n=40000,nw=18,sd=5.2,wk=19.0,pool=3000,seed=0,carry=0.0,hi=.5,cons=(150,75,50,25)):
    """carry: share of a team's season edge that survives into a redrafted playoff week. hi: higher seed's base chance."""
    rng=np.random.default_rng(seed); mu=rng.normal(0,sd,(n,12)); mu-=mu[:,1:].mean(1,keepdims=True)*0; mu[:,0]=edge
    Ms=[schedule(nw,rng) for _ in range(200)]; pay=np.zeros((n,12)); place=np.zeros(n,int); fin=np.zeros((n,3),bool)
    from math import erf,sqrt
    for s in range(n):
        x=mu[s]+rng.normal(0,wk,(nw,12)); M=Ms[s%200]; win=(x>np.take_along_axis(x,M,1)).sum(0)+0.0; tot=x.sum(0); key=win+tot/1e6
        L=[];S2=[]
        for d in (range(6),range(6,12)):
            o=sorted(d,key=lambda t:-key[t]); L.append(o[0]);S2.append(o[1])
        L.sort(key=lambda t:-key[t]);S2.sort(key=lambda t:-key[t]); rest=[t for t in range(12) if t not in L+S2]; rest.sort(key=lambda t:-tot[t])
        seeds=L+S2+rest[:2]; low=rest[2:]
        for t in L: pay[s,t]+=.15*pool
        for t in S2: pay[s,t]+=.05*pool
        def game(a,b):   # a is the higher seed
            z=carry*(mu[s,a]-mu[s,b])/(wk*sqrt(2)); p=.5*(1+erf(z/sqrt(2)))+(hi-.5); return (a,b) if rng.random()<p else (b,a)
        def bracket(q,amts):
            w1=[game(q[2],q[5])[0],game(q[3],q[4])[0]]; r={t:i for i,t in enumerate(q)}; w1.sort(key=lambda t:r[t])
            W1,L1=game(q[0],w1[1]);W2,L2=game(q[1],w1[0]); a,b=(W1,W2) if r[W1]<r[W2] else (W2,W1); F1,B=game(a,b); a,b=(L1,L2) if r[L1]<r[L2] else (L2,L1); C,D=game(a,b)
            F2,o=(B,D) if rng.random()<.75 else (D,B)   # the round-3 loser with more points over two rounds, usually the 1-1 team
            ch,ru=game(*( (F1,F2) if r[F1]<r[F2] else (F2,F1))); th,fo=(C,o)
            for t,m in zip((ch,ru,th,fo),amts): pay[s,t]+=m
        bracket(seeds,[.30*pool,.15*pool,.10*pool,.05*pool]); bracket(low,cons); fin[s]=(0 in L,0 in S2,0 in seeds)
    return pay[:,0].mean(),fin.mean(0),pay.sum(1).mean()
if __name__=='__main__':
    base=sim(0,60000)
    print('average team',round(base[0]),'div win, 2nd, playoffs',base[1].round(3),'total paid',round(base[2]))
    for e in (-10,-5,-3,3,5,10,15): r=sim(e,30000); print('edge',e,'pts/wk -> $',round(r[0]),'gain',round(r[0]-base[0]),'per point',round((r[0]-base[0])/e,1),'div win',round(r[1][0],2),'playoffs',round(r[1][2],2))
    for nm,k in dict(coin={},carry=dict(carry=.35),hi55=dict(hi=.55),spread4=dict(sd=4.0),spread7=dict(sd=7.0),wk17=dict(nw=17),pool36=dict(pool=3400)).items():
        a=sim(-3,40000,seed=1,**k)[0];b=sim(3,40000,seed=1,**k)[0]; print(nm,'$ per point per week',round((b-a)/6,1))
