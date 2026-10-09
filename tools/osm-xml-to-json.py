"""Convert an authorised OSM API map extract to our offline Overpass-shaped input.
python3 tools/osm-xml-to-json.py raw/danang-osm.xml
Then node tools/fetch-danang.mjs --offline
No network access. Retains OSM IDs and source tags; original XML stays in raw/.
"""
import sys, json, xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
root=ET.parse(sys.argv[1]).getroot()
seen={(e.tag,e.attrib.get('id')) for e in root}
# Union of every map extract's <bounds> (relation/full files have none).
boxes=[]
for filename in sys.argv[1:]:
    b=ET.parse(filename).getroot().find('bounds')
    if b is not None: boxes.append([float(b.attrib[k]) for k in ('minlat','minlon','maxlat','maxlon')])
bbox=[min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes)]
for filename in sys.argv[2:]:
    for e in ET.parse(filename).getroot():
        key=(e.tag,e.attrib.get('id'))
        if key not in seen: root.append(e); seen.add(key)
nodes={n.attrib['id']:n for n in root.findall('node')}
ways={w.attrib['id']:w for w in root.findall('way')}
def geometry(w):
    return [{'lat':float(nodes[n.attrib['ref']].attrib['lat']), 'lon':float(nodes[n.attrib['ref']].attrib['lon'])} for n in w.findall('nd') if n.attrib['ref'] in nodes]
elements=[]
for e in root:
    if e.tag not in ('node','way','relation'): continue
    item={'type':e.tag,'id':int(e.attrib['id']),'tags':{t.attrib['k']:t.attrib['v'] for t in e.findall('tag')}}
    if e.tag=='node': item.update(lat=float(e.attrib['lat']),lon=float(e.attrib['lon']))
    elif e.tag=='way': item['geometry']=geometry(e)
    else:
        item['members']=[{'type':m.attrib['type'],'ref':int(m.attrib['ref']),'role':m.attrib['role'],'geometry':geometry(ways[m.attrib['ref']]) if m.attrib['type']=='way' and m.attrib['ref'] in ways else []} for m in e.findall('member')]
    elements.append(item)
timestamp=max((e.attrib.get('timestamp','') for e in root),default='')
sources=['https://api.openstreetmap.org/api/0.6/map?bbox=%g,%g,%g,%g'%(b[1],b[0],b[3],b[2]) for b in boxes]
data={'version':0.6,'generator':'OSM API 0.6 map extract converted offline','sourceUrl':' + '.join(sources),'bbox':bbox,'downloadedFiles':{f:datetime.fromtimestamp(Path(f).stat().st_mtime,timezone.utc).isoformat() for f in sys.argv[1:]},'downloadedAt':datetime.fromtimestamp(Path(sys.argv[1]).stat().st_mtime,timezone.utc).isoformat(),'osm3s':{'timestamp_osm_base':timestamp,'copyright':'© OpenStreetMap contributors, ODbL-1.0'},'elements':elements}
Path('raw/danang-osm.json').write_text(json.dumps(data,ensure_ascii=False))
print(f'Converted {len(elements)} OSM objects, {len(nodes)} nodes, {len(ways)} ways')
