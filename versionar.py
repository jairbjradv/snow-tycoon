"""Rode antes de cada commit: python versionar.py
Poe a mesma versao (?v=) em todos os modulos de src/ no index.html, para o navegador
nunca misturar arquivo novo com arquivo antigo guardado em cache."""
import hashlib
import json
import re
from pathlib import Path

raiz = Path(__file__).parent
modulos = sorted((raiz / "src").glob("*.js"))
v = hashlib.sha1(b"".join(p.read_bytes().replace(b"\r", b"") for p in modulos)).hexdigest()[:8]

imports = {
    "three": "./vendor/three/build/three.module.js",
    "three/addons/": "./vendor/three/addons/",
    **{f"./src/{p.name}": f"./src/{p.name}?v={v}" for p in modulos},
}
mapa = json.dumps({"imports": imports}, indent=2)

index = raiz / "index.html"
html = index.read_text(encoding="utf-8")
html = re.sub(r'(<script type="importmap">\n).*?(\n</script>)', lambda m: m[1] + mapa + m[2], html, flags=re.S)
html = re.sub(r'src="src/main\.js(\?v=\w+)?"', f'src="src/main.js?v={v}"', html)
index.write_text(html, encoding="utf-8", newline="\n")
print(f"versao {v}: {len(modulos)} modulos")
