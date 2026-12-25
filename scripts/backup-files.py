#!/usr/bin/env python3
"""Snapshot private runtime files, verify them, and restore into a new directory."""
import argparse
import contextlib
import datetime
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import tarfile
import tempfile
import uuid

if os.name == "nt":
    import msvcrt
else:
    import fcntl

ROOTS = ("uploads", "storage", "private-storage")
NAME = re.compile(r"files-[0-9]{8}T[0-9]{6}Z-[0-9a-f]{32}")
CHUNK = 1024 * 1024


def digest(stream):
    h = hashlib.sha256()
    for chunk in iter(lambda: stream.read(CHUNK), b""):
        h.update(chunk)
    return h.hexdigest()


def file_digest(path):
    with path.open("rb") as stream:
        return digest(stream)


class HashReader:
    def __init__(self, stream):
        self.stream = stream
        self.hash = hashlib.sha256()

    def read(self, size=-1):
        data = self.stream.read(size)
        self.hash.update(data)
        return data


@contextlib.contextmanager
def locked(directory):
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (directory / ".files-backup.lock").open("a+b") as lock:
        if os.name == "nt":
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def snapshot(source, destination, retain):
    source, destination = source.resolve(), destination.resolve()
    if destination == source or source in destination.parents or destination in source.parents:
        raise ValueError("Source and backup directories must be separate")
    if retain < 1:
        raise ValueError("Retention must be at least one snapshot")
    def walk_error(error):
        raise error

    with locked(destination):
        destination.chmod(0o700)
        name = "files-" + datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ-") + uuid.uuid4().hex
        with tempfile.TemporaryDirectory(prefix=".pending-", dir=destination) as work:
            work = Path(work)
            entries = {}
            for root in ROOTS:
                base = source / root
                if not base.is_dir() or base.is_symlink():
                    raise ValueError(f"Missing or unsafe source directory: {root}")
            with tarfile.open(work / "files.tar", "w") as archive:
                for root in ROOTS:
                    base = source / root
                    for parent, dirs, files in os.walk(base, followlinks=False, onerror=walk_error):
                        for directory in dirs:
                            if (Path(parent) / directory).is_symlink():
                                raise ValueError("Symlink in source tree")
                        for filename in sorted(files):
                            path = Path(parent) / filename
                            relative = path.relative_to(source).as_posix()
                            if path.is_symlink():
                                raise ValueError("Symlink in source tree")
                            fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0))
                            with os.fdopen(fd, "rb") as stream:
                                before = os.fstat(stream.fileno())
                                if not stat.S_ISREG(before.st_mode):
                                    raise ValueError("Non-regular source file")
                                reader = HashReader(stream)
                                info = tarfile.TarInfo(relative)
                                info.size, info.mode = before.st_size, 0o600
                                archive.addfile(info, reader)
                                after = os.fstat(stream.fileno())
                                if (before.st_size, before.st_mtime_ns, before.st_ctime_ns) != (after.st_size, after.st_mtime_ns, after.st_ctime_ns):
                                    raise ValueError("Source file changed during backup; retry")
                                entries[relative] = {"size": info.size, "sha256": reader.hash.hexdigest()}
            manifest = {"format": 1, "roots": ROOTS, "files": entries,
                        "archive_sha256": file_digest(work / "files.tar")}
            (work / "manifest.json").write_text(json.dumps(manifest, sort_keys=True), encoding="utf8")
            verify(work)
            for item in work.iterdir():
                item.chmod(0o600)
            # Publish a complete directory on the same filesystem.
            os.rename(work, destination / name)
        completed = sorted((p for p in destination.iterdir()
                            if NAME.fullmatch(p.name) and p.is_dir() and not p.is_symlink()),
                           key=lambda p: p.name, reverse=True)
        for old in completed[retain:]:
            verify(old)  # Never remove unrecognized or damaged snapshots automatically.
            shutil.rmtree(old)
        return destination / name


