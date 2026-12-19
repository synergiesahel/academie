import json,sys,base64,gzip,re,os,hashlib
src,out=sys.argv[1],sys.argv[2]
lines=open(src,encoding='utf-8').read().split('\n')
txt='\n'.join(lines)
def block(t):
    m=re.search(r'<script type="__bundler/%s">\s*(.*?)\s*</script>'%t,txt,re.S); return m.group(1)
man=json.loads(block('manifest')); tpl=json.loads(block('template'))
os.makedirs(out+'/assets',exist_ok=True)
rows=[]
for u,e in man.items():
    b=base64.b64decode(e['data']); raw=gzip.decompress(b) if e.get('compressed') else b
    ext=e['mime'].split('/')[-1].split('+')[0]
    open(f"{out}/assets/{u}.{ext}",'wb').write(raw)
    rows.append((u,e['mime'],len(e['data']),len(raw),tpl.count(u)))
open(out+'/template.html','w',encoding='utf-8').write(tpl)
print('template chars',len(tpl),'bytes',len(tpl.encode()))
for r in sorted(rows,key=lambda r:-r[2]): print(*r)
