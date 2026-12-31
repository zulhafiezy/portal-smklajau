#!/usr/bin/env python3
"""Sync the static release marker and all teacher app entry points before publishing."""
import argparse, hashlib, json, re
from pathlib import Path
root=Path(__file__).resolve().parent.parent
hub=root/'guru/index.html'
version=re.search(r"const VERSI='(\d{4}\.\d{1,2}\.\d{1,2}\.\d{1,4})'",hub.read_text()).group(1)
fingerprint=hashlib.sha256((root/'guru/kemas-kini.js').read_bytes()).hexdigest()[:12]
entries=[hub,*sorted((root/'guru').glob('*/index.html')),root/'guru/panduan.html']
p=argparse.ArgumentParser();p.add_argument('--check',action='store_true');args=p.parse_args()
changed=[]
def update(path,text):
    old=path.read_text() if path.exists() else None
    if old!=text:
        changed.append(str(path.relative_to(root)))
        if not args.check:path.write_text(text)
for entry in entries:
    s=entry.read_text()
    block=f'<meta name="rg-release" content="{version}">\n<script async src="/portal-smklajau/guru/kemas-kini.js?v={fingerprint}"></script>'
    s=re.sub(r'<meta name="rg-release" content="[^"]+">\s*<script async src="/portal-smklajau/guru/kemas-kini\.js\?v=[^"]+"></script>\n?','',s,count=1)
    if '</head>' not in s: raise SystemExit(f'Missing head: {entry}')
    s=s.replace('</head>',block+'\n</head>',1)
    update(entry,s)
worker=root/'sw.js'
s=worker.read_text()
s,n=re.subn(r"const RG_RELEASE = '[^']+';",f"const RG_RELEASE = '{version}';",s,count=1)
if n!=1:raise SystemExit('Missing worker release marker')
update(worker,s)
update(root/'versi-ruang-guru.json',json.dumps({'version': version},separators=(',',':'))+'\n')
print(f'Ruang Guru {version}: {len(entries)} entry points; '+(', '.join(changed) if changed else 'all markers current'))
if args.check and changed:raise SystemExit(1)
