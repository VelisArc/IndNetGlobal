"""Focused paired recovery-point checks using disposable backups."""
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parent


class RecoveryPointTest(unittest.TestCase):
    def test_pair_identity_integrity_and_skew(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            db, files, source, points = (root / name for name in ("db", "files", "source", "points"))
            db.mkdir()
            for name in ("uploads", "storage", "private-storage"):
                (source / name).mkdir(parents=True)
            (source / "uploads" / "sample").write_bytes(b"private")
            subprocess.run([sys.executable, str(SCRIPTS / "backup-files.py"), "create",
                            "--source", str(source), "--destination", str(files)],
                           check=True, capture_output=True)
            now = dt.datetime.now(dt.timezone.utc)
            stamp = now.strftime("%Y%m%dT%H%M%S%f") + "000Z"
            name = f"indnetglobal-{stamp}.dump"
            contents = b"database archive"
            digest = hashlib.sha256(contents).hexdigest()
            (db / name).write_bytes(contents)
            (db / (name + ".sha256")).write_text(f"{digest}  {name}\n", encoding="ascii")
            (db / (name + ".json")).write_text(json.dumps({"database": "indnetglobal", "file": name,
                "sha256": digest, "bytes": len(contents), "tables": 1}), encoding="utf8")
            (db / f"indnetglobal-{stamp}.toc").write_text("TABLE DATA public example\n", encoding="utf8")
            env = dict(os.environ, BACKUP_DIR=str(db), FILE_BACKUP_DIR=str(files),
                       RECOVERY_POINT_DIR=str(points), DB_NAME="indnetglobal", MIN_TABLES="1",
                       RECOVERY_MAX_AGE_HOURS="36", RECOVERY_MAX_SKEW_HOURS="6")

            def run(*args, check=True):
                return subprocess.run([sys.executable, str(SCRIPTS / "recovery-point.py"), *map(str, args)],
                                      env=env, capture_output=True, text=True, check=check)

            point = Path(run("create").stdout.strip())
            self.assertEqual(point, Path(run("create").stdout.strip()))
            run("verify", point)
            data = json.loads(point.read_text(encoding="utf8"))
            self.assertEqual(data["database_snapshot"], name)
            # Verification keeps the original pair even when a newer file backup exists.
            old_file = files / data["file_snapshot"]
            newer = files / ("files-99990101T000000Z-" + "a" * 32)
            shutil.copytree(old_file, newer)
            run("verify", point)
            self.assertNotEqual(run("create", check=False).returncode, 0)
            shutil.rmtree(newer)
            too_old = files / ("files-" + (now - dt.timedelta(hours=8)).strftime("%Y%m%dT%H%M%SZ") + "-" + "b" * 32)
            old_file.rename(too_old)
            self.assertNotEqual(run("create", check=False).returncode, 0)
            too_old.rename(old_file)
            (db / name).write_bytes(b"corruption")
            self.assertNotEqual(run("verify", point, check=False).returncode, 0)
            (db / name).write_bytes(contents)
            data["file_snapshot"] = "../outside"
            point.write_text(json.dumps(data), encoding="utf8")
            self.assertNotEqual(run("verify", point, check=False).returncode, 0)


if __name__ == "__main__":
    unittest.main()
