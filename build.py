"""Monta o site da CR Logistics: src/ + config.json  →  dist/

Uso:
  python build.py              versão de produção (falha se faltar dado obrigatório)
  python build.py --rascunho   prévia: aceita dados faltando e marca a página como noindex

Só usa a biblioteca padrão do Python.
"""
import datetime, hashlib, html, json, re, shutil, sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
SRC, DIST = RAIZ / "src", RAIZ / "dist"
RASCUNHO = "--rascunho" in sys.argv
PAGINAS = ["index.html", "obrigado.html", "404.html", "privacidade.html", "admin.html"]
TEXTO = ["robots.txt", "sitemap.xml"]
IGNORAR = {"index.v1.html", "fotos.json"}

CONFIG = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--config=")), "config.json")
cfg = json.loads((RAIZ / CONFIG).read_text(encoding="utf-8"))
avisos, erros = [], []


def limpar(v):
    return (v or "").strip() if isinstance(v, str) else v


site_url = limpar(cfg.get("site_url")).rstrip("/")
email = limpar(cfg.get("email_comercial"))
whats = re.sub(r"\D", "", limpar(cfg.get("whatsapp")) or "")
linkedin = limpar(cfg.get("linkedin"))
instagram = limpar(cfg.get("instagram"))
cnpj = limpar(cfg.get("cnpj"))
endereco = limpar(cfg.get("endereco"))
razao = limpar(cfg.get("razao_social")) or "CR Logistics Entregas Rápidas Ltda"
mostrar_clientes = bool(cfg.get("mostrar_clientes"))
supabase_url = limpar(cfg.get("supabase_url"))
supabase_key = limpar(cfg.get("supabase_key"))

# ---------------- validação ----------------
if not site_url: erros.append("site_url (domínio final, ex.: https://crlogistics.com.br)")
elif not re.match(r"^https://[^\s/]+$", site_url): erros.append(f"site_url inválido: {site_url!r} (use https://dominio, sem barra no fim)")
if not email and not whats: erros.append("pelo menos um canal direto: email_comercial ou whatsapp")
if email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email): erros.append(f"email_comercial inválido: {email!r}")
if whats and not (12 <= len(whats) <= 13 and whats.startswith("55")): erros.append(f"whatsapp deve ter 55 + DDD + número (12 ou 13 dígitos): {whats!r}")
for nome, url in (("linkedin", linkedin), ("instagram", instagram)):
    if url and not url.startswith("https://"): erros.append(f"{nome} deve ser um link https completo: {url!r}")
if not cnpj: avisos.append("cnpj vazio: a política de privacidade sai sem o CNPJ")
if not mostrar_clientes: avisos.append("mostrar_clientes = false: o site não cita Magazine Luiza, Shopee e Mercado Livre na seção 'O escritório'")

if erros and not RASCUNHO:
    print("Build interrompido. Falta completar o config.json:")
    for e in erros: print("  -", e)
    print("Para uma prévia com dados faltando: python build.py --rascunho")
    sys.exit(1)

base_url = site_url or "https://exemplo.invalid"
hoje = datetime.date.today().isoformat()


def fmt_tel(d):
    d = d[2:]
    return f"({d[:2]}) {d[2:-4]}-{d[-4:]}"


wa_link = f"https://wa.me/{whats}?text=" + "Ol%C3%A1!%20Vim%20pelo%20site%20da%20CR%20Logistics." if whats else ""

# ---------------- fotos responsivas ----------------
fotos = json.loads((SRC / "img/fotos/fotos.json").read_text())


def srcset(nome, ext):
    return ", ".join(f"img/fotos/{nome}-{w}.{ext} {w}w" for w in fotos[nome]["larguras"])


def foto(m):
    nome, sizes, alt, *resto = [p.strip() for p in m.group(1).split("|")]
    eager = "eager" in resto
    f = fotos[nome]; w, h = f["proporcao"]
    maior = f["larguras"][-1]
    alt_attr = f'alt="{html.escape(alt)}"' if alt else 'alt="" role="presentation"'
    carga = 'fetchpriority="high"' if eager else 'loading="lazy"'
    return (f'<picture><source type="image/webp" srcset="{srcset(nome, "webp")}" sizes="{sizes}">'
            f'<img src="img/fotos/{nome}-{maior}.jpg" srcset="{srcset(nome, "jpg")}" sizes="{sizes}" '
            f'width="{w}" height="{h}" {alt_attr} {carga} decoding="async"></picture>')


