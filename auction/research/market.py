"""The price of each rank, and the 168 auction spots in every season."""
import paths
import numpy as np, pandas as pd, pickle
Z=pickle.load(open('tensors.pkl','rb')); S=Z['S']
b=pd.read_csv('boards.csv')
# price curves by position rank from auction buys, 2023-26
a=b[b.state.isin(['auction','auction1'])&b.npos.isin(['QB','RB','WR','TE'])]
from scipy.optimize import curve_fit
PCV={}
f=lambda r,A,B,C: A*np.exp(-B*(r-1)**C)
for pos,p0 in (('QB',(24,.15,1)),('RB',(58,.05,1)),('WR',(58,.05,1)),('TE',(30,.3,1))):
    x=a[a.npos==pos]; q,_=curve_fit(f,x.prank.astype(float),x.paid,p0=p0,maxfev=20000,bounds=([1,1e-3,.3],[80,3,2.5])); PCV[pos]=q
    if __name__=='__main__': print(pos,'market price by rank',{r:round(float(f(r,*q)),1) for r in (1,3,6,9,12,18,24,30,36,48,60)},'resid MAE',round(float((x.paid-np.maximum(1,f(x.prank,*q))).abs().mean()),2))
pickle.dump(PCV,open('price_curves.pkl','wb'))
def pool(y):
    """The 168 auction spots with prices: real ones 2023-26, curve prices for 2020-22."""
    T=S[y]['T']; pr=np.full(len(T),np.nan); kp=np.zeros(len(T),int)
    if y>=2023:
        ok=T.paid.notna()&T.pos.isin(['QB','RB','WR','TE']); pr[ok]=T.paid[ok]; kp[(T.state=='keeper').values]=1
        need=144-int(ok.sum())
        if need>0:
            g=T[T.state.eq('guess')].index if 'state' in T else []
            gl=[i for i in g if np.isnan(pr[i])]
            gl=sorted(gl,key=lambda i:-S[y]['rv'][i,0])[:need]; pr[gl]=1.0; need-=len(gl)
            if need>0:
                r=[i for i in np.argsort(-S[y]['rv'][:,0]) if np.isnan(pr[i]) and T.pos[i] in('RB','WR','TE')][:need]; pr[r]=1.0
    else:
        q=np.array([f(r,*PCV[p]) if (p in PCV and r==r) else -1 for r,p in zip(T.prer,T.pos)])
        qb=[i for i in np.argsort(-q) if T.pos[i]=='QB'][:24]; oth=[i for i in np.argsort(-q) if T.pos[i] in('RB','WR','TE')][:120]
        idx=np.array(qb+oth); v=np.maximum(1,q[idx]); v=1+(v-1)*(1800-36-144)/(v-1).sum(); v=np.maximum(1,np.round(v)); 
        while v.sum()>1764: j=np.argmax(v*(v>1)*np.random.random(len(v))); v[j]-=1
        pr[idx]=v
    for pos in ('K','DEF'):
        r=[i for i in np.argsort(T.prer.fillna(999).values) if T.pos[i]==pos][:12]
        pr[r]=[2]*4+[1]*8 if y<2023 else 1
    return pr,kp
