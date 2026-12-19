"""Produit un script SQL de restauration de la table academie.docs à partir d'un export JSONL.

Usage : python3 -I restaurer.py academie-docs-complet.jsonl > restauration.sql
Le script remet chaque document à l'identique (data, updated_at, updated_by) sans supprimer
les documents créés après la sauvegarde. Le déclencheur academie_touch est suspendu pendant
l'opération pour conserver les dates d'origine. À exécuter avec le rôle postgres, sur un
environnement de test d'abord.
"""
import json, sys

def lit(v):
    return "null" if v is None else "'" + str(v).replace("'", "''") + "'"

print("begin;")
print("alter table academie.docs disable trigger academie_touch;")
for ligne in open(sys.argv[1], encoding="utf-8"):
    r = json.loads(ligne)
    data = json.dumps(r["data"], ensure_ascii=False)
    print(f"insert into academie.docs(path, data, updated_at, updated_by) values ({lit(r['path'])}, {lit(data)}::jsonb, {lit(r['updated_at'])}, {lit(r['updated_by'])}) "
          "on conflict (path) do update set data = excluded.data, updated_at = excluded.updated_at, updated_by = excluded.updated_by;")
print("alter table academie.docs enable trigger academie_touch;")
print("commit;")