def member_path(name):
    parts = PurePosixPath(name).parts
    if (not parts or parts[0] not in ROOTS or len(parts) < 2
            or any(p in (".", "..") or "\\" in p or ":" in p for p in parts)
            or "/".join(parts) != name):
        raise ValueError("Unsafe archive member")
    return parts


def verify(directory, output=None):
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf8"))
    if manifest.get("format") != 1 or manifest.get("roots") != list(ROOTS):
        raise ValueError("Unsupported manifest")
    if file_digest(directory / "files.tar") != manifest.get("archive_sha256"):
        raise ValueError("Archive checksum mismatch")
    expected = manifest["files"]
    seen = set()
    with tarfile.open(directory / "files.tar", "r:") as archive:
        for member in archive:
            parts = member_path(member.name)
            if not member.isfile() or member.name in seen or member.name not in expected:
                raise ValueError("Unexpected archive member")
            seen.add(member.name)
            entry = expected[member.name]
            if member.size != entry["size"]:
                raise ValueError("File size mismatch")
            with archive.extractfile(member) as stream:
                if output is None:
                    actual = digest(stream)
                else:
                    target = output.joinpath(*parts)
                    target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                    h = hashlib.sha256()
                    with target.open("xb") as dest:
                        target.chmod(0o600)
                        for chunk in iter(lambda: stream.read(CHUNK), b""):
                            dest.write(chunk)
                            h.update(chunk)
                    actual = h.hexdigest()
                if actual != entry["sha256"]:
                    raise ValueError("File checksum mismatch")
    if seen != set(expected):
        raise ValueError("Archive is missing files")
    return len(seen)


def replicate(source, destination):
    source, destination = source.resolve(), destination.resolve()
    if not NAME.fullmatch(source.name) or not destination.is_dir():
        raise ValueError("A named snapshot and existing destination are required")
    if source.stat().st_dev == destination.stat().st_dev:
        raise ValueError("Replication destination must be on a separate filesystem")
    verify(source)
    with locked(destination):
        final = destination / source.name
        if final.exists():
            verify(final)
            if file_digest(final / "manifest.json") != file_digest(source / "manifest.json"):
                raise ValueError("Destination snapshot differs")
            return final
        with tempfile.TemporaryDirectory(prefix=".pending-", dir=destination) as work:
            work = Path(work)
            for name in ("files.tar", "manifest.json"):
                shutil.copyfile(source / name, work / name)
                (work / name).chmod(0o600)
            verify(work)
            os.rename(work, final)
        return final


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    create = sub.add_parser("create")
    create.add_argument("--source", type=Path, required=True)
    create.add_argument("--destination", type=Path, required=True)
    create.add_argument("--retain", type=int, default=14)
    check = sub.add_parser("verify")
    check.add_argument("snapshot", type=Path)
    restore = sub.add_parser("restore")
    restore.add_argument("snapshot", type=Path)
    restore.add_argument("--destination", type=Path, required=True)
    copy = sub.add_parser("replicate")
    copy.add_argument("snapshot", type=Path)
    copy.add_argument("--destination", type=Path, required=True)
    args = parser.parse_args()
    if args.command == "create":
        print(snapshot(args.source, args.destination, args.retain))
    elif args.command == "verify":
        print(f"Verified {verify(args.snapshot)} files")
    elif args.command == "replicate":
        print(replicate(args.snapshot, args.destination))
    else:
        source = args.snapshot.resolve()
        dest = args.destination.resolve()
        live = Path(os.environ.get("FILE_BACKUP_SOURCE", "/opt/indnetglobal/shared")).resolve()
        if dest == source or source in dest.parents or dest == live or live in dest.parents:
            raise ValueError("Restore destination must be outside the snapshot and live shared directory")
        verify(source)
        dest.mkdir(mode=0o700)  # Refuse existing destinations, including live data.
        try:
            for root in ROOTS:
                (dest / root).mkdir(mode=0o700)
            count = verify(source, dest)
        except BaseException:
            shutil.rmtree(dest)
            raise
        print(f"Restored {count} files to {dest}")


if __name__ == "__main__":
    main()
