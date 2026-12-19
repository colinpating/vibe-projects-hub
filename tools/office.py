"""Vendor the two offline assets from the hub, then verify the built artifacts."""
from pathlib import Path
import argparse

hub = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--sync', action='store_true', help='copy sources before rebuilding both HTML files')
parser.add_argument('--hub-only', action='store_true', help='check published HTML without the two source repos')
args = parser.parse_args()
if args.sync and args.hub_only:
    parser.error('Choose sync or hub-only')
for source in ('office.css', 'office.js'):
    data = (hub / 'office' / source).read_bytes()
    targets = [hub.parent / 'maxpf/fit/ktc/page', hub.parent / 'nfl-prospect-model/dashboard']
    if args.sync:
        for folder in targets:
            (folder / source).write_bytes(data)
    elif not args.hub_only:
        for folder in targets:
            if (folder / source).read_bytes() != data:
                raise SystemExit(f'Run tools/office.py --sync before rebuilding {folder}')
    if not args.sync:
        pages = [hub / 'ktc-redux', hub / 'nfl-prospect-model']
        if not args.hub_only:
            pages.append(targets[0].parent / 'current')
        for folder in pages:
            if (folder / 'index.html').read_bytes().count(data) != 1:
                raise SystemExit(f'Rebuild {folder} with the matching {source}')
    print(source, 'copied' if args.sync else 'verified')
