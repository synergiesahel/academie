import re,sys,json
s=open(sys.argv[1],encoding='utf-8').read()
# top-level definitions
defs=[(m.start(),m.group(1) or m.group(2)) for m in re.finditer(r'^(?:async\s+)?(?:function\s+(\w+)|(?:const|let)\s+(\w+)\s*=)',s,re.M)]
bodies={}
for i,(p,n) in enumerate(defs):
    e=defs[i+1][0] if i+1<len(defs) else len(s); bodies.setdefault(n,'');bodies[n]+=s[p:e]
names=set(bodies)
FIELD2COL={'livr':'livraison','prog':'progress','presence':'presence','leaves':'leaves','decisions':'leavedecisions','actions':'actions','sv':'suivi','ps':'perso','av':'avis','annu':'annuaire','me':'annuaire','acces':'acces','demandes':'demandes','evals':'evaluations','unaun':'unaun','valids':'validations','journal':'journal','paie':'paie','registre':'registre','team':'team','cands':'recrut','postes':'postes','rh':'rh','settings':'settings','thr':'settings'}
def calls(n): return {c for c in re.findall(r'\b(\w+)\s*\(',bodies[n]) if c in names and c!=n}
def closure(n,seen=None):
    seen=seen or set()
    for c in calls(n):
        if c in seen or re.match(r'v[A-Z]',c): continue
        seen.add(c); closure(c,seen)
    return seen
def reads(n):
    fs=set()
    for f in [n]+sorted(closure(n)):
        fs|={FIELD2COL[x] for x in re.findall(r'S\.(?:raw\.)?(\w+)',bodies[f]) if x in FIELD2COL}
        if 'SIGIMG' in bodies[f]: fs.add('secure')
    return sorted(fs)
WR=re.compile(r'(?:S\.db\.doc|db\.doc|patchDoc|selfPatch)\(\s*[`"\']([a-z]+)[/`"\']|collection\(\s*["\']([a-z]+)["\']\)\.(?:add|doc)')
def writes(n):
    return sorted({(m.group(1) or m.group(2)) for m in WR.finditer(bodies[n])})
views=[k for k in bodies if re.match(r'v[A-Z]',k)]
out={}
for v in views: out[v]={'lignes':bodies[v].count('\n'),'octets':len(bodies[v]),'helpers':len(closure(v)),'lit':reads(v)}
allw={n:writes(n) for n in bodies if writes(n)}
json.dump({'views':out,'writers':allw,'ndefs':len(bodies)},open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
for v,d in out.items(): print(v,d)
print('WRITERS'); [print(k,v) for k,v in allw.items()]
# never called
alltext=s
dead=[n for n in bodies if len(re.findall(r'\b'+re.escape(n)+r'\b',alltext))==1]
print('DEAD candidates',dead)
