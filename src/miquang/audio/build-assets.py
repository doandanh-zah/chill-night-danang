"""Rebuild redistributable excerpts from already downloaded source recordings.
Usage: python3 src/miquang/audio/build-assets.py /absolute/source-cache
Never installs dependencies; requires ffmpeg/ffprobe. See SOURCES.json for URLs.
"""
import hashlib,json,pathlib,subprocess,sys
raw=pathlib.Path(sys.argv[1]);out=pathlib.Path(__file__).parent/'assets'
cc0='https://creativecommons.org/publicdomain/zero/1.0/'
specs=[
 ('river','river.wav','park.html','Thimras','Park ambiences - river','https://opengameart.org/content/park-ambiences','https://opengameart.org/sites/default/files/park_ambience_river.wav',20,24,-25,-9,'Field recording in Adelaide; generic river texture, not a recording of the Han River.'),
 ('wind','wind.wav','park.html','Thimras','Park ambiences - wind','https://opengameart.org/content/park-ambiences','https://opengameart.org/sites/default/files/park_ambience_wind.wav',12,28,-27,-9,'Field recording in Adelaide; generic outdoor wind, not Vietnamese location evidence.'),
 ('fire','fire.mp3','fire.html','Joseph Sardin','Big Branching Fire #1','https://bigsoundbank.com/big-branching-fire-1-s0987.html','https://bigsoundbank.com/UPLOAD/mp3/0987.mp3',4,18,-27,-9,'Real wood fire texture; not a literal recording of a charcoal stove.'),
 ('motorbike','motorbike.mp3','motorbike.html','Joseph Sardin','Scooter Passage','https://bigsoundbank.com/scooter-qui-passe-s0533.html','https://bigsoundbank.com/UPLOAD/mp3/0533.mp3',0,6,-21,-6,'Outdoor scooter pass-by recording, not a complete three-to-five-bike convoy recording.'),
 ('simmer','239005.mp3','239005.html','squashy555','kettle boiling.wav','https://freesound.org/people/squashy555/sounds/239005/','https://cdn.freesound.org/previews/239/239005_1149179-hq.mp3',12,16,-25,-9,'Electric kettle middle section used as pot simmer texture; no charcoal/kitchen authenticity claim.'),
]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
entries=[]
for name,filename,html,author,title,url,download,start,duration,lufs,tp,note in specs:
 p=raw/filename;dest=out/(name+'.mp3')
 filt=f'highpass=f=75,lowpass=f=6500,loudnorm=I={lufs}:TP={tp}:LRA=8,afade=t=in:st=0:d=0.25,afade=t=out:st={duration-.25}:d=0.25'
 command=['ffmpeg','-v','error','-y','-ss',str(start),'-i',str(p),'-t',str(duration),'-ac','1','-ar','24000','-af',filt,'-b:a','56k',str(dest)]
 subprocess.run(command,check=True)
 entries.append(dict(id=name,file='assets/'+dest.name,author=author,title=title,sourceURL=url,downloadURL=download,license='CC0-1.0',licenseURL=cc0,sourceSHA256=sha(p),licensePageSHA256=sha(raw/html),derivedSHA256=sha(dest),bytes=dest.stat().st_size,edit=dict(start=start,duration=duration,channels=1,sampleRate=24000,bitrate='56k',filter=filt),note=note))
(pathlib.Path(__file__).parent/'SOURCES.json').write_text(json.dumps(dict(verifiedDate='2026-11-09',externalRuntimeRequests=False,assets=entries),indent=2)+'\n')
print(json.dumps({'assets':len(entries),'bytes':sum(x['bytes'] for x in entries)},indent=2))
