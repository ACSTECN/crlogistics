/* CR Logistics · LP "Quem somos"
   Menu, cabeçalho, seção ativa, a rota (pág. 27 do manual), entrada suave e formulários. */
(() => {
  'use strict';
  const doc = document.documentElement;
  const reduz = matchMedia('(prefers-reduced-motion: reduce)');
  const celular = matchMedia('(max-width: 900px)');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  /* ---------------- cabeçalho sólido ao rolar ---------------- */
  const topo = $('.topo');
  if (topo) {
    const sempreSolido = topo.hasAttribute('data-solido');
    const marca = () => topo.classList.toggle('solido', sempreSolido || scrollY > 24);
    addEventListener('scroll', marca, { passive: true });
    marca();
  }

  /* ---------------- menu do celular ---------------- */
  const botaoMenu = $('.abre-menu');
  const menu = $('#menu');
  if (botaoMenu && menu) {
    const fora = () => $$('main, footer, .topo .logo');
    const focaveis = () => [botaoMenu, ...$$('a', menu)];
    const abrir = () => {
      botaoMenu.setAttribute('aria-expanded', 'true');
      botaoMenu.querySelector('.rotulo-menu').textContent = 'Fechar';
      menu.classList.add('aberto');
      document.body.classList.add('menu-aberto');
      fora().forEach(el => el.setAttribute('inert', ''));
      $('a', menu)?.focus();
    };
    const fechar = (devolverFoco = true) => {
      if (botaoMenu.getAttribute('aria-expanded') !== 'true') return;
      botaoMenu.setAttribute('aria-expanded', 'false');
      botaoMenu.querySelector('.rotulo-menu').textContent = 'Menu';
      menu.classList.remove('aberto');
      document.body.classList.remove('menu-aberto');
      fora().forEach(el => el.removeAttribute('inert'));
      if (devolverFoco) botaoMenu.focus();
    };
    botaoMenu.addEventListener('click', () =>
      botaoMenu.getAttribute('aria-expanded') === 'true' ? fechar() : abrir());
    menu.addEventListener('click', e => { if (e.target.closest('a')) fechar(false); });
    document.addEventListener('keydown', e => {
      if (botaoMenu.getAttribute('aria-expanded') !== 'true') return;
      if (e.key === 'Escape') { e.preventDefault(); fechar(); }
      if (e.key === 'Tab') {               // prende o foco dentro do menu aberto
        const f = focaveis(), i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
    celular.addEventListener('change', e => { if (!e.matches) fechar(false); });
  }

  /* ---------------- seção ativa no menu ---------------- */
  const linksMenu = $$('#menu a[href^="#"]:not(.botao)');
  const alvos = linksMenu.map(a => document.getElementById(a.hash.slice(1))).filter(Boolean);
  if (alvos.length && 'IntersectionObserver' in window) {
    const ativo = new Map();
    const espia = new IntersectionObserver(es => {
      es.forEach(e => ativo.set(e.target.id, e.isIntersecting));
      const atual = alvos.find(s => ativo.get(s.id));
      linksMenu.forEach(a => {
        if (atual && a.hash === '#' + atual.id) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    alvos.forEach(s => espia.observe(s));
  }

  /* ---------------- a rota ----------------
     Uma linha por seção: reta, curvas de 90° com raio suave, entra e sai pelas bordas
     e nunca cruza texto. Cada <svg class="rota"> traz a receita em data-d (desktop)
     e data-m (celular). Pontos "x,y" separados por ";". Valores:
       L R T B   bordas (esquerda, direita, topo, base), um pouco para fora
       G         calha da rota no celular     H  meia margem do manual
       n% / n    fração do lado / pixels      @nome.lado  borda de um elemento (id ou classe)
     com ajuste opcional: "@titulo.bottom+64". */
  const rotas = $$('svg.rota');
  const margem = () => {
    const m = getComputedStyle(doc).getPropertyValue('--m');
    const t = document.createElement('div');
    t.style.position = 'absolute'; t.style.visibility = 'hidden'; t.style.width = m.trim();
    document.body.appendChild(t); const w = t.getBoundingClientRect().width; t.remove();
    return w;
  };
  function valor(tok, eixo, sec, W, H, M) {
    const m = tok.trim().match(/^(@[\w-]+\.(?:top|bottom|left|right)|[LRTBGH]|-?[\d.]+%|-?[\d.]+)([+-][\d.]+)?$/);
    if (!m) { console.warn('rota: valor inválido', tok); return 0; }
    const [, base, ajuste] = m;
    let v = 0;
    if (base[0] === '@') {
      const [nome, lado] = base.slice(1).split('.');
      const s = sec.getBoundingClientRect();
      const els = $$('#' + nome + ', .' + nome, sec).filter(e => e.getClientRects().length);
      if (!els.length) return NaN;
      const vs = els.map(e => {
        const r = e.getBoundingClientRect();
        // ignora o deslocamento da entrada suave (translateY) para medir a posição final
        const dy = e.classList.contains('surge') && !e.classList.contains('visivel') && !reduz.matches ? 14 : 0;
        return { top: r.top - s.top - dy, bottom: r.bottom - s.top - dy, left: r.left - s.left, right: r.right - s.left }[lado];
      });
      v = lado === 'top' || lado === 'left' ? Math.min(...vs) : Math.max(...vs);
    }
    else if (base === 'L' || base === 'T') v = -4;
    else if (base === 'R') v = W + 4;
    else if (base === 'B') v = H + 4;
    else if (base === 'G') v = Math.max(M * .5, 10);
    else if (base === 'H') v = M / 2;
    else if (base.endsWith('%')) v = parseFloat(base) / 100 * (eixo === 'x' ? W : H);
    else v = parseFloat(base);
    return v + (ajuste ? parseFloat(ajuste) : 0);
  }
  function caminho(pts, raio) {
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
      const d1 = Math.hypot(b[0] - a[0], b[1] - a[1]), d2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      if (!d1 || !d2) continue;
      const r = Math.min(raio, d1 / 2, d2 / 2);
      const u1 = [(b[0] - a[0]) / d1, (b[1] - a[1]) / d1], u2 = [(c[0] - b[0]) / d2, (c[1] - b[1]) / d2];
      const p1 = [b[0] - u1[0] * r, b[1] - u1[1] * r], p2 = [b[0] + u2[0] * r, b[1] + u2[1] * r];
      const giro = u1[0] * u2[1] - u1[1] * u2[0] > 0 ? 1 : 0;
      d += ` L${p1[0].toFixed(1)},${p1[1].toFixed(1)} A${r.toFixed(1)},${r.toFixed(1)} 0 0 ${giro} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    const z = pts[pts.length - 1];
    return d + ` L${z[0].toFixed(1)},${z[1].toFixed(1)}`;
  }
  function desenhar() {
    const cel = celular.matches, raio = cel ? 28 : 52, M = margem();
    rotas.forEach(svg => {
      const sec = svg.parentElement, W = sec.clientWidth, H = sec.clientHeight;
      const receita = (cel ? svg.dataset.m : svg.dataset.d) || '';
      const path = svg.querySelector('path');
      const pts = receita.split(';').filter(Boolean).map(p => {
        const [x, y] = p.split(',');
        return [valor(x, 'x', sec, W, H, M), valor(y, 'y', sec, W, H, M)];
      });
      if (pts.length < 2 || pts.some(p => p.some(n => !isFinite(n)))) { svg.style.display = 'none'; return; }
      svg.style.display = '';
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      path.setAttribute('d', caminho(pts, raio));
      const L = path.getTotalLength();
      path.style.strokeDasharray = `${L} ${L}`;
      path.style.strokeDashoffset = svg.dataset.vista || reduz.matches ? '0' : String(L);
    });
  }

  /* ---------------- entrada suave + desenho da rota ---------------- */
  const revelar = el => {
    if (el.matches('svg.rota')) {
      el.dataset.vista = '1';
      const p = el.querySelector('path');
      p.style.transition = reduz.matches ? 'none' : 'stroke-dashoffset 1.6s cubic-bezier(.55,.05,.25,1)';
      p.style.strokeDashoffset = '0';
    } else el.classList.add('visivel');
  };
  const revelarTudo = () => { $$('.surge').forEach(revelar); rotas.forEach(revelar); };

  function iniciar() {
    desenhar();
    if (reduz.matches || !('IntersectionObserver' in window)) { revelarTudo(); return; }
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { revelar(e.target); io.unobserve(e.target); }
    }), { threshold: .15, rootMargin: '0px 0px -5% 0px' });
    rotas.forEach(r => io.observe(r));
    $$('.surge').forEach(e => io.observe(e));
    // rede de segurança: nada fica escondido se o observador falhar (ex.: navegação direta por âncora)
    addEventListener('hashchange', () => setTimeout(() => {
      $$('.surge:not(.visivel)').forEach(e => { if (e.getBoundingClientRect().top < innerHeight) revelar(e); });
    }, 600));
  }
  addEventListener('beforeprint', revelarTudo);

  if (rotas.length || $('.surge')) {
    const pronto = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.race([pronto, new Promise(r => setTimeout(r, 2500))]).then(iniciar);
    // redesenha quando o layout muda (fonte, imagem, rotação, formulário)
    let fila;
    const agenda = () => { cancelAnimationFrame(fila); fila = requestAnimationFrame(desenhar); };
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(agenda);
      rotas.forEach(r => ro.observe(r.parentElement));
    } else addEventListener('resize', agenda);
    celular.addEventListener('change', agenda);
  }

  /* ---------------- formulários de contato ---------------- */
  const area = $('#area-contato');
  if (!area) return;

  const formularios = $$('form.formulario', area);
  const opcoes = $$('input[name="perfil"]', area);

  function mostrar(perfil, focar = false) {
    formularios.forEach(f => { f.hidden = f.dataset.perfil !== perfil; });
    opcoes.forEach(o => { o.checked = o.value === perfil; });
    if (focar) $(`form[data-perfil="${perfil}"] input:not([type=hidden]):not([name="bot-field"])`, area)?.focus({ preventScroll: true });
  }
  opcoes.forEach(o => o.addEventListener('change', () => mostrar(o.value)));
  mostrar((opcoes.find(o => o.checked) || opcoes[0]).value);

  // links "Falar com o comercial" / "Quero rodar com a CR" escolhem o formulário certo
  const porHash = {
    '#fale-com-o-comercial': 'empresa',
    '#seja-entregador': 'entregador',
  };
  const irPara = (hash, suave = true) => {
    const perfil = porHash[hash];
    if (!perfil) return false;
    mostrar(perfil);
    $('#contato').scrollIntoView({ behavior: suave && !reduz.matches ? 'smooth' : 'auto', block: 'start' });
    setTimeout(() => mostrar(perfil, true), suave && !reduz.matches ? 700 : 0);
    return true;
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a && porHash[a.hash]) { e.preventDefault(); history.pushState(null, '', a.hash); irPara(a.hash); }
  });
  addEventListener('hashchange', () => irPara(location.hash));
  if (porHash[location.hash]) requestAnimationFrame(() => irPara(location.hash, false));

  // máscara de telefone (DDD + 8 ou 9 dígitos)
  const formatarTel = v => {
    let d = v.replace(/\D/g, '');
    if (d.startsWith('55') && d.length > 11) d = d.slice(2);
    d = d.slice(0, 11);
    if (d.length <= 2) return d.length ? `(${d}` : '';
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  };
  $$('input[type="tel"]', area).forEach(i => i.addEventListener('input', () => {
    const fim = i.selectionStart === i.value.length;
    i.value = formatarTel(i.value);
    if (fim) i.setSelectionRange(i.value.length, i.value.length);
  }));

  const mensagens = {
    valueMissing: c => c.type === 'checkbox' ? 'Para enviar, é preciso concordar com o uso dos dados.' :
      c.tagName === 'SELECT' ? 'Escolha uma opção.' : 'Preencha este campo.',
    typeMismatch: () => 'Confira o e-mail: parece faltar algo (ex.: nome@empresa.com.br).',
    patternMismatch: c => c.type === 'tel' ? 'Informe o DDD e o número, com 10 ou 11 dígitos.' : 'Confira o formato.',
    tooShort: c => `Use pelo menos ${c.minLength} caracteres.`,
    tooLong: c => `Use no máximo ${c.maxLength} caracteres.`,
  };
  function validar(c) {
    if (c.type === 'email' && c.value && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.value.trim())) c.setCustomValidity('x');
    else c.setCustomValidity('');
    const erro = document.getElementById(c.getAttribute('aria-describedby')?.split(' ').find(id => id.endsWith('-erro')) || '');
    if (c.validity.valid) {
      c.removeAttribute('aria-invalid');
      if (erro) { erro.hidden = true; erro.textContent = ''; }
      return true;
    }
    const tipo = Object.keys(mensagens).find(k => c.validity[k]) || (c.validity.customError ? 'typeMismatch' : null);
    c.setAttribute('aria-invalid', 'true');
    if (erro) { erro.textContent = tipo ? mensagens[tipo](c) : 'Confira este campo.'; erro.hidden = false; }
    return false;
  }

  // grava o envio no Supabase (a chave publishable é pública; o RLS deixa só inserir)
  async function enviar(form) {
    const dados = new FormData(form);
    if (String(dados.get('bot-field') || '').trim()) return;   // isca anti-spam: finge sucesso e não grava
    const cfg = window.CRL || {};
    const v = n => { const x = dados.get(n); return x ? String(x).trim() : null; };
    const corpo = {
      origem: dados.get('form-name') === 'entregadores' ? 'entregador' : 'comercial',
      nome: v('nome'),
      empresa: v('empresa'),
      email: v('email'),
      whatsapp: v('whatsapp'),
      volume: v('volume'),
      regiao: v('regiao'),
      cidade: v('cidade'),
      veiculo: v('veiculo'),
      experiencia: v('experiencia'),
      mensagem: v('mensagem'),
    };
    const ctrl = new AbortController();
    const prazo = setTimeout(() => ctrl.abort(), 15000);
    try {
      const r = await fetch(`${cfg.supabaseUrl}/rest/v1/envios`, {
        method: 'POST',
        headers: {
          apikey: cfg.supabaseKey,
          Authorization: `Bearer ${cfg.supabaseKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(corpo),
        signal: ctrl.signal,
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
    } finally {
      clearTimeout(prazo);
    }
  }

  formularios.forEach(form => {
    const campos = $$('input:not([type=hidden]):not([name="bot-field"]), select, textarea', form);
    const aviso = $('.aviso', form);
    const botao = $('button[type="submit"]', form);
    const textoBotao = botao.innerHTML;
    form.noValidate = true;
    let tentou = false, enviando = false;

    campos.forEach(c => {
      c.addEventListener('blur', () => { if (tentou || (c.value && c.type !== 'checkbox')) validar(c); });
      c.addEventListener('input', () => { if (c.getAttribute('aria-invalid') === 'true') validar(c); });
      c.addEventListener('change', () => { if (tentou) validar(c); });
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (enviando) return;
      tentou = true;
      aviso.hidden = true;
      campos.forEach(c => { if (c.value && c.tagName !== 'SELECT' && c.type !== 'checkbox') c.value = c.value.trim(); });
      const invalidos = campos.filter(c => !validar(c));
      if (invalidos.length) {
        invalidos[0].focus();
        return;
      }
      enviando = true;
      botao.disabled = true;
      botao.setAttribute('aria-busy', 'true');
      botao.innerHTML = '<span class="carregando" aria-hidden="true"></span> Enviando…';
      try {
        await enviar(form);
        const ok = $(`#${form.dataset.sucesso}`);
        form.hidden = true;
        $('.escolha', area)?.setAttribute('hidden', '');
        ok.hidden = false;
        ok.focus();
        form.reset();
      } catch (err) {
        aviso.hidden = false;
        aviso.focus();
      } finally {
        enviando = false;
        botao.disabled = false;
        botao.removeAttribute('aria-busy');
        botao.innerHTML = textoBotao;
      }
    });
  });

  // "enviar outra mensagem" volta para o formulário
  $$('[data-novo-envio]', area).forEach(b => b.addEventListener('click', () => {
    $$('.sucesso', area).forEach(s => { s.hidden = true; });
    $('.escolha', area)?.removeAttribute('hidden');
    const perfil = b.dataset.novoEnvio;
    mostrar(perfil, true);
  }));
})();
