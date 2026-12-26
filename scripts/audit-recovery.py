#!/usr/bin/env python3
"""Read-only integrity and freshness audit for IndNetGlobal recovery snapshots."""
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

UTC = dt.timezone.utc
FILE_NAME = re.compile(r"files-(\d{8}T\d{6}Z)-[0-9a-f]{32}")
CHUNK = 1024 * 1024


def regular(path):
    if path.is_symlink() or not path.is_file():
        raise ValueError(f"Missing or unsafe file: {path.name}")
    return path


def sha256(path):
    digest = hashlib.sha256()
    with regular(path).open("rb") as stream:
        for block in iter(lambda: stream.read(CHUNK), b""):
            digest.update(block)
    return digest.hexdigest()


def fresh(stamp, max_hours, now):
    age = (now - stamp).total_seconds() / 3600
    if age < -0.1 or age > max_hours:
        raise ValueError(f"Snapshot age outside allowed range: {age:.1f} hours")
    return round(age, 2)


def db_snapshot(directory, database, min_tables, max_hours, now, marker_name=None):
    if directory.is_symlink():
        raise ValueError("Database snapshot directory cannot be a symlink")
    pattern = re.compile(re.escape(database) + r"-(\d{8}T\d{15}Z)\.dump\.sha256")
    if marker_name is not None and not pattern.fullmatch(marker_name):
        raise ValueError("Invalid database snapshot name")
    candidates = [(pattern.fullmatch(p.name), p) for p in directory.iterdir()
                  if marker_name is None or p.name == marker_name]
    candidates = [(m, p) for m, p in candidates if m]
    if not candidates:
        raise ValueError("No completed database snapshot")
    match, marker = max(candidates, key=lambda item: item[1].name)
    stamp = dt.datetime.strptime(match[1][:15], "%Y%m%dT%H%M%S").replace(tzinfo=UTC)
    age = fresh(stamp, max_hours, now)
    archive = directory / marker.name.removesuffix(".sha256")
    expected = regular(marker).read_text(encoding="ascii").strip()
    digest = sha256(archive)
    if expected != f"{digest}  {archive.name}":
        raise ValueError("Database checksum mismatch")
    manifest = json.loads(regular(directory / (archive.name + ".json")).read_text(encoding="utf8"))
    if (not isinstance(manifest, dict)
            or manifest.get("database") != database or manifest.get("file") != archive.name
            or manifest.get("sha256") != digest or manifest.get("bytes") != archive.stat().st_size
            or type(manifest.get("tables")) is not int or manifest["tables"] < min_tables):
        raise ValueError("Database manifest mismatch")
    toc = regular(directory / f"{database}-{match[1]}.toc")
    with toc.open(encoding="utf8") as stream:
        tables = sum("TABLE DATA" in line for line in stream)
    if tables != manifest["tables"]:
        raise ValueError("Database table count mismatch")
    return {"snapshot": archive.name, "age_hours": age, "sha256": digest, "tables": tables}


def file_snapshot(directory, max_hours, now, snapshot_name=None):
    if directory.is_symlink():
        raise ValueError("File snapshot directory cannot be a symlink")
    if snapshot_name is not None and not FILE_NAME.fullmatch(snapshot_name):
        raise ValueError("Invalid file snapshot name")
    candidates = [(FILE_NAME.fullmatch(p.name), p) for p in directory.iterdir()
                  if snapshot_name is None or p.name == snapshot_name]
    candidates = [(m, p) for m, p in candidates if m and not p.is_symlink() and p.is_dir()]
    if not candidates:
        raise ValueError("No completed file snapshot")
    match, snapshot = max(candidates, key=lambda item: item[1].name)
    stamp = dt.datetime.strptime(match[1], "%Y%m%dT%H%M%SZ").replace(tzinfo=UTC)
    age = fresh(stamp, max_hours, now)
    regular(snapshot / "manifest.json")
    regular(snapshot / "files.tar")
    verifier = Path(__file__).resolve().with_name("backup-files.py")
    subprocess.run([sys.executable, str(verifier), "verify", str(snapshot)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    return {"snapshot": snapshot.name, "age_hours": age,
            "manifest_sha256": sha256(snapshot / "manifest.json")}


def replica_root(value, local):
    root = Path(value).resolve(strict=True)
    if not root.is_dir() or not os.path.ismount(root):
        raise ValueError("Replica path is not a mounted filesystem")
    if root.stat().st_dev == local.stat().st_dev:
        raise ValueError("Replica and local backup share a filesystem")
    return root


def main():
    now = dt.datetime.now(UTC)
    results = {}
    errors = []
    try:
        max_hours = float(os.environ.get("RECOVERY_MAX_AGE_HOURS", "36"))
        if not 0 < max_hours <= 8760:
            raise ValueError("RECOVERY_MAX_AGE_HOURS must be between 0 and 8760")
        database = os.environ.get("DB_NAME", "indnetglobal")
        if not re.fullmatch(r"[a-zA-Z_][a-zA-Z0-9_-]*", database):
            raise ValueError("Invalid DB_NAME")
        min_tables = int(os.environ.get("MIN_TABLES", "50"))
        if min_tables < 1:
            raise ValueError("MIN_TABLES must be positive")
        require = os.environ.get("RECOVERY_REQUIRE_REPLICAS", "false").lower()
        if require not in ("true", "false"):
            raise ValueError("RECOVERY_REQUIRE_REPLICAS must be true or false")
    except ValueError as error:
        print(json.dumps({"ok": False, "error": str(error)}))
        return 1

    def check(name, operation):
        try:
            results[name] = {"ok": True, **operation()}
        except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as error:
            results[name] = {"ok": False, "error": str(error)}
            errors.append(name)

    db_dir = Path(os.environ.get("BACKUP_DIR", "/var/backups/indnet"))
    files_dir = Path(os.environ.get("FILE_BACKUP_DIR", "/var/backups/indnet-files"))
    check("database", lambda: db_snapshot(db_dir, database, min_tables, max_hours, now))
    check("files", lambda: file_snapshot(files_dir, max_hours, now))
    for name, variable, local, operation in (
        ("database_replica", "DB_BACKUP_REPLICA_MOUNT", db_dir,
         lambda root: db_snapshot(root / "indnet-db", database, min_tables, max_hours, now)),
        ("files_replica", "FILE_BACKUP_REPLICA_MOUNT", files_dir,
         lambda root: file_snapshot(root, max_hours, now)),
    ):
        value = os.environ.get(variable)
        if value:
            check(name, lambda v=value, d=local, op=operation: op(replica_root(v, d)))
            primary = results.get("database" if name == "database_replica" else "files", {})
            replica = results[name]
            if primary.get("ok") and replica.get("ok"):
                fingerprint = "sha256" if name == "database_replica" else "manifest_sha256"
                if (primary["snapshot"] != replica["snapshot"]
                        or primary[fingerprint] != replica[fingerprint]):
                    replica.update(ok=False, error="Replica differs from the latest local snapshot")
                    errors.append(name)
        elif require == "true":
            results[name] = {"ok": False, "error": f"{variable} is required"}
            errors.append(name)
        else:
            results[name] = {"skipped": True, "reason": f"{variable} is unset"}
    print(json.dumps({"checked_at": now.isoformat(), "ok": not errors, "results": results}, sort_keys=True))
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
