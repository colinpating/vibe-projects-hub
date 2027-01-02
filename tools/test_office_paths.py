"""Exercise the shared navigation tool without writing to real checkouts."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


class OfficePaths(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.hub = self.root / 'hub'
        for folder in ('tools', 'office', 'nfl-prospect-model'):
            (self.hub / folder).mkdir(parents=True)
        shutil.copy(Path(__file__).with_name('office.py'), self.hub / 'tools')
        for ext in ('css', 'js'):
            (self.hub / 'office' / f'office.{ext}').write_text(ext)
        self.page = self.hub / 'nfl-prospect-model/index.html'
        self.page.write_text('css js')

    def office(self, *args, override='', error=None):
        result = subprocess.run(
            [sys.executable, '-I', 'tools/office.py', *args], cwd=self.hub,
            env=dict(os.environ, PROSPECT_ROOT=override), text=True, capture_output=True,
        )
        if error:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(error, result.stderr)
        else:
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_both_spellings_sync_and_verify(self):
        for name in ('NFL-prospect-model', 'nfl-prospect-model'):
            folder = self.root / name / 'dashboard'
            folder.mkdir(parents=True)
            self.office(error='--sync')
            self.office('--sync')
            self.office()
            (folder / 'office.js').write_text('stale')
            self.office(error='--sync')
            shutil.rmtree(folder.parent)

    def test_select_one_checkout(self):
        upper = self.root / 'NFL-prospect-model'
        (upper / 'dashboard').mkdir(parents=True)
        lower = self.root / 'nfl-prospect-model'
        if not lower.exists():
            (lower / 'dashboard').mkdir(parents=True)
            self.office('--sync', error='PROSPECT_ROOT')
            self.assertFalse((lower / 'dashboard/office.js').exists())
        self.office('--sync', override='../missing', error='Missing prospect dashboard folder')
        self.office('--sync', override='../NFL-prospect-model')
        self.office('--prospect-root', str(upper), override='../missing')

    def test_hub_only_bypasses_missing_checkout_but_checks_html(self):
        self.office(error='PROSPECT_ROOT')
        self.office('--hub-only', override='../missing')
        self.page.write_text('css js js')
        self.office('--hub-only', error='office.js')


if __name__ == '__main__':
    unittest.main()
