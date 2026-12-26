"""Create a verified AES-encrypted source and local-secret ZIP outside the repository.

Requires pyzipper==0.4.0. Run with --output and --password-file in separate
directories outside the repository. The password is never passed on the command line.
"""
import argparse
import os
from pathlib import Path
import secrets
import subprocess
import sys

import pyzipper


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--password-file', required=True, type=Path)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    output, password_file = args.output.resolve(), args.password_file.resolve()
    if any(p.is_relative_to(root) for p in (output, password_file)) or output.parent == password_file.parent:
        parser.error('Use separate directories outside the repository for the archive and password')
    if not output.parent.is_dir() or not password_file.parent.is_dir():
        parser.error('Both destination directories must already exist')
    listed = subprocess.check_output(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '-z'], cwd=root)
    paths = {Path(os.fsdecode(p)) for p in listed.split(b'\0') if p}
    excluded = {'.git', 'node_modules', '.next', 'dist', 'coverage', '.open-next', '.wrangler', '.audit', '__pycache__'}
    for directory, dirs, files in os.walk(root, followlinks=False):
        dirs[:] = [d for d in dirs if d not in excluded and not (Path(directory) / d).is_symlink()]
        for name in files:
            path = Path(directory) / name
            relative = path.relative_to(root)
            if (relative.parts[0] == 'secrets' or name == '.env' or name.startswith('.env.')
                    or path.suffix.lower() in {'.pem', '.key', '.p12', '.pfx'}):
                paths.add(relative)
    files = []
    for relative in sorted(paths):
        path = root / relative
        if path.is_symlink() or not path.resolve().is_relative_to(root) or not path.is_file():
            raise RuntimeError(f'Unsafe or missing file: {relative}')
        files.append((path, relative.as_posix()))
    password = secrets.token_urlsafe(36).encode('ascii')
    created_password = created_archive = False
    try:
        fd = os.open(password_file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        os.close(fd)
        created_password = True
        if os.name == 'nt':
            account = subprocess.check_output(['whoami'], text=True).strip()
            subprocess.run(['icacls', str(password_file), '/inheritance:r', '/grant:r', f'{account}:(R,W)'],
                           check=True, stdout=subprocess.DEVNULL)
        with output.open('xb') as stream:
            created_archive = True
            with pyzipper.AESZipFile(stream, 'w', compression=pyzipper.ZIP_DEFLATED,
                                      encryption=pyzipper.WZ_AES) as archive:
                archive.setpassword(password)
                archive.setencryption(pyzipper.WZ_AES, nbits=256)
                for path, name in files:
                    archive.write(path, name)
        with pyzipper.AESZipFile(output) as archive:
            archive.setpassword(password)
            if archive.testzip() is not None:
                raise RuntimeError('Archive integrity verification failed')
        password_file.write_bytes(password + b'\n')
    except BaseException:
        if created_archive:
            output.unlink(missing_ok=True)
        if created_password:
            password_file.unlink(missing_ok=True)
        raise
    print(f'Verified AES-256 archive: {output} ({len(files)} files)')
    print(f'Password saved separately: {password_file}. Move it to a password manager.')


if __name__ == '__main__':
    main()
