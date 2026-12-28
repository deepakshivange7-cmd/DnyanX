import json, os, urllib.request
from pathlib import Path

env_file = Path.home() / ".dnyanx_sb.env"
if env_file.exists():
    for line in env_file.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.startswith("#"):
            k, v = line.split("=", 1)
            os.environ[k.strip()] = v.strip().strip('"').strip("'")

url = os.environ["SUPABASE_URL"].rstrip("/")
key = os.environ["SUPABASE_KEY"].strip()
headers = {"apikey": key}
if key.startswith("eyJ"):
    headers["Authorization"] = f"Bearer {key}"

req = urllib.request.Request(f"{url}/rest/v1/dnyanx_logs?select=instruction,output,model&order=id.asc", headers=headers)
with urllib.request.urlopen(req, timeout=15) as r:
    rows = json.loads(r.read().decode("utf-8"))

seen, clean = set(), []
for row in rows:
    ins = (row.get("instruction") or "").strip()
    out = (row.get("output") or "").strip()
    if len(ins) < 3 or len(out) < 2 or ins.lower() in seen:
        continue
    seen.add(ins.lower())
    clean.append({"instruction": ins, "input": "", "output": out})

out_file = Path.home() / "dnyanx_vercel" / "dnyanx_clean_dataset.jsonl"
out_file.write_text("\n".join(json.dumps(x, ensure_ascii=False) for x in clean) + ("\n" if clean else ""), encoding="utf-8")
print(f"[OK] Exported {len(rows)} raw -> {len(clean)} clean rows to {out_file}")
