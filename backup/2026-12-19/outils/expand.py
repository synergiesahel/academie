import json,sys,re,base64
src,tplf,out=sys.argv[1],sys.argv[2],sys.argv[3]
txt=open(src,encoding='utf-8').read()
man=json.loads(re.search(r'<script type="__bundler/manifest">\s*(.*?)\s*</script>',txt,re.S).group(1))
t=open(tplf,encoding='utf-8').read()
for u,e in man.items(): t=t.replace(u,'data:%s;base64,%s'%(e['mime'],e['data']))
open(out,'w',encoding='utf-8').write(t)
print('expanded bytes',len(t.encode()))
# css vs js totals
css=sum(len(m) for m in re.findall(r'<style[^>]*>(.*?)</style>',t,re.S))
js=sum(len(m) for m in re.findall(r'<script[^>]*>(.*?)</script>',t,re.S))
print('css',css,'js',js)
for m in re.finditer(r'<style([^>]*)>(.*?)</style>',t,re.S): print('style',m.group(1),len(m.group(2)), m.group(2).count('data:font'))
for m in re.finditer(r'<script([^>]*)>(.*?)</script>',t,re.S): print('script',m.group(1)[:90],len(m.group(2)))
