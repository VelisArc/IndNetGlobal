"""Focused checks for recovery audit failure reporting."""
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parent


class RecoveryAuditTest(unittest.TestCase):
    def test_valid_corrupt_and_required_replica(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            db, files, source = root / "db", root / "files", root / "source"
            db.mkdir()
            for name in ("uploads", "storage", "private-storage"):
                (source / name).mkdir(parents=True)
            (source / "uploads" / "sample").write_bytes(b"private")
            subprocess.run([sys.executable, str(SCRIPTS / "backup-files.py"), "create",
                            "--source", str(source), "--destination", str(files)],
                           check=True, capture_output=True)
            stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%S%f") + "000Z"
            base = f"indnetglobal-{stamp}.dump"
            data = b"database archive"
            digest = hashlib.sha256(data).hexdigest()
            (db / base).write_bytes(data)
            (db / (base + ".sha256")).write_text(f"{digest}  {base}\n", encoding="ascii")
            (db / (base + ".json")).write_text(json.dumps({
                "database": "indnetglobal", "file": base, "sha256": digest,
                "bytes": len(data), "tables": 1}), encoding="utf8")
            (db / f"indnetglobal-{stamp}.toc").write_text("TABLE DATA public example\n", encoding="utf8")
            env = os.environ.copy()
            for key in ("DB_BACKUP_REPLICA_MOUNT", "FILE_BACKUP_REPLICA_MOUNT"):
                env.pop(key, None)
            env.update(BACKUP_DIR=str(db), FILE_BACKUP_DIR=str(files), DB_NAME="indnetglobal",
                       MIN_TABLES="1", RECOVERY_MAX_AGE_HOURS="36", RECOVERY_REQUIRE_REPLICAS="false")

            def audit():
                result = subprocess.run([sys.executable, str(SCRIPTS / "audit-recovery.py")],
                                        env=env, text=True, capture_output=True)
                return result.returncode, json.loads(result.stdout)

            code, report = audit()
            self.assertEqual(code, 0, report)
            self.assertTrue(report["results"]["files_replica"]["skipped"])
            env["RECOVERY_REQUIRE_REPLICAS"] = "true"
            code, report = audit()
            self.assertNotEqual(code, 0)
            self.assertFalse(report["results"]["database_replica"]["ok"])
            env["RECOVERY_REQUIRE_REPLICAS"] = "false"
            (db / base).write_bytes(b"corrupt")
            code, report = audit()
            self.assertNotEqual(code, 0)
            self.assertIn("checksum", report["results"]["database"]["error"])


if __name__ == "__main__":
    unittest.main()
