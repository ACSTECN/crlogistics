/* CR Logistics · Painel de envios
   Login (Supabase Auth) + lista dos contatos recebidos pelo site, com filtros e exportação CSV. */
(() => {
  'use strict';
  const cfg = window.CRL || {};
  const $ = s => document.querySelector(s);
  const CHAVE = 'crl-painel';
  let token = null;
  let linhas = [];
  let janelaDias = 14;

  const telaLogin = $('#tela-login');
  const telaPainel = $('#tela-painel');
  const erroLogin = $('#erro-login');

  /* ---------------- login ---------------- */
  $('#form-login').addEventListener('submit', async e => {
    e.preventDefault();
    erroLogin.hidden = true;
    const email = $('#email').value.trim();
    const senha = $('#senha').value;
    const btn = $('#btn-entrar');
    btn.disabled = true;
    btn.textContent = 'Entrando…';
    try {
      const r = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: cfg.supabaseKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: senha }),
      });
      const dados = await r.json().catch(() => ({}));
      if (!r.ok || !dados.access_token) {
        throw new Error(dados.error_description || dados.msg || 'E-mail ou senha inválidos.');
      }
      token = dados.access_token;
      sessionStorage.setItem(CHAVE, token);
      abrirPainel(email);
      await carregar();
    } catch (err) {
      erroLogin.textContent = err.message || 'Não foi possível entrar agora.';
      erroLogin.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Entrar';
    }
  });

  $('#sair').addEventListener('click', sair);
  function sair() {
    token = null;
    linhas = [];
    sessionStorage.removeItem(CHAVE);
    telaPainel.hidden = true;
    telaLogin.hidden = false;
    $('#quem').hidden = true;
    $('#sair').hidden = true;
    $('#senha').value = '';
  }

  function abrirPainel(email) {
    telaLogin.hidden = true;
    telaPainel.hidden = false;
    $('#quem').textContent = email;
    $('#quem').hidden = false;
    $('#sair').hidden = false;
  }

  /* ---------------- carga dos envios ---------------- */
  async function carregar() {
    estado('Carregando…');
    let r;
    try {
      r = await fetch(`${cfg.supabaseUrl}/rest/v1/envios?select=*&order=criado_em.desc`, {
        headers: { apikey: cfg.supabaseKey, Authorization: `Bearer ${token}` },
      });
    } catch {
      estado('Falha de conexão. Tente de novo.');
      return;
    }
    if (r.status === 401) { sair(); return; }   // sessão expirada
    if (!r.ok) { estado('Não foi possível carregar os envios.'); return; }
    linhas = await r.json();
    $('#atualizado').textContent = 'Atualizado em ' + new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    render();
  }

  function estado(txt) {
    const e = $('#estado');
    e.textContent = txt;
    e.hidden = !txt;
  }

  /* ---------------- filtros ---------------- */
  const fTipo = $('#f-tipo'), fDe = $('#f-de'), fAte = $('#f-ate'), fBusca = $('#f-busca');
  [fTipo, fDe, fAte, fBusca].forEach(el => el.addEventListener('input', render));
  $('#limpar').addEventListener('click', () => {
    fTipo.value = ''; fDe.value = ''; fAte.value = ''; fBusca.value = '';
    render();
  });
  $('#atualizar').addEventListener('click', carregar);

  function filtrar() {
    const tipo = fTipo.value;
    const de = fDe.value ? new Date(fDe.value + 'T00:00:00') : null;
    const ate = fAte.value ? new Date(fAte.value + 'T23:59:59') : null;
    const q = fBusca.value.trim().toLowerCase();
    return linhas.filter(l => {
      if (tipo && l.origem !== tipo) return false;
      const d = new Date(l.criado_em);
      if (de && d < de) return false;
      if (ate && d > ate) return false;
      if (q) {
        const alvo = [l.nome, l.empresa, l.email, l.whatsapp, l.cidade, l.regiao, l.veiculo, l.mensagem]
          .filter(Boolean).join(' ').toLowerCase();
        if (!alvo.includes(q)) return false;
      }
      return true;
    });
  }

  /* ---------------- render ---------------- */
  const esc = s => String(s == null ? '' : s)
    .replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const fmtData = iso => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  const detalhes = l => [l.volume, l.regiao, l.cidade, l.veiculo, l.experiencia].filter(Boolean).join(' · ');

  /* ---------------- gráficos ---------------- */
  const fmtEixo = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });

  function graficoDia(dados) {
    const el = $('#grafico-dia');
    el.className = 'barras-dia' + (janelaDias > 14 ? ' denso' : '');
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const buckets = [];
    for (let i = janelaDias - 1; i >= 0; i--) {
      const d = new Date(hoje); d.setDate(d.getDate() - i);
      buckets.push({ t: d.getTime(), d, n: 0 });
    }
    const idx = new Map(buckets.map((b, i) => [b.t, i]));
    dados.forEach(l => {
      const dt = new Date(l.criado_em);
      if (isNaN(dt)) return;
      dt.setHours(0, 0, 0, 0);
      const i = idx.get(dt.getTime());
      if (i !== undefined) buckets[i].n++;
    });
    const max = Math.max(1, ...buckets.map(b => b.n));
    el.innerHTML = buckets.map(b => {
      const altura = b.n ? Math.max(4, Math.round(b.n / max * 100)) : 0;
      const rotulo = fmtEixo.format(b.d);
      return `<div class="col-dia" title="${rotulo}: ${b.n} envio${b.n === 1 ? '' : 's'}">`
        + `<span class="col-num">${b.n || ''}</span>`
        + `<div class="col-barra" style="height:${altura}%"></div>`
        + `<span class="col-rotulo">${rotulo}</span></div>`;
    }).join('');
  }

  function barras(el, itens) {
    if (!itens.length) { el.innerHTML = '<p class="vazio">Sem dados ainda.</p>'; return; }
    const max = Math.max(1, ...itens.map(i => i.n));
    el.innerHTML = itens.map(i => {
      const w = Math.max(4, Math.round(i.n / max * 100));
      return '<div class="linha-barra">'
        + `<span class="lb-rotulo" title="${esc(i.rotulo)}">${esc(i.rotulo)}</span>`
        + `<span class="lb-trilha"><span class="lb-preenche ${i.cls || ''}" style="width:${w}%"></span></span>`
        + `<span class="lb-num">${i.n}</span></div>`;
    }).join('');
  }

  // agrupa por um campo, em ordem decrescente (maiores primeiro)
  function contar(lista, campo) {
    const m = new Map();
    lista.forEach(l => {
      const v = (l[campo] || '').trim();
      if (v) m.set(v, (m.get(v) || 0) + 1);
    });
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([rotulo, n]) => ({ rotulo, n }));
  }

  function graficoTipo(dados) {
    barras($('#grafico-tipo'), [
      { rotulo: 'Empresas', n: dados.filter(l => l.origem === 'comercial').length, cls: 'comercial' },
      { rotulo: 'Entregadores', n: dados.filter(l => l.origem === 'entregador').length, cls: 'entregador' },
    ]);
  }

  function graficoCidade(dados) {
    barras($('#grafico-cidade'), contar(dados, 'cidade').slice(0, 6));
  }

  $('#janela').addEventListener('click', e => {
    const b = e.target.closest('button[data-dias]');
    if (!b) return;
    janelaDias = parseInt(b.dataset.dias, 10) || 14;
    [...$('#janela').children].forEach(x => x.classList.toggle('ativo', x === b));
    graficoDia(filtrar());
  });

  function render() {
    const dados = filtrar();
    const corpo = $('#corpo');
    corpo.innerHTML = '';
    dados.forEach((l, i) => {
      const tr = document.createElement('tr');
      tr.innerHTML =
        `<td class="num">${i + 1}</td>` +
        `<td>${esc(fmtData(l.criado_em))}</td>` +
        `<td><span class="etiqueta ${l.origem}">${l.origem === 'comercial' ? 'Empresa' : 'Entregador'}</span></td>` +
        `<td>${esc(l.nome)}</td>` +
        `<td>${esc(l.empresa || '—')}</td>` +
        `<td>${esc(l.email || '—')}</td>` +
        `<td>${esc(l.whatsapp || '—')}</td>` +
        `<td>${esc(detalhes(l) || '—')}</td>` +
        `<td class="msg">${esc(l.mensagem || '—')}</td>`;
      corpo.appendChild(tr);
    });
    estado(dados.length ? '' : (linhas.length ? 'Nenhum envio bate com o filtro.' : 'Nenhum envio ainda.'));
    const sete = Date.now() - 7 * 24 * 3600 * 1000;
    $('#n-total').textContent = dados.length;
    $('#n-empresa').textContent = dados.filter(l => l.origem === 'comercial').length;
    $('#n-entregador').textContent = dados.filter(l => l.origem === 'entregador').length;
    $('#n-7dias').textContent = dados.filter(l => new Date(l.criado_em).getTime() >= sete).length;
    graficoDia(dados);
    graficoTipo(dados);
    graficoCidade(dados);
  }

  /* ---------------- exportar CSV (abre no Excel: sep=; + BOM) ---------------- */
  $('#exportar').addEventListener('click', () => {
    const dados = filtrar();
    const cel = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const cols = ['#', 'Data', 'Tipo', 'Nome', 'Empresa', 'E-mail', 'WhatsApp', 'Detalhes', 'Mensagem'];
    const corpo = dados.map((l, i) => [
      i + 1, fmtData(l.criado_em),
      l.origem === 'comercial' ? 'Empresa' : 'Entregador',
      l.nome, l.empresa, l.email, l.whatsapp, detalhes(l), l.mensagem,
    ].map(cel).join(';'));
    const csv = '\uFEFFsep=;\r\n' + cols.join(';') + '\r\n' + corpo.join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `envios-crlogistics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  /* ---------------- início ---------------- */
  const salvo = sessionStorage.getItem(CHAVE);
  if (salvo) { token = salvo; abrirPainel('sessão'); carregar(); }
})();
