"""One bundle per season: price, preseason rank, weekly projection from that week's expert rank, points, and value at each pickup window."""
from paths import NFL
import pandas as pd, numpy as np, pickle
from scipy.optimize import curve_fit
P=pd.read_parquet('player_weeks.parquet'); D=pd.read_parquet('def_weeks.parquet')
wk=pd.read_parquet('ecr_wk.parquet'); ros=pd.read_parquet('ecr_ros.parquet'); pre=pd.read_parquet('ecr_pre.parquet')
g=pd.read_parquet(NFL+'games.parquet'); g=g[(g.season>=2020)&(g.game_type=='REG')]
TM={'LAR':'LA','JAC':'JAX','LVR':'LV','ARZ':'ARI','BLT':'BAL','CLV':'CLE','HST':'HOU','WSH':'WAS','OAK':'LV','SD':'LAC','STL':'LA'}
def pid(d): return np.where(d.npos.eq('DEF'),'DEF_'+d.team.replace(TM).astype(str),d.gsis)
for d in (wk,ros,pre): d['pid']=pid(d)
wk=wk[wk.pid.notna()]; ros=ros[ros.pid.notna()]; pre=pre[pre.pid.notna()]
act=pd.concat([P.assign(pid=P.player_id,v=np.where(P.position=='K',P.kpts,P.pts))[['season','week','pid','v','team']],D.assign(pid='DEF_'+D.team,v=D.pts)[['season','week','pid','v','team']]])
act=act.drop_duplicates(['season','week','pid'])
# expected points by weekly expert rank
m=wk.merge(act.rename(columns={'season':'year'})[['year','week','pid','v']],on=['year','week','pid'],how='left'); m['v']=m.v.fillna(0)
f=lambda r,a,b,c: a*np.exp(-b*(r-1)**c)
CV={}
for pos in ['QB','RB','WR','TE','K','DEF']:
    x=m[m.npos==pos]; x=x[x.r<= {'QB':45,'RB':110,'WR':140,'TE':80,'K':34,'DEF':32}[pos]]
    # a floor term for K/DEF/QB where the curve is flat
    h=lambda r,a,b,c,d: d+a*np.exp(-b*(r-1)**c)
    y=x.groupby('r').v.mean(); n=x.groupby('r').v.size()
    p0={'QB':(8,.05,1,12),'RB':(14,.05,.9,.3),'WR':(10,.03,.9,.3),'TE':(9,.08,.9,.3),'K':(2,.05,1,6),'DEF':(4,.05,1,4)}[pos]
    q,_=curve_fit(h,y.index.values.astype(float),y.values,p0=p0,sigma=1/np.sqrt(n.values),maxfev=20000,bounds=([0,1e-4,.2,0],[40,3,2.5,25]))
    CV[pos]=q; print(pos,'expected pts at weekly rank',{r:round(float(h(r,*q)),1) for r in (1,6,12,24,36,48,72)},'raw',{r:round(float(y.loc[max(1,r-2):r+2].mean()),1) for r in (1,6,12,24,36,48,72) if r in y.index})
h=lambda r,pos: CV[pos][3]+CV[pos][0]*np.exp(-CV[pos][1]*(np.asarray(r,float)-1)**CV[pos][2])
# rest-of-season: mean points per remaining week given ros rank
W={2020:17,**{y:18 for y in range(2021,2026)},2026:16}
piv={y:act[act.season==y].pivot_table(index='pid',columns='week',values='v',aggfunc='first').reindex(columns=range(1,W[y]+1)) for y in range(2020,2027)}
rr=[]
for (y,w),x in ros.groupby(['year','week']):
    if w>=W[y]-1: continue
    A=piv[y].loc[:,w:].fillna(0).mean(axis=1); rr.append(x.assign(rv=x.pid.map(A).fillna(0)))
rr=pd.concat(rr); RV={}
for pos in CV:
    x=rr[rr.npos==pos]; y=x.groupby('r').rv.mean(); n=x.groupby('r').rv.size(); k={'QB':45,'RB':120,'WR':150,'TE':80,'K':34,'DEF':32}[pos]; y=y.loc[:k];n=n.loc[:k]
    hh=lambda r,a,b,c,d: d+a*np.exp(-b*(r-1)**c)
    q,_=curve_fit(hh,y.index.values.astype(float),y.values,p0=CV[pos],sigma=1/np.sqrt(n.values),maxfev=20000,bounds=([0,1e-4,.2,0],[40,3,2.5,25])); RV[pos]=q
    print(pos,'rest-of-season weekly value at rank',{r:round(float(hh(r,*q)),1) for r in (1,6,12,24,36,48,72)})
