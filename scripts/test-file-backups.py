"""Focused recovery smoke checks using disposable directories."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).with_name("backup-files.py")


class FileBackupTest(unittest.TestCase):
    def test_round_trip_and_corruption(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "source"
            for name in ("uploads", "storage", "private-storage"):
                (source / name).mkdir(parents=True)
            (source / "uploads" / "sample.txt").write_text("private data", encoding="utf8")

            def run(*args, check=True):
                return subprocess.run([sys.executable, str(SCRIPT), *map(str, args)],
                                      text=True, capture_output=True, check=check)

            snapshot = Path(run("create", "--source", source, "--destination", root / "backups").stdout.strip())
            run("verify", snapshot)
            run("restore", snapshot, "--destination", root / "restored")
            self.assertEqual((root / "restored/uploads/sample.txt").read_text(encoding="utf8"), "private data")
            self.assertNotEqual(run("restore", snapshot, "--destination", root / "restored", check=False).returncode, 0)
            with (snapshot / "files.tar").open("ab") as archive:
                archive.write(b"corruption")
            self.assertNotEqual(run("verify", snapshot, check=False).returncode, 0)
            self.assertEqual(json.loads((snapshot / "manifest.json").read_text())["format"], 1)


if __name__ == "__main__":
    unittest.main()
