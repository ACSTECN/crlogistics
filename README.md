# CR Logistics · LP "Quem somos"

Site institucional de uma página, feito a partir do manual de marca v8.2 (paleta, Overpass e Barlow, a rota, fotografia P&B escura).

## Estrutura
- `src/`: código-fonte (HTML com marcadores `{{...}}`, `css/site.css`, `js/site.js`, fotos, fontes e ícones)
- `config.json`: **o único lugar** com domínio, e-mail, WhatsApp, redes e CNPJ
- `build.py`: monta `dist/` a partir de `src/` + `config.json` (só biblioteca padrão do Python)
- `dist/`: o site pronto para publicar (não editar à mão)
- `ferramentas/imagens.py`: regenera fotos responsivas (WebP+JPG), fontes WOFF2, favicons e imagem de compartilhamento
- `ferramentas/servidor_teste.py`: servidor local que imita o Netlify (URLs sem .html, 404, headers de segurança e recebimento dos formulários em `ferramentas/envios.log`)

## Fluxo
1. Preencher `config.json`.
2. `python build.py`: falha se faltar domínio ou um canal direto (e-mail ou WhatsApp). Campos opcionais vazios somem do site.
   `python build.py --rascunho` gera uma prévia com dados faltando, marcada como noindex.
3. Testar: `python ferramentas/servidor_teste.py` e abrir http://localhost:8765
4. Publicar a pasta `dist/` no Netlify (arrastar a pasta em app.netlify.com ou `netlify deploy --prod --dir=dist`).
5. No Netlify: **Forms → ativar a detecção de formulários** antes do primeiro deploy, e em **Forms → Notifications** mandar os envios para o e-mail do comercial. Aparecem dois formulários: `comercial` e `entregadores`.
6. Apontar o domínio e conferir o HTTPS.

## O que a página tem
- **Seções:** hero, a rua e o escritório, manifesto, o que fazemos, valores e jeito, para onde vamos, para empresas e para entregadores, contato e rodapé.
- **Formulários:**
  - dois formulários (empresa e entregador) com validação acessível e máscara de telefone;
  - anti-spam (honeypot) e consentimento LGPD;
  - envio sem recarregar a página, mensagem de erro com alternativa por WhatsApp ou e-mail, e funcionamento sem JavaScript (vai para /obrigado).
- **Navegação:** menu de celular com foco preso e Esc, e a seção atual marcada no menu.
- **A rota:** desenhada por script em cada seção, sem nunca cruzar texto.
- **Movimento:** respeita o "reduzir movimento" do sistema.
- **SEO:** title, description, canonical, Open Graph com imagem 1200×630, JSON-LD Organization, sitemap, robots e manifest.
- **Ícones:** favicons (o SVG se adapta ao modo escuro), apple-touch e PWA.
- **Desempenho:** fotos responsivas com srcset em WebP e JPG, fontes WOFF2 com subset e preload da imagem principal.
- **Segurança (`_headers`):** CSP sem script inline, nosniff, bloqueio de iframe, HSTS e cache longo para CSS, JS e fontes (versionados por hash).
- **Páginas extras:** obrigado, 404 e política de privacidade.
- **Sem cookies, sem rastreamento.**

## Testado (2026-12-15)
- Larguras 320, 390, 768, 1024, 1280, 1440 e 1920: nada vaza da tela, a rota não cruza texto e todo o conteúdo aparece.
- Formulários: envio vazio, e-mail inválido, máscara de celular e fixo, envio com sucesso, "enviar outra", falha de rede e reenvio.
- Menu: abrir, Esc, foco preso, link fecha o menu.
- Sem JavaScript: os dois formulários visíveis e o conteúdo completo.
- Console sem erros e sem violação da CSP. As páginas 404 e privacidade funcionam em caminhos profundos.

## Pendências de conteúdo (com o Cristian)
- domínio, e-mail do comercial, WhatsApp, LinkedIn, Instagram, CNPJ, endereço (opcional)
- ok para citar Magazine Luiza, Shopee e Mercado Livre (`mostrar_clientes` no config)
- ok para a meta pública "5 mil entregadores e sede própria em 5 anos"
- trocar as fotos de banco pelas fotos reais da operação (galpão de Campinas) quando a captação sair
- revisão da política de privacidade por advogado
