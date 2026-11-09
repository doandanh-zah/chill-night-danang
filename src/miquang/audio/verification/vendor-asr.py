"""One optional offline CPU ASR check, not an intelligibility approval.
Run in an isolated environment with vosk==0.3.44 and the official small Vietnamese
model. Inputs must be mono16-bit16kHz WAV; maximum90 seconds total. No microphone,
text prompt, restricted vocabulary, network recognition or GPU API is used.
"""
import argparse,hashlib,json,pathlib,time,wave
from importlib.metadata import version
from vosk import Model,KaldiRecognizer,SetLogLevel
p=argparse.ArgumentParser();p.add_argument('--model',required=True);p.add_argument('--report',required=True);p.add_argument('files',nargs='+');args=p.parse_args()
if len(args.files)>2:raise SystemExit('At most two cached input excerpts')
inputs=[];total=0
for filename in args.files:
 path=pathlib.Path(filename)
 with wave.open(str(path),'rb') as f:
  if (f.getnchannels(),f.getsampwidth(),f.getframerate())!=(1,2,16000):raise SystemExit('Expected mono16-bit16kHz PCM')
  duration=f.getnframes()/16000;total+=duration
  inputs.append((path,duration))
if total>90:raise SystemExit('ASR input exceeds90-second budget')
SetLogLevel(-1);started=time.perf_counter();model=Model(args.model);results=[]
for path,duration in inputs:
 rec=KaldiRecognizer(model,16000);rec.SetWords(True);segments=[]
 with wave.open(str(path),'rb') as f:
  while data:=f.readframes(4000):
   if time.perf_counter()-started>120:raise SystemExit('ASR wall-clock budget exceeded')
   if rec.AcceptWaveform(data):segments.append(json.loads(rec.Result()))
 segments.append(json.loads(rec.FinalResult()))
 results.append({'file':path.name,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'seconds':duration,'text':' '.join(s.get('text','') for s in segments).strip(),'segments':segments})
report={'engine':'vosk','packageVersion':version('vosk'),'model':'vosk-model-small-vn-0.4','modelSource':'https://alphacephei.com/vosk/models','modelLicense':'Apache-2.0','cpuOnly':True,'grammarOrTextPrompt':False,'totalInputSeconds':total,'elapsedSeconds':time.perf_counter()-started,'humanListening':'not performed','intelligibilityApproved':False,'results':results}
pathlib.Path(args.report).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'elapsedSeconds':report['elapsedSeconds'],'results':[{'file':r['file'],'text':r['text']} for r in results]},ensure_ascii=False,indent=2))
