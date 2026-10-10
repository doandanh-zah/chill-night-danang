"""Prepare the two CC0 actor recordings requested for the ghost voice.

Requires ffmpeg. Originals/public HQ preview are retained in ignored raw/.
Download hashes pin the reviewed files; no account or API key is required.
"""
from pathlib import Path
import hashlib
import subprocess
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'raw/female-ghost-voices'
RAW.mkdir(parents=True, exist_ok=True)

SOURCES = [
    ('cry-source.mp3',
     'https://cdn.freesound.org/previews/172/172738_3223507-hq.mp3',
     'f199c9b1365730331e82d60c465a41ecfb3c7674754ab0cb7138f3c285a9589b',
     'femalecry.mp3',
     'highpass=f=100,lowpass=f=6500,loudnorm=I=-23:TP=-3:LRA=9,'
     'afade=t=in:d=0.15,afade=t=out:st=26:d=0.5'),
    ('laugh-source.ogg',
     'https://opengameart.org/sites/default/files/ghostly_cackle_laugh_1.ogg',
     '4a19209b028d465425fce94951e66d6c3e94bfd1fe40ada5475dcafddceda183',
     'femalelaugh.mp3',
     'highpass=f=100,lowpass=f=7000,loudnorm=I=-21:TP=-3:LRA=9,'
     'afade=t=in:d=0.04,afade=t=out:st=3.95:d=0.24'),
]

for filename, url, digest, output, filters in SOURCES:
    source = RAW / filename
    data = source.read_bytes() if source.exists() else urllib.request.urlopen(url, timeout=30).read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise SystemExit(f'Source changed; review before importing: {url}')
    if not source.exists():
        source.write_bytes(data)
    target = ROOT / 'public/assets/sfx' / output
    subprocess.run([
        'ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', str(source),
        '-af', filters, '-ar', '44100', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '96k', str(target),
    ], check=True)
    print(output, target.stat().st_size, 'bytes', hashlib.sha256(target.read_bytes()).hexdigest())
