"""Where the private inputs and working files live. Nothing here is committed: set AUCTION_WORK to a folder outside the repo."""
import os
WORK = os.path.join(os.path.abspath(os.path.expanduser(os.environ.get('AUCTION_WORK', '~/auction-work'))), '')
NFL = WORK + 'nfl/'                      # nflverse stats_player, stats_team, schedules and players files
RANKS = os.environ.get('AUCTION_RANKS', WORK + 'ranks/')  # db_fpecr.parquet and db_playerids.csv from dynastyprocess/data
HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
os.makedirs(WORK, exist_ok=True)
os.chdir(WORK)
