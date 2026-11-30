import json, sys
a = json.load(open(sys.argv[1])); b = json.load(open(sys.argv[2]))
bad = 0
ops = json.load(open(sys.argv[3]))
for i, (x, y) in enumerate(zip(a["results"], b["results"])):
    if x != y:
        bad += 1
        if bad <= 15: print("DIFF op", i, ops[i], "\n  py:", json.dumps(x, ensure_ascii=False)[:300], "\n  js:", json.dumps(y, ensure_ascii=False)[:300])
for k in a["dump"]:
    if a["dump"][k] != b["dump"][k]:
        bad += 1
        print("DUMP DIFF", k)
        pa, pb = a["dump"][k], b["dump"][k]
        if isinstance(pa, list):
            for j, (u, v) in enumerate(zip(pa, pb)):
                if u != v: print("  first diff at", j, "\n   py:", u, "\n   js:", v); break
            print("  lens", len(pa), len(pb))
print("openOps(js)=", b.get("openOps"))
print("OPS:", len(ops), "results compared:", len(a["results"]), "mismatches:", bad)
sys.exit(1 if bad else 0)
