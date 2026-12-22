"""Gera os icones do jogo (arte propria, desenhada aqui): icons/icone.svg e os PNG 180/192/512.
Uso: python gerar_icones.py   (precisa do playwright)"""
from pathlib import Path

from playwright.sync_api import sync_playwright

# pinguim de gorro sobre ceu de aurora; tudo dentro do circulo central (serve como "maskable")
SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1638"/><stop offset=".65" stop-color="#2b5c8c"/><stop offset="1" stop-color="#9fd2d6"/></linearGradient></defs>
<rect width="512" height="512" fill="url(#c)"/>
<path d="M0 150Q130 60 260 130T512 90V150Q390 190 260 180T0 220Z" fill="#40d8a8" opacity=".35"/>
<ellipse cx="256" cy="470" rx="250" ry="80" fill="#eef7fc"/>
<ellipse cx="256" cy="300" rx="128" ry="148" fill="#24395c"/>
<ellipse cx="256" cy="335" rx="92" ry="106" fill="#fff3df"/>
<circle cx="214" cy="244" r="19" fill="#14264a"/><circle cx="298" cy="244" r="19" fill="#14264a"/>
<circle cx="221" cy="237" r="6" fill="#fff"/><circle cx="305" cy="237" r="6" fill="#fff"/>
<circle cx="180" cy="284" r="18" fill="#ff9fae"/><circle cx="332" cy="284" r="18" fill="#ff9fae"/>
<path d="M224 270Q256 254 288 270Q270 306 256 306T224 270Z" fill="#ff8a5b"/>
<path d="M146 204Q160 90 256 90T366 204Z" fill="#f4b83a"/>
<rect x="140" y="184" width="232" height="34" rx="17" fill="#1f9c94"/>
<circle cx="256" cy="88" r="34" fill="#fff6e6"/>
<path d="M146 360Q256 408 366 360L360 394Q256 440 152 394Z" fill="#e4546f"/>
<ellipse cx="208" cy="448" rx="38" ry="18" fill="#f27c4a"/><ellipse cx="304" cy="448" rx="38" ry="18" fill="#f27c4a"/>
</svg>
"""

destino = Path(__file__).parent / "icons"
destino.mkdir(exist_ok=True)
(destino / "icone.svg").write_text(SVG, encoding="utf-8", newline="\n")
with sync_playwright() as p:
    navegador = p.chromium.launch()
    for lado in (180, 192, 512):
        pagina = navegador.new_page(viewport={"width": lado, "height": lado})
        pagina.set_content(f"<style>body{{margin:0}}svg{{display:block;width:{lado}px;height:{lado}px}}</style>{SVG}")
        pagina.screenshot(path=str(destino / f"icone-{lado}.png"))
        pagina.close()
    navegador.close()
print("icones em", destino)
