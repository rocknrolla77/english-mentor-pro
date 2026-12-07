"""Pack or verify the committed public snapshot, independent of macOS tar metadata."""
import argparse
import gzip
import hashlib
import io
import pathlib
import re
import stat
import tarfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=pathlib.Path)
parser.add_argument("manifest", type=pathlib.Path)
parser.add_argument("archive", type=pathlib.Path)
parser.add_argument("--verify", action="store_true")
args = parser.parse_args()
blocked = re.compile(r"^(?:\._.*|\.DS_Store|__MACOSX|\.AppleDouble|\.LSOverride|\.Spotlight-V100|\.Trashes|\.fseventsd|\.git|data|models|private-config|backups?|\.runtime|node_modules)$", re.I)

def safe_name(name):
    parts = name.split("/")
    return all(p and p not in (".", "..") and not blocked.fullmatch(p)
               and (not p.startswith(".env") or p == ".env.example")
               and not re.search(r"\.(sqlite3?|db|pem|key|log)($|[-.])", p, re.I)
               for p in parts) and "\\" not in name

expected = {}
for line in args.manifest.read_text(encoding="utf-8").splitlines():
    digest, name = line.split("  ", 1)
    if not re.fullmatch(r"[0-9a-f]{64}", digest) or not safe_name(name) or name in expected:
        raise ValueError("Invalid manifest entry")
    expected[name] = digest
root = "english-mentor-pro/"

def checksum(content):
    return hashlib.sha256(content).hexdigest()

def verify():
    with tarfile.open(args.archive, "r:gz") as archive:
        found = set()
        for entry in archive:
            relative = entry.name.removeprefix(root)
            if (not entry.name.startswith(root) or not safe_name(relative)
                or relative not in expected or relative in found
                or not entry.isfile() or entry.type != tarfile.REGTYPE
                or entry.uid or entry.gid or entry.uname or entry.gname
                or entry.mtime or entry.pax_headers
                or entry.mode not in (0o644, 0o755)):
                raise ValueError("Unexpected archive entry: " + entry.name)
            if checksum(archive.extractfile(entry).read()) != expected[relative]:
                raise ValueError("Archive content hash differs: " + relative)
            found.add(relative)
        if found != set(expected):
            raise ValueError("Archive file list does not match manifest")
    print(f"Verified {len(found)} regular files and their SHA-256 hashes")

if not args.verify:
    with args.archive.open("xb") as output, gzip.GzipFile(filename="", fileobj=output, mode="wb", mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode="w", format=tarfile.USTAR_FORMAT) as archive:
            for relative in sorted(expected):
                source = args.source / relative
                if any((args.source / pathlib.Path(*pathlib.PurePosixPath(relative).parts[:n])).is_symlink()
                       for n in range(1, len(pathlib.PurePosixPath(relative).parts) + 1)):
                    raise ValueError("Symlink in snapshot: " + relative)
                mode = source.stat().st_mode
                if not stat.S_ISREG(mode):
                    raise ValueError("Snapshot entry is not a regular file: " + relative)
                content = source.read_bytes()
                if checksum(content) != expected[relative]:
                    raise ValueError("Snapshot content hash differs: " + relative)
                entry = tarfile.TarInfo(root + relative)
                entry.mode = 0o755 if mode & stat.S_IXUSR else 0o644
                entry.size = len(content)
                archive.addfile(entry, io.BytesIO(content))
verify()
