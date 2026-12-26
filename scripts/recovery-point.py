#!/usr/bin/env python3
"""Record and verify paired database/file recovery windows without touching live data."""
import argparse
import datetime as dt
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("recovery_audit", HERE / "audit-recovery.py")
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)
UTC = dt.timezone.utc


def settings():
    database = os.environ.get("DB_NAME", "indnetglobal")
    if not re.fullmatch(r"[a-zA-Z_][a-zA-Z0-9_-]*", database):
        raise ValueError("Invalid DB_NAME")
    minimum = int(os.environ.get("MIN_TABLES", "50"))
    age = float(os.environ.get("RECOVERY_MAX_AGE_HOURS", "36"))
    skew = float(os.environ.get("RECOVERY_MAX_SKEW_HOURS", "6"))
    if minimum < 1 or not 0 < age <= 8760 or not 0 < skew <= 8760:
        raise ValueError("Invalid recovery limits")
    return (database, minimum, age, skew,
            Path(os.environ.get("BACKUP_DIR", "/var/backups/indnet")),
            Path(os.environ.get("FILE_BACKUP_DIR", "/var/backups/indnet-files")),
            Path(os.environ.get("RECOVERY_POINT_DIR", "/var/lib/indnetglobal/recovery-points")))


def timestamps(db_name, file_name, database):
    db_stamp = db_name[len(database) + 1:][:15]
    file_stamp = file_name[6:21]
    return tuple(dt.datetime.strptime(s, "%Y%m%dT%H%M%S").replace(tzinfo=UTC)
                 for s in (db_stamp, file_stamp))


def point_name(db_name, file_name):
    key = hashlib.sha256((db_name + "\n" + file_name).encode()).hexdigest()
    return "point-" + key + ".json"


def inspect(config, db_name=None, file_name=None, historical=False):
    database, minimum, age, skew, db_dir, files_dir, _ = config
    now = dt.datetime.now(UTC)
    # The audit validates names, regular files, hashes and manifests before use.
    db = audit.db_snapshot(db_dir, database, minimum, float("inf") if historical else age,
                           now, db_name + ".sha256" if db_name else None)
    files = audit.file_snapshot(files_dir, float("inf") if historical else age, now, file_name)
    a, b = timestamps(db["snapshot"], files["snapshot"], database)
    seconds = abs((a - b).total_seconds())
    if seconds > skew * 3600 and not historical:
        raise ValueError(f"Snapshot times differ by {seconds / 3600:.2f} hours")
    return {"format": 1, "database": database, "database_snapshot": db["snapshot"],
            "database_sha256": db["sha256"], "file_snapshot": files["snapshot"],
            "file_manifest_sha256": files["manifest_sha256"], "skew_seconds": int(seconds)}


def read_point(point):
    if point.is_symlink() or not point.is_file():
        raise ValueError("Recovery point must be a regular file")
    data = json.loads(point.read_text(encoding="utf8"))
    if not isinstance(data, dict) or data.get("format") != 1:
        raise ValueError("Unsupported recovery point")
    return data


def verify_point(config, point):
    data = read_point(point)
    database = config[0]
    db_name, file_name = data.get("database_snapshot"), data.get("file_snapshot")
    if (data.get("database") != database or not isinstance(db_name, str)
            or not isinstance(file_name, str) or point.name != point_name(db_name, file_name)):
        raise ValueError("Recovery point identity mismatch")
    actual = inspect(config, db_name, file_name, historical=True)
    if any(data.get(key) != value for key, value in actual.items()):
        raise ValueError("Recovery point contents differ from verified snapshots")
    return data


def create(config):
    data = inspect(config)
    dest = config[-1]
    if dest.is_symlink():
        raise ValueError("Recovery point directory cannot be a symlink")
    resolved = dest.resolve()
    for source in (config[4].resolve(), config[5].resolve()):
        if resolved == source or source in resolved.parents or resolved in source.parents:
            raise ValueError("Recovery point directory must be separate from backup directories")
    dest.mkdir(parents=True, exist_ok=True, mode=0o700)
    dest.chmod(0o700)
    target = dest / point_name(data["database_snapshot"], data["file_snapshot"])
    data["created_at"] = dt.datetime.now(UTC).isoformat()
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf8", dir=dest, prefix=".pending-",
                                     delete=False) as stream:
        temp = Path(stream.name)
        json.dump(data, stream, sort_keys=True)
        stream.write("\n")
        stream.flush()
        os.fsync(stream.fileno())
    try:
        temp.chmod(0o600)
        try:
            os.link(temp, target)  # Publish without overwriting a concurrent creator.
        except FileExistsError:
            verify_point(config, target)
    finally:
        temp.unlink(missing_ok=True)
    return target


def drill(config, point):
    data = verify_point(config, point)
    env = os.environ.copy()
    env.update(DB_NAME=config[0], BACKUP_DIR=str(config[4]), MIN_TABLES=str(config[1]),
               BACKUP_SNAPSHOT=data["database_snapshot"])
    # The database drill creates and drops only its own uniquely named database.
    subprocess.run(["bash", str(HERE / "restore-drill.sh")], env=env, check=True)
    with tempfile.TemporaryDirectory(prefix="indnet-file-drill-") as scratch:
        subprocess.run([sys.executable, str(HERE / "backup-files.py"), "restore",
                        str(config[5] / data["file_snapshot"]), "--destination",
                        str(Path(scratch) / "files")], env=env, check=True)


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("create")
    for command in ("verify", "drill"):
        sub.add_parser(command).add_argument("point", type=Path)
    args = parser.parse_args()
    try:
        config = settings()
        if args.command == "create":
            print(create(config))
        elif args.command == "verify":
            verify_point(config, args.point)
            print("Recovery point verified")
        else:
            drill(config, args.point)
            print("Isolated database and file recovery drill passed")
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as error:
        print(f"Recovery point failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