hr=lambda r,pos: RV[pos][3]+RV[pos][0]*np.exp(-RV[pos][1]*(np.asarray(r,float)-1)**RV[pos][2])
b=pd.read_csv('boards.csv'); b['pid']=np.where(b.pos=='DEF','DEF_'+b.team.replace(TM).astype(str),b.gsis)
out={}
for y in range(2020,2027):
    nw=W[y]; A=piv[y]
    pr=pre[(pre.year==y)&(pre.npos!='OVR')].drop_duplicates('pid').set_index('pid')
    ids=set(pr.index)|set(wk[wk.year==y].pid)|set(b[(b.year==y)&b.paid.notna()].pid.dropna()); ids=[i for i in ids if isinstance(i,str)]
    npos=pr.npos.to_dict()
    for r in wk[wk.year==y][['pid','npos']].drop_duplicates('pid').itertuples(): npos.setdefault(r.pid,r.npos)
    for r in b[b.year==y][['pid','npos']].dropna().itertuples(): npos.setdefault(r.pid,r.npos)
    nm=pd.concat([pr.player,wk[wk.year==y].drop_duplicates('pid').set_index('pid').player,b[(b.year==y)].drop_duplicates('pid').set_index('pid').name]); nm=nm[~nm.index.duplicated()]
    T=pd.DataFrame({'pid':ids}); T['pos']=T.pid.map(npos); T['name']=T.pid.map(nm); T['prer']=T.pid.map(pr.r)
    bb=b[(b.year==y)&b.pid.notna()].drop_duplicates('pid').set_index('pid')
    T['paid']=T.pid.map(bb.paid) if len(bb) else np.nan; T['state']=T.pid.map(bb.state) if len(bb) else None
    if len(bb): T['brank']=T.pid.map(bb.prank); T['prer']=T.brank.fillna(T.prer)
    T=T[T.pos.isin(list(CV))].reset_index(drop=True); ix={p:i for i,p in enumerate(T.pid)}
    # team byes: weeks a team has a game
    gy=g[g.season==y]; tw={}
    for r in gy.itertuples(): tw.setdefault(r.home_team,set()).add(r.week); tw.setdefault(r.away_team,set()).add(r.week)
    proj=np.zeros((len(T),nw)); have=np.zeros(nw,bool); R=np.full((len(T),nw),np.nan)
    for w,x in wk[wk.year==y].groupby('week'):
        if w>nw: continue
        have[w-1]=True; i=x.pid.map(ix); ok=i.notna(); R[i[ok].astype(int),w-1]=x.r[ok]
    acty=A.reindex(T.pid).values.copy(); played=~np.isnan(acty)
    lt=P[P.season==y].sort_values('week').groupby('player_id').team.last().to_dict(); prt=pr.team.replace(TM).to_dict()
    tmof=[ (p[4:] if p.startswith('DEF_') else lt.get(p,prt.get(p))) for p in T.pid]
    # weeks without a rank page: nearest page's rank, if he played (or his team did, for K and DEF)
    hv=np.where(have)[0]
    for w in range(nw):
        if have[w]: continue
        if len(hv)==0: continue
        if w==0: src=T.prer.values.astype(float)
        else:
            k=hv[np.argmin(np.abs(hv-w)+(hv>w)*.1)]; src=R[:,k]; src=np.where(np.isnan(src),T.prer.values.astype(float) if w<4 else np.nan,src)
        R[:,w]=np.where(played[:,w],src,np.nan)
    for pos in CV:
        k=(T.pos==pos).values; proj[k]=np.where(np.isnan(R[k]),0,h(np.nan_to_num(R[k],nan=1),pos))
    if y==2026:   # Giants-Lions (week 16, Dec 28) has a final score but no player stats yet: use each player's projection for it
        gap=np.array([t in ('NYG','DET') for t in tmof])&(proj[:,15]>0)&np.isnan(acty[:,15]); acty[gap,15]=proj[gap,15]; print('  filled from projection:',int(gap.sum()))
    # on a bye or not ranked: not startable
    rv=np.zeros((len(T),4))
    rv[:,0]=[float(hr(r,p)) if r==r else 0 for r,p in zip(T.prer,T.pos)]
    for k,w in enumerate((5,9,13)):
        x=ros[(ros.year==y)&(ros.week>=w)&(ros.week<=w+1)]; x=x[x.week==x.week.min()] if len(x) else ros[(ros.year==y)&(ros.week<w)&(ros.week==ros[(ros.year==y)&(ros.week<w)].week.max())]
        rm=x.drop_duplicates('pid').set_index('pid').r; rv[:,k+1]=[float(hr(rm[p],q)) if p in rm.index else 0 for p,q in zip(T.pid,T.pos)]
    out[y]=dict(T=T,proj=proj.astype(np.float32),act=np.nan_to_num(acty).astype(np.float32),rv=rv.astype(np.float32),nw=nw)
    chk=(proj>0); print(y,'players',len(T),'startable player-weeks',int(chk.sum()),'corr(proj,actual) by pos',{p:round(float(np.corrcoef(proj[(T.pos==p).values][chk[(T.pos==p).values]],np.nan_to_num(acty)[(T.pos==p).values][chk[(T.pos==p).values]])[0,1]),2) for p in CV})
pickle.dump(dict(S=out,CV=CV,RV=RV,W=W),open('tensors.pkl','wb'))
