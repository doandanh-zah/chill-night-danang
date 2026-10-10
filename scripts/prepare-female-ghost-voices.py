"""Prepare CC0 female ghost performances with layered horror sound design.

Requires ffmpeg. Originals/public HQ preview are retained in ignored raw/.
Source hashes pin the reviewed files; no account or API key is required.
Main performances keep their pitch; only the quiet shadow is detuned.
"""
from pathlib import Path
import hashlib
import subprocess
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'raw/female-ghost-voices'
RAW.mkdir(parents=True, exist_ok=True)

SOURCES = [
    ('cry-ghost.mp3',
     'https://cdn.freesound.org/previews/238/238501_3298571-hq.mp3',
     'fa734cd3632f788072029aff242638d53c220df1927e85931147f914aa3a702f'),
    ('laugh-evil.ogg',
     'https://opengameart.org/sites/default/files/evil_cackle_laugh_2.ogg',
     '215caebb11ca96d22eea36a68e16ffcfa7479c835e3927a21fe90a7880c8bc9c'),
    ('laugh-source.ogg',
     'https://opengameart.org/sites/default/files/ghostly_cackle_laugh_1.ogg',
     '4a19209b028d465425fce94951e66d6c3e94bfd1fe40ada5475dcafddceda183'),
]

for filename, url, digest in SOURCES:
    source = RAW / filename
    data = source.read_bytes() if source.exists() else urllib.request.urlopen(url, timeout=30).read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise SystemExit(f'Source changed; review before importing: {url}')
    if not source.exists():
        source.write_bytes(data)

# Reverse echo draws into the first sob; sparse reflections recede afterwards.
# A quiet, slightly sharp double trembles around the original woman's voice.
CRY = (
    '[0:a]aformat=channel_layouts=mono,aresample=44100,'
    'highpass=f=150,lowpass=f=6800,equalizer=f=2600:t=q:w=1:g=2,asplit=4[d][r][s][w];'
    '[d]adelay=900,volume=1[dry];'
    '[r]areverse,aecho=0.8:0.7:180|460|900:0.24|0.16|0.10,areverse,volume=0.22[pre];'
    '[s]asetrate=45202.5,aresample=44100,tremolo=f=4.3:d=0.28,'
    'adelay=957,volume=0.14[shadow];'
    '[w]aecho=0.8:0.7:173|461|971:0.28|0.17|0.10,adelay=900,volume=0.24[wet];'
    '[dry][pre][shadow][wet]amix=inputs=4:normalize=0,'
    'loudnorm=I=-19:TP=-3.5:LRA=10,apad,atrim=duration=10.6,'
    'afade=t=in:d=0.12,afade=t=out:st=9.4:d=1.2[out]'
)

# A sharper cackle answers a delayed second female performance. Short unequal
# reflections avoid a rhythmic echo train. No monster/animal/synthetic voice.
LAUGH = (
    '[0:a]aformat=channel_layouts=mono,aresample=44100,highpass=f=160,lowpass=f=7200,'
    'equalizer=f=3000:t=q:w=1:g=3,asplit=2[d][s];'
    '[d]adelay=120,volume=1[dry];'
    '[s]asetrate=45423,aresample=44100,tremolo=f=7.1:d=0.22,'
    'adelay=177,volume=0.18[shadow];'
    '[1:a]aformat=channel_layouts=mono,aresample=44100,highpass=f=320,lowpass=f=5200,'
    'adelay=1050,volume=0.32[answer];'
    '[dry][shadow][answer]amix=inputs=3:normalize=0,'
    'aecho=0.8:0.8:127|373|811:0.24|0.15|0.08,'
    'loudnorm=I=-18:TP=-3.5:LRA=9,apad,atrim=duration=6.3,'
    'afade=t=in:d=0.035,afade=t=out:st=5.6:d=0.7[out]'
)

for output, inputs, graph in [
    ('femalecry.mp3', ['cry-ghost.mp3'], CRY),
    ('femalelaugh.mp3', ['laugh-evil.ogg', 'laugh-source.ogg'], LAUGH),
]:
    target = ROOT / 'public/assets/sfx' / output
    command = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error']
    for filename in inputs:
        command += ['-i', str(RAW / filename)]
    subprocess.run(command + [
        '-filter_complex', graph, '-map', '[out]', '-ar', '44100', '-ac', '1',
        '-c:a', 'libmp3lame', '-b:a', '96k', str(target),
    ], check=True)
    print(output, target.stat().st_size, 'bytes', hashlib.sha256(target.read_bytes()).hexdigest())
