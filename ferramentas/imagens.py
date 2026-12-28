"""Gera os assets da LP a partir dos originais (fotos, fontes, ícones, imagem de compartilhamento).

Uso: python ferramentas/imagens.py
Precisa de Pillow (com WebP), fontTools e brotli. Os ícones PNG saem do SVG do símbolo pelo Chrome headless.
"""
import json, os, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageOps, ImageEnhance, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
SRC = RAIZ / "src"
BRANDBOOK = Path("D:/BRAIN TUHR/Brain - Tuhr/02 - Clientes/CR Logistics/Entregas/Brandbook")
UNSPLASH = Path("D:/Mockups Igor/CR Logistics/05 Fotografia (Unsplash)")
EXTRAIDAS = RAIZ / "_extraidas"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

# nome: (original, larguras, recorte opcional (x0,y0,x1,y1) em fração)
FOTOS = {
    "hero":     (UNSPLASH / "entregador-sombra-dura_Szymon-Fischer.jpg", [640, 960, 1440], None),
    "rua":      (EXTRAIDAS / "Camada 1.jpg", [640, 960, 1440], None),
    "galpao":   (EXTRAIDAS / "chuttersnap-BNBA1h-NgdY-unsplash.jpg", [768, 1280, 1920, 2560], None),
    "carga":    (EXTRAIDAS / "claudio-schwarz-a85IYeAXgxU-unsplash.jpg", [480, 800, 1200], None),
    "farol":    (UNSPLASH / "operacao-noite-farol_Edrece-Stansberry.jpg", [768, 1280, 1920], None),
    "motoboy":  (EXTRAIDAS / "Camada 2.jpg", [640, 960, 1440], None),
}


def pb(im):
    """Preto e branco com um pouco de contraste, como no manual (pág. 28)."""
    g = ImageOps.grayscale(im.convert("RGB"))
    return ImageEnhance.Contrast(g).enhance(1.12).convert("RGB")


def fotos():
    meta = {}
    destino = SRC / "img" / "fotos"
    destino.mkdir(parents=True, exist_ok=True)
    for nome, (orig, larguras, recorte) in FOTOS.items():
        im = Image.open(orig)
        if recorte:
            w, h = im.size
            im = im.crop(tuple(int(v * (w if i % 2 == 0 else h)) for i, v in enumerate(recorte)))
        im = pb(im)
        larguras = [l for l in larguras if l <= im.width] or [im.width]
        for l in larguras:
            r = im.resize((l, round(im.height * l / im.width)), Image.LANCZOS)
            r.save(destino / f"{nome}-{l}.webp", "WEBP", quality=72, method=6)
            r.save(destino / f"{nome}-{l}.jpg", "JPEG", quality=76, optimize=True, progressive=True)
        meta[nome] = {"larguras": larguras, "proporcao": [im.width, im.height]}
        print(nome, im.size, larguras)
    (SRC / "img" / "fotos" / "fotos.json").write_text(json.dumps(meta, indent=1))


def fontes():
    from fontTools.ttLib import TTFont
    from fontTools import subset
    pares = [
        (BRANDBOOK / "fontes/Overpass/Overpass[wght].ttf", "overpass-var.woff2"),
        (BRANDBOOK / "fontes/Barlow/Barlow-Regular.ttf", "barlow-400.woff2"),
        (BRANDBOOK / "fontes/Barlow/Barlow-Medium.ttf", "barlow-500.woff2"),
        (BRANDBOOK / "fontes/Barlow/Barlow-SemiBold.ttf", "barlow-600.woff2"),
    ]
    # latim básico + latim-1 + latim estendido A + pontuação tipográfica (cobre todo o português)
    uni = list(range(0x20, 0x7F)) + list(range(0xA0, 0x180)) + [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x20AC, 0x2192, 0x2190]
    for orig, dst in pares:
        f = TTFont(orig)
        op = subset.Options(); op.flavor = "woff2"; op.layout_features = ["*"]
        s = subset.Subsetter(op); s.populate(unicodes=uni); s.subset(f)
        f.flavor = "woff2"; f.save(SRC / "fonts" / dst)
        print(dst, (SRC / "fonts" / dst).stat().st_size // 1024, "KB")


def svg_para_png(svg: Path, lado: int, fundo=None) -> Image.Image:
    """Rasteriza o SVG no Chrome headless, com fundo transparente."""
    with tempfile.TemporaryDirectory(dir=os.environ.get("TEMP")) as tmp:
        html = Path(tmp) / "i.html"
        bg = fundo or "transparent"
        html.write_text(f'<html><body style="margin:0;background:{bg}"><img src="{svg.as_uri()}" style="width:{lado}px;height:{lado}px;object-fit:contain;display:block"></body></html>')
        png = Path(tmp) / "i.png"
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={tmp}/p",
                        "--default-background-color=00000000", "--allow-file-access-from-files",
                        f"--window-size={lado},{lado}", f"--screenshot={png}", html.as_uri()],
                       check=True, capture_output=True, timeout=60)
        return Image.open(png).convert("RGBA").copy()