# ---------------- blocos comuns ----------------
def head_comum(raiz, titulo_og, desc_og, caminho):
    url = f"{base_url}{caminho}"
    linhas = [
        f'<link rel="icon" href="{raiz}favicon.ico" sizes="48x48">',
        f'<link rel="icon" href="{raiz}favicon.svg" type="image/svg+xml">',
        f'<link rel="apple-touch-icon" href="{raiz}apple-touch-icon.png">',
        f'<link rel="manifest" href="{raiz}site.webmanifest">',
        '<meta name="theme-color" content="#2B2B29">',
        '<meta name="format-detection" content="telephone=no">',
        f'<link rel="preload" href="{raiz}fonts/overpass-var.woff2" as="font" type="font/woff2" crossorigin>',
        f'<link rel="preload" href="{raiz}fonts/barlow-400.woff2" as="font" type="font/woff2" crossorigin>',
        f'<link rel="stylesheet" href="{raiz}css/site.css?v={{{{V}}}}">',
        f'<script src="{raiz}js/inicio.js?v={{{{V}}}}"></script>',
    ]
    if RASCUNHO:
        linhas.append('<meta name="robots" content="noindex, nofollow">')
    if site_url:
        linhas += [
            f'<link rel="canonical" href="{url}">',
            '<meta property="og:type" content="website">',
            '<meta property="og:locale" content="pt_BR">',
            '<meta property="og:site_name" content="CR Logistics">',
            f'<meta property="og:title" content="{html.escape(titulo_og)}">',
            f'<meta property="og:description" content="{html.escape(desc_og)}">',
            f'<meta property="og:url" content="{url}">',
            f'<meta property="og:image" content="{base_url}/img/og-cr-logistics.jpg">',
            '<meta property="og:image:width" content="1200">',
            '<meta property="og:image:height" content="630">',
            '<meta property="og:image:alt" content="A ponte entre o entregador e o cliente. CR Logistics">',
            '<meta name="twitter:card" content="summary_large_image">',
        ]
    return "\n".join(linhas)


def topo_simples(raiz):
    return (f'<a class="pular" href="#conteudo">Pular para o conteúdo</a>\n'
            f'<header class="topo" data-solido>\n'
            f'  <a class="logo" href="/" aria-label="CR Logistics, página inicial"><img src="{raiz}img/horizontal-offwhite.svg" alt="CR Logistics" width="160" height="41"></a>\n'
            f'  <a class="link" href="/">Voltar ao site <span aria-hidden="true">→</span></a>\n'
            f'</header>')


def parceiros(raiz):
    if not mostrar_clientes: return ""
    itens = [
        ("p-ml", "mercadolivre", "Mercado Livre", 400, 344),
        ("p-ifood", "ifood", "iFood", 400, 237),
        ("p-keeta", "keeta", "Keeta", 400, 400),
        ("p-magalu", "magalu", "Magazine Luiza", 400, 153),
    ]
    def trena(oculto):
        esconde = ' aria-hidden="true"' if oculto else ""
        return "\n".join(
            f'        <li class="{cls}"{esconde}><img src="{raiz}img/parceiros/{arq}.png" alt="{alt}" '
            f'width="{w}" height="{h}" loading="lazy" decoding="async"></li>'
            for cls, arq, alt, w, h in itens)
    return f"""  <div class="parceiros">
    <p class="rotulo rotulo-parceiros"><span class="ponto" aria-hidden="true"></span>Confiaram no nosso trabalho</p>
    <div class="logotipos-janela">
      <ul class="logotipos">
{trena(False)}
{trena(True)}
{trena(True)}
      </ul>
    </div>
  </div>
"""


