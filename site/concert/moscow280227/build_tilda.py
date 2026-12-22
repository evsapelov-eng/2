"""Builds tilda/moscow280227-tilda.html: the concert page as one T123 block.
Images come from Tilda's CDN (site/tilda-assets.json, keys vrf-c280227-*).  Run: python3 site/concert/moscow280227/build_tilda.py x"""
import json, re
from pathlib import Path
ROOT = Path(__file__).parent
html = (ROOT / "src/concert.html").read_text(encoding="utf-8")
a = html.index("<!--ARTIFACT-START-->") + len("<!--ARTIFACT-START-->"); b = html.index("<!--ARTIFACT-END-->")
s = html[a:b]
s = re.sub(r"<title>.*?</title>\n", "", s); s = re.sub(r"<meta [^>]*>\n", "", s)
s = s.replace("body { margin: 0; background: #d6d6d6; }", "body, .t-body, #allrecords { margin: 0; background: #d6d6d6 !important; }")
T = json.loads((ROOT.parents[1] / "tilda-assets.json").read_text(encoding="utf-8"))
for f in ("poster.jpg", "bow.jpg", "evgeny.jpg", "ivan.jpg"):
    k = "vrf-c280227-" + ("poster-2.jpg" if f == "poster.jpg" else f)   # poster-2: the black-and-white poster of December 2026
    if k not in T: raise SystemExit("upload " + k + " to Tilda /files and add its URL to site/tilda-assets.json")
    s = s.replace('src="assets/' + f + '"', 'src="' + T[k] + '"')
assert "assets/" not in s
out = ROOT / "tilda" / "moscow280227-tilda.html"; out.parent.mkdir(exist_ok=True)
out.write_text("<!-- VERIFICATION, страница концерта 28.02.2027: вставьте весь этот код в блок T123 «HTML-код» на отдельной странице -->\n" + s.strip() + "\n", encoding="utf-8")
print("wrote", out, len(out.read_text(encoding="utf-8")), "chars")
