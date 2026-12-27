"""Estimate first-December rookie prices from the historical panel and prospect checkout.

Run with the panel.csv.gz path and the prospect project directory. Pass --write to
update the aggregate table after reviewing the results. No player rows are exported.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd


def prices(panel, prospects):
    p = pd.read_csv(panel)
    eligible = p.in_model & p.score.gt(0)

    def total(a):
        return a.where(eligible, 0).groupby([p.lg, p.t]).transform('sum')

    weight = p.score**1.9
    p['exit'] = weight * total(p.O) / total(weight)
    ranks = pd.read_csv(prospects / 'boards/rookie_rankings_2021_2025.csv')
    r = ranks[ranks['rank'].between(1, 60)].rename(columns={'season': 't', 'league': 'lg'})
    expected = pd.MultiIndex.from_product([['1qb', 'sf'], range(2021, 2026), range(1, 61)])
    if not r.set_index(['lg', 't', 'rank']).index.sort_values().equals(expected):
        raise ValueError('Need all 60 preseason ranks exactly once per format and year')
    if not (pd.to_datetime(r.date).dt.to_period('M').astype(str) == r.t.astype(str) + '-08').all():
        raise ValueError('Use August rankings only')

    # Join by draft year and actual NFL pick. Undrafted players share a sentinel
    # pick, so use a unique position and normalized name on the same year's board.
    players = pd.read_csv(prospects / 'data/nfl/players.csv', usecols=['draft_year', 'draft_pick', 'gsis_id'])
    ids = players.dropna().drop_duplicates().rename(columns={'draft_year': 't', 'draft_pick': 'pick', 'gsis_id': 'gid'})
    r = r.merge(ids[ids.t.between(2021, 2025)], how='left', on=['t', 'pick'], validate='m:1')
    if not r.gid.isna().equals(r.pick.eq(300)):
        raise ValueError('Unknown NFL selection')

    def normalized(s):
        return s.str.lower().str.replace(r'\s+(jr\.?|ii|iii|iv)$', '', regex=True).str.replace('[^a-z]', '', regex=True)

    undrafted = p[p.pick.eq(300)].assign(key=normalized(p.name))
    names = r[r.pick.eq(300)].assign(key=normalized(r.player))
    match = names.merge(undrafted, how='left', on=['t', 'lg', 'pos', 'key'], validate='1:1')
    r.loc[r.pick.eq(300), 'gid'] = match.gid_y.to_numpy()
    quotes = r.merge(p[['lg', 'gid', 't', 'exit', 'imputed']], on=['lg', 'gid', 't'], how='left', validate='m:1')
    if quotes.loc[quotes.pick.lt(300), 'exit'].isna().any():
        raise ValueError('Missing drafted player')
    # Keep the full denominator. As in the historical resale replay, a player
    # with no December price contributes zero. Rank-based fills are retained.
    quotes['tier'] = (quotes['rank'] - 1) // 4
    quotes['exit'] = quotes.exit.fillna(0)
    print(quotes.groupby(['lg', 'tier']).agg(estimated=('imputed', 'sum'), mean=('exit', 'mean')).round(2))
    return quotes.groupby(['lg', 'tier']).exit.mean().unstack()


def ordered(row):
    # Twenty rookies per tier. Keep the middle band as the round benchmark.
    # Give early slots a premium and late slots a penalty only if supported.
    values = np.array(row).reshape(5, 3)
    mid = values[:, 1]
    values[:, 0] = np.maximum(values[:, 0], mid)
    values[:, 2] = np.minimum(values[:, 2], mid)
    # A pick at the start of the next round cannot beat the prior late tier.
    values[1:, 0] = np.minimum(values[1:, 0], values[:-1, 2])
    if not (np.isfinite(values).all() and (values >= 0).all() and (np.diff(values.ravel()) <= 0).all()):
        raise ValueError('Review inconsistent tier prices')
    return values.ravel().round(6).tolist()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('panel', type=Path)
    parser.add_argument('prospects', type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    estimate = prices(args.panel, args.prospects)
    lines = [f'  "{league}": {json.dumps(ordered(row))},' for league, row in estimate.iterrows()]
    target = Path(__file__).resolve().parents[1] / 'dynasty' / 'resale-picks.mjs'
    text = target.read_text()
    prefix, suffix = text.split('const tiers = {\n')
    updated = prefix + 'const tiers = {\n' + '\n'.join(lines) + '\n};' + suffix.split('};', 1)[1]
    if args.write:
        target.write_text(updated)
    elif text != updated:
        raise ValueError('Resale pick table differs from its historical inputs')
