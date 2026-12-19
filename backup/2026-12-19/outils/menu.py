VIEWS=[("Au quotidien",["tableau","actions","presence","conges"]),("Livraison et performance",["livraison","fiche","feux","qualite","evaluation"]),("Formation",["parcours","toolkits","outils","catalogue","programmes"]),("Talents et contrats",["recrutement","contrats","fins","renouvellement"]),("Documents et paie",["attestations","registre","paie"]),("Administration",["acces","validations","journal","equipe","parametres"]),("Références",["reglement","guide"])]
BASE=["presence","conges","evaluation","parcours","toolkits","outils","catalogue","programmes","reglement","guide"]
RV={"Gérante":"*","Direction":"*","RH et support":["tableau","actions","fiche","feux","qualite","recrutement","contrats","fins","attestations","registre","paie","equipe"]+BASE,"Responsable de bureau":["tableau","actions","fiche","feux","livraison"]+BASE,"Senior Associate":["livraison"]+BASE,"Associate":BASE,"Implementation Associate":BASE,"Stagiaire":BASE}
ADMIN_ONLY=["renouvellement","validations","qualite","equipe","parametres","acces","recrutement","contrats","fins","attestations","registre","paie"]
ADMINS=["Gérante","Direction","RH et support"]
PERSO=["fiche","actions","conges","presence","evaluation","livraison"]
def model(role,cid=True,reports=False,sections=()):
    owner=role=="Gérante"; admin=role in ADMINS
    tv=lambda k: RV[role]=="*" or k in RV[role] or k in sections
    def va(k):
        if k=="journal": return owner
        if k=="recrutement": return admin or k in sections
        if k in ADMIN_ONLY: return admin and tv(k)
        if k in("fiche","actions") and cid: return True
        return tv(k)
    lead=tv("tableau"); P=[]
    if cid:
        P=[k for k in PERSO if k in("fiche","actions") or (not lead and va(k))]
        if not lead and reports: P.insert(2,"equipe-moi")
    placed=set() if lead else set(P)
    groups=[]; total=len(P)
    if P: groups.append("Mon espace")
    for g,items in VIEWS:
        it=[k for k in items if k not in placed and va(k) and (k not in("fiche","actions") or tv(k))]
        if it: groups.append(g); total+=len(it)
    return total,len(groups),groups
for r in RV:
    t,n,g=model(r); print(f"{r}: {t} rubriques, {n} groupes")
print('Associate avec équipe', model("Associate",reports=True)[:2])
print('Direction sans cid', model("Direction",cid=False)[:2], 'Gérante sans cid', model("Gérante",cid=False)[:2])
