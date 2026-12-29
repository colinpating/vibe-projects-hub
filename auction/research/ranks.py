"""Preseason, weekly and rest-of-season expert ranks by position, linked to NFL ids."""
from paths import NFL, RANKS
import pandas as pd, numpy as np
from names import canon
e=pd.read_parquet(RANKS+'db_fpecr.parquet',columns=['fp_page','ecr_type','player','id','pos','team','ecr','sd','scrape_date'])
e['d']=pd.to_datetime(e.scrape_date); e['page']=e.fp_page.str.replace('/nfl/rankings/','',regex=False).str.replace('.php','',regex=False)
ids=pd.read_csv(RANKS+'db_playerids.csv',low_memory=False)
ids=ids[ids.gsis_id.notna()&ids.fantasypros_id.notna()]; m=dict(zip(ids.fantasypros_id.astype(float).astype(int).astype(str),ids.gsis_id))
e['gsis']=e.id.astype(str).map(m)
P=pd.read_parquet('player_weeks.parquet'); nm=P[['season','player_id','player_display_name','position']].drop_duplicates(['season','player_id']); nm['key']=nm.player_display_name.map(canon)
nk={}
for r in nm.itertuples(): nk.setdefault((r.key,'WR' if r.position in('WR','CB') else 'RB' if r.position in('RB','FB') else r.position),r.player_id)
KEEP={'qb':'QB','ppr-rb':'RB','ppr-wr':'WR','ppr-te':'TE','k':'K','dst':'DEF'}
def fill(x):
    miss=x.gsis.isna()&(x.pos!='DST'); x=x.copy()
    x.loc[miss,'gsis']=[nk.get((canon(p),q)) for p,q in zip(x.player[miss],x.pos[miss])]
    return x
g=pd.read_parquet(NFL+'games.parquet'); g=g[(g.season>=2020)&(g.game_type=='REG')]
sun=g.assign(gd=pd.to_datetime(g.gameday)).groupby(['season','week']).gd.agg(['min','max']).reset_index()
pre=[];wk=[];ros=[]
for y in range(2020,2027):
    w1=sun[(sun.season==y)&(sun.week==1)]['max'].iloc[0]; k0=sun[(sun.season==y)&(sun.week==1)]['min'].iloc[0]
    for page,pos in KEEP.items():
        x=e[(e.page==f'{page}-cheatsheets')&(e.d>=f'{y}-08-01')&(e.d<=k0+pd.Timedelta(days=1))&e.ecr_type.isin(['rp'])]
        if len(x)==0: print('no pre',y,page); continue
        x=x[x.d==x.d.max()].sort_values('ecr').drop_duplicates('id'); x=fill(x); x['year']=y; x['npos']=pos; x['r']=range(1,len(x)+1); pre.append(x)
    o=e[(e.page=='ppr-cheatsheets')&(e.d>=f'{y}-08-01')&(e.d<=k0+pd.Timedelta(days=1))&(e.ecr_type=='ro')]; o=o[o.d==o.d.max()].sort_values('ecr').drop_duplicates('id'); o=fill(o); o['year']=y; o['npos']='OVR'; o['r']=range(1,len(o)+1); pre.append(o)
    for w in sun[sun.season==y].week:
        a=sun[(sun.season==y)&(sun.week==w)].iloc[0]
        for page,pos in KEEP.items():
            x=e[(e.page==page)&(e.d>=a['min']-pd.Timedelta(days=2))&(e.d<=a['max'])&(e.ecr_type=='wp')]
            if len(x):
                x=x[x.d==x.d.max()].sort_values('ecr').drop_duplicates('id'); x=fill(x); x['year']=y;x['week']=w;x['npos']=pos;x['r']=range(1,len(x)+1); wk.append(x)
            x=e[(e.page==f'ros-{page}')&(e.d>=a['min']-pd.Timedelta(days=2))&(e.d<=a['max'])&(e.ecr_type=='rp')]
            if len(x):
                x=x[x.d==x.d.max()].sort_values('ecr').drop_duplicates('id'); x=fill(x); x['year']=y;x['week']=w;x['npos']=pos;x['r']=range(1,len(x)+1); ros.append(x)
c=['year','npos','r','player','team','pos','gsis','ecr','d']
pre=pd.concat(pre)[c]; wk=pd.concat(wk)[c+['week']]; ros=pd.concat(ros)[c+['week']]
for n,x in (('pre',pre),('wk',wk),('ros',ros)): x.to_parquet(f'ecr_{n}.parquet',index=False); print(n,x.shape,'unlinked non-DST top100',(x[(x.r<=100)&(x.npos!='DEF')].gsis.isna()).mean().round(4))
