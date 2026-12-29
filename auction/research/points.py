"""Weekly points for every player and team defense under the league's rules, 2019 on."""
from paths import NFL
import pandas as pd, numpy as np
N=NFL
P=[];D=[]
g=pd.read_parquet(N+'games.parquet')
for y in range(2019,2027):
    d=pd.read_parquet(N+f'stats_player_week_{y}.parquet'); d=d[d.season_type=='REG'].copy()
    z=lambda c: d[c].fillna(0) if c in d else 0
    d['pts']=(z('passing_yards')*.05+z('passing_tds')*3-z('passing_interceptions')+z('passing_2pt_conversions')
        +(z('rushing_yards')+z('receiving_yards'))*.1+(z('rushing_tds')+z('receiving_tds'))*6+(z('rushing_2pt_conversions')+z('receiving_2pt_conversions'))*2+z('special_teams_tds')*6)
    d['kpts']=z('fg_made')*3+z('pat_made')
    d['half']=(z('passing_yards')*.04+z('passing_tds')*4-2*z('passing_interceptions')+(z('rushing_yards')+z('receiving_yards'))*.1+(z('rushing_tds')+z('receiving_tds'))*6+.5*z('receptions'))
    P.append(d[['season','week','player_id','player_display_name','position','team','opponent_team','pts','kpts','half','carries','targets','receptions','attempts','passing_yards','passing_tds','passing_interceptions','rushing_yards','rushing_tds','receiving_yards','receiving_tds','fg_made','pat_made','special_teams_tds']])
    t=pd.read_parquet(N+f'stats_team_week_{y}.parquet'); t=t[t.season_type=='REG'].copy()
    gg=g[(g.season==y)&(g.game_type=='REG')]
    h=gg[['week','home_team','away_score']].rename(columns={'home_team':'team','away_score':'pa'}); a=gg[['week','away_team','home_score']].rename(columns={'away_team':'team','home_score':'pa'})
    pa=pd.concat([h,a]); t=t.merge(pa,on=['week','team'],how='left')
    tz=lambda c: t[c].fillna(0) if c in t else 0
    tds=tz('def_tds')+tz('special_teams_tds')+tz('fumble_recovery_tds')*0
    t['pts']=6*tds+2*(tz('def_interceptions')+tz('fumble_recovery_opp'))+2*tz('def_safeties')+tz('def_sacks')+np.select([t.pa==0,t.pa.between(1,6),t.pa.between(7,12)],[12,6,3],0)
    D.append(t[['season','week','team','pa','pts']])
P=pd.concat(P);D=pd.concat(D)
P.to_parquet('player_weeks.parquet');D.to_parquet('def_weeks.parquet')