def rodape(raiz, ancora):
    contatos = [f'<li><a href="{ancora}fale-com-o-comercial">Formulário de contato</a></li>']
    if email: contatos.append(f'<li><a href="mailto:{email}">{email}</a></li>')
    if whats: contatos.append(f'<li><a href="{wa_link}" target="_blank" rel="noopener">WhatsApp {fmt_tel(whats)}</a></li>')
    if linkedin: contatos.append(f'<li><a href="{linkedin}" target="_blank" rel="noopener">LinkedIn</a></li>')
    if instagram: contatos.append(f'<li><a href="{instagram}" target="_blank" rel="noopener">Instagram</a></li>')
    empresa = [f"<li>{razao}</li>"]
    if cnpj: empresa.append(f"<li>CNPJ {cnpj}</li>")
    if endereco: empresa.append(f"<li>{html.escape(endereco)}</li>")
    return f"""<footer>
{parceiros(raiz)}  <div class="grade">
    <div class="marca">
      <img src="{raiz}img/horizontal-offwhite.svg" alt="CR Logistics" width="218" height="56" loading="lazy">
      <p>A ponte entre quem roda e quem precisa que chegue.</p>
    </div>
    <div class="col primeira">
      <h2>Contato</h2>
      <ul>
        {chr(10).join(contatos)}
      </ul>
    </div>
    <div class="col">
      <h2>Empresa</h2>
      <ul>
        {chr(10).join(empresa)}
      </ul>
    </div>
  </div>
  <div class="base">
    <span>© {datetime.date.today().year} CR Logistics</span>
    <a href="{raiz}privacidade.html">Política de privacidade</a>
    <span>Da rua para o escritório.</span>
  </div>
</footer>"""


def canais():
    itens = []
    if whats: itens.append(f'<li><a href="{wa_link}" target="_blank" rel="noopener"><span>WhatsApp</span><span>{fmt_tel(whats)}</span></a></li>')
    if email: itens.append(f'<li><a href="mailto:{email}"><span>E-mail</span><span>{email}</span></a></li>')
    if linkedin: itens.append(f'<li><a href="{linkedin}" target="_blank" rel="noopener"><span>LinkedIn</span><span>CR Logistics</span></a></li>')
    return f'<ul class="canais" aria-label="Canais diretos">{"".join(itens)}</ul>' if itens else ""


def alternativa():
    if whats: return f', ou chame a CR no <a href="{wa_link}" target="_blank" rel="noopener">WhatsApp</a>'
    if email: return f', ou escreva para <a href="mailto:{email}">{email}</a>'
    return ""


def contato_privacidade():
    if email: return f'Para isso, escreva para <a href="mailto:{email}">{email}</a>.'
    if whats: return f'Para isso, fale com a CR pelo <a href="{wa_link}" target="_blank" rel="noopener">WhatsApp</a>.'
    return 'Para isso, use o <a href="/#fale-com-o-comercial">formulário de contato</a>.'


def jsonld():
    d = {
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": "CR Logistics",
        "legalName": razao,
        "url": base_url + "/",
        "logo": f"{base_url}/icon-512.png",
        "description": "Operador logístico B2B especializado em última milha para o varejo e os marketplaces.",
        "slogan": "A ponte entre o entregador e o cliente.",
    }
    if cnpj: d["taxID"] = cnpj
    if email: d["email"] = email
    if whats: d["telephone"] = "+" + whats
    same = [u for u in (linkedin, instagram) if u]
    if same: d["sameAs"] = same
    if email or whats:
        cp = {"@type": "ContactPoint", "contactType": "sales", "areaServed": "BR", "availableLanguage": "Portuguese"}
        if email: cp["email"] = email
        if whats: cp["telephone"] = "+" + whats
        d["contactPoint"] = cp
    return json.dumps(d, ensure_ascii=False).replace("</", "<\\/")


def condicionais(t):
    flags = {"mostrar_clientes": mostrar_clientes, "email": bool(email), "whatsapp": bool(whats)}
    t = re.sub(r"<!--se:(\w+)-->(.*?)<!--/se:\1-->", lambda m: m.group(2) if flags.get(m.group(1)) else "", t, flags=re.S)
    return t


# ---------------- montagem ----------------
if DIST.exists(): shutil.rmtree(DIST)
shutil.copytree(SRC, DIST, ignore=shutil.ignore_patterns(*IGNORAR))
(DIST / "img/fotos/fotos.json").unlink(missing_ok=True)

h = hashlib.sha1()
for p in sorted((SRC / "css").glob("*.css")) + sorted((SRC / "js").glob("*.js")):
    h.update(p.read_bytes())
