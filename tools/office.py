"""Vendor the two offline assets from the hub, then verify the built artifacts."""
import argparse
import os
from pathlib import Path

hub = Path(__file__).resolve().parents[1]


def dashboard(override):
    if override:
        root = Path(override).expanduser().resolve()
    else:
        roots = [hub.parent / name for name in ('NFL-prospect-model', 'nfl-prospect-model')
                 if (hub.parent / name).is_dir()]
        if not roots:
            raise SystemExit('Missing prospect checkout. Set PROSPECT_ROOT or pass --prospect-root.')
        if len(roots) > 1 and not roots[0].samefile(roots[1]):
            raise SystemExit('Found both NFL-prospect-model and nfl-prospect-model. '
                             'Set PROSPECT_ROOT or pass --prospect-root to select one.')
        root = roots[0]
    folder = root / 'dashboard'
    if not folder.is_dir():
        raise SystemExit(f'Missing prospect dashboard folder {folder}')
    return folder


parser = argparse.ArgumentParser(description=__doc__)
mode = parser.add_mutually_exclusive_group()
mode.add_argument('--sync', action='store_true', help='copy sources before rebuilding the prospect dashboard')
mode.add_argument('--hub-only', action='store_true', help='check published HTML without the prospect repo')
parser.add_argument('--prospect-root', default=os.environ.get('PROSPECT_ROOT'),
                    help='prospect checkout (defaults to PROSPECT_ROOT or a sibling checkout)')
args = parser.parse_args()
target = None if args.hub_only else dashboard(args.prospect_root)
page = hub / 'nfl-prospect-model' / 'index.html'
html = None if args.sync else page.read_bytes()
for source in ('office.css', 'office.js'):
    data = (hub / 'office' / source).read_bytes()
    if args.sync:
        (target / source).write_bytes(data)
    elif target is not None and (not (target / source).is_file() or (target / source).read_bytes() != data):
        raise SystemExit(f'Run tools/office.py --sync before rebuilding {target}')
    if html is not None and html.count(data) != 1:
        raise SystemExit(f'Rebuild {page} with the matching {source}')
    print(source, 'copied' if args.sync else 'verified')