def icones():
    simb = SRC / "img" / "simbolo.svg"
    # o SVG do símbolo tem área de respiro; recortar o conteúdo e centralizar num quadrado
    grande = svg_para_png(simb, 1024)
    caixa = grande.getbbox()
    marca = grande.crop(caixa)

    def quadro(lado, fundo, margem):
        q = Image.new("RGBA", (lado, lado), fundo)
        alvo = int(lado * (1 - 2 * margem))
        m = marca.copy(); m.thumbnail((alvo, alvo), Image.LANCZOS)
        q.alpha_composite(m, ((lado - m.width) // 2, (lado - m.height) // 2))
        return q

    asf = (43, 43, 41, 255)
    simb_off = svg_para_png(SRC / "img" / "simbolo-offwhite.svg", 1024)
    marca_off = simb_off.crop(simb_off.getbbox())

    def quadro_escuro(lado, margem):
        q = Image.new("RGBA", (lado, lado), asf)
        alvo = int(lado * (1 - 2 * margem))
        m = marca_off.copy(); m.thumbnail((alvo, alvo), Image.LANCZOS)
        q.alpha_composite(m, ((lado - m.width) // 2, (lado - m.height) // 2))
        return q

    quadro(32, (0, 0, 0, 0), .04).save(SRC / "favicon-32.png")
    quadro_escuro(180, .16).convert("RGB").save(SRC / "apple-touch-icon.png")
    quadro_escuro(192, .18).save(SRC / "icon-192.png")
    quadro_escuro(512, .18).save(SRC / "icon-512.png")
    # favicon.ico com 16/32/48
    quadro(48, (0, 0, 0, 0), .04).save(SRC / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    print("ícones ok")
    return marca_off


def og(marca_off):
    """Imagem de compartilhamento 1200×630 (WhatsApp, LinkedIn)."""
    W, H = 1200, 630
    foto = pb(Image.open(FOTOS["hero"][0]))
    foto = ImageOps.fit(foto, (W // 2, H), centering=(.5, .45))
    foto = ImageEnhance.Brightness(foto).enhance(.6)
    base = Image.new("RGB", (W, H), (43, 43, 41))
    base.paste(foto, (W // 2, 0))
    # degradê da foto para o asfalto
    grad = Image.new("L", (W // 2, 1))
    for x in range(W // 2):
        grad.putpixel((x, 0), max(0, 255 - int(255 * x / (W * .19))))
    grad = grad.resize((W // 2, H))
    base.paste(Image.new("RGB", (W // 2, H), (43, 43, 41)), (W // 2, 0), grad)

    d = ImageDraw.Draw(base)
    ov = str(BRANDBOOK / "fontes/Overpass/Overpass[wght].ttf")
    f = ImageFont.truetype(ov, 64)
    try:
        f.set_variation_by_name("Light")
    except Exception:
        pass
    x, y = 72, 200
    linhas = [[("A ponte entre", (243, 241, 236))],
              [("o ", (243, 241, 236)), ("entregador", (232, 87, 30))],
              [("e o ", (243, 241, 236)), ("cliente", (232, 87, 30)), (".", (243, 241, 236))]]
    for linha in linhas:
        cx = x
        for txt, cor in linha:
            d.text((cx, y), txt, font=f, fill=cor)
            cx += d.textlength(txt, font=f)
        y += 74
    # logo no topo e rota laranja embaixo (pág. 27: entra pela borda, curva de 90° com raio suave)
    logo = svg_para_png(SRC / "img" / "horizontal-offwhite.svg", 900)
    logo = logo.crop(logo.getbbox()); logo.thumbnail((230, 60), Image.LANCZOS)
    base.paste(logo, (72, 72), logo)
    big = base.resize((W * 4, H * 4), Image.NEAREST)  # sem serrilhado: traço em 4x e reduzido
    dd = ImageDraw.Draw(big)
    cor = (232, 87, 30); e = 2 * 4; r = 36 * 4
    yl, xv = 540 * 4, (W // 2) * 4
    dd.line([(0, yl), (xv - r, yl)], fill=cor, width=e)
    dd.arc([xv - 2 * r, yl, xv, yl + 2 * r], 270, 360, fill=cor, width=e)
    dd.line([(xv, yl + r), (xv, H * 4)], fill=cor, width=e)
    base = big.resize((W, H), Image.LANCZOS)
    base.save(SRC / "img" / "og-cr-logistics.jpg", quality=86, optimize=True)
    print("og ok")


if __name__ == "__main__":
    etapas = sys.argv[1:] or ["fotos", "fontes", "icones"]
    if "fotos" in etapas: fotos()
    if "fontes" in etapas: fontes()
    if "icones" in etapas:
        m = icones(); og(m)


def grao():
    """Grão de asfalto em ladrilho (sobreposto a 5% em soft-light)."""
    import numpy as np
    rng = np.random.default_rng(7)
    n = rng.normal(128, 40, (256, 256)).clip(0, 255).astype("uint8")
    Image.fromarray(n, "L").save(SRC / "img" / "grao.png", optimize=True)
    print("grão ok")


if __name__ == "__main__" and "grao" in sys.argv[1:]:
    grao()