versao = h.hexdigest()[:10]

meta_pag = {
    "index.html": ("CR Logistics · A ponte entre o entregador e o cliente", "Operador logístico B2B especializado em última milha para o varejo e os marketplaces.", "/"),
    "obrigado.html": ("Recebemos o seu contato · CR Logistics", "", "/obrigado"),
    "404.html": ("Página não encontrada · CR Logistics", "", "/404"),
    "privacidade.html": ("Política de privacidade · CR Logistics", "Como a CR Logistics trata os dados enviados pelo site.", "/privacidade"),
    "admin.html": ("Painel de envios · CR Logistics", "", "/admin"),
}

for nome in PAGINAS:
    t = (SRC / nome).read_text(encoding="utf-8")
    raiz = "/" if nome == "404.html" else ""
    ancora = "#" if nome == "index.html" else "/#"
    tit, desc, cam = meta_pag[nome]
    t = t.replace("{{HEAD_COMUM}}", head_comum(raiz, tit, desc or meta_pag["index.html"][1], cam))
    t = t.replace("{{TOPO_SIMPLES}}", topo_simples(raiz))
    t = t.replace("{{RODAPE}}", rodape(raiz, ancora))
    t = t.replace("{{CANAIS}}", canais())
    t = t.replace("{{ALTERNATIVA}}", alternativa())
    t = t.replace("{{CONTATO_PRIVACIDADE}}", contato_privacidade())
    t = t.replace("{{RAZAO_SOCIAL}}", razao)
    t = t.replace("{{CNPJ_TEXTO}}", f", inscrita no CNPJ sob o nº {cnpj}" if cnpj else "")
    t = t.replace("{{JSONLD}}", jsonld())
    t = re.sub(r"\{\{SRCSET (\w+) (\w+)\}\}", lambda m: srcset(m.group(1), m.group(2)), t)
    t = re.sub(r"\{\{FOTO ([^}]+)\}\}", foto, t)
    t = condicionais(t)
    t = t.replace("{{V}}", versao)
    t = t.replace("{{SUPABASE_URL}}", supabase_url)
    t = t.replace("{{SUPABASE_KEY}}", supabase_key)
    if nome == "404.html":  # a 404 pode ser servida em qualquer caminho: tudo absoluto
        t = re.sub(r'(src|href|srcset|imagesrcset)="(?!/|https?:|mailto:|#)([^"]+)"', lambda m: f'{m.group(1)}="/{m.group(2)}"', t)
        t = re.sub(r'(, )(img/fotos/)', r'\1/\2', t)
    (DIST / nome).write_text(t, encoding="utf-8")

for nome in TEXTO:
    t = (SRC / nome).read_text(encoding="utf-8").replace("{{SITE_URL}}", base_url).replace("{{HOJE}}", hoje)
    if RASCUNHO and nome == "robots.txt":
        t = "User-agent: *\nDisallow: /\n"
    (DIST / nome).write_text(t, encoding="utf-8")

# config pública do Supabase (js/dados.js): o build preenche os marcadores
dados_js = DIST / "js/dados.js"
if dados_js.exists():
    t = dados_js.read_text(encoding="utf-8")
    t = t.replace("{{SUPABASE_URL}}", supabase_url).replace("{{SUPABASE_KEY}}", supabase_key).replace("{{V}}", versao)
    dados_js.write_text(t, encoding="utf-8")



# ---------------- conferência ----------------
sobra = []
for p in DIST.rglob("*"):
    if p.suffix in {".html", ".txt", ".xml", ".css", ".js", ".webmanifest"}:
        for m in re.findall(r"\{\{[^}]*\}\}", p.read_text(encoding="utf-8")):
            sobra.append(f"{p.relative_to(DIST)}: {m}")
if sobra:
    print("ERRO: marcadores não substituídos:"); [print("  ", s) for s in sobra]; sys.exit(1)

print(f"dist/ pronto ({'RASCUNHO, noindex' if RASCUNHO else 'produção'}) · versão {versao}")
for a in avisos: print("  aviso:", a)
if RASCUNHO and erros:
    print("  falta para publicar:"); [print("   -", e) for e in erros]
