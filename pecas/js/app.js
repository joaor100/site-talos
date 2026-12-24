// Telas do site de consulta: escolher o conjunto e o tamanho, ver a montagem em 3D e só as peças daquele tamanho.
(function () {
  'use strict';
  const { $, esc, num, pecas, junta, faixa, doConjunto, indexa, nomeItem, kitsPorConjunto, vaiEm, unid, agrupa, menu, fila, busca, navega } = window.Comum;
  const { LIVRE, PORTA_DE } = window.Cabine;                                // "outro tamanho": as medidas que a pessoa escreveu
  let D, porCodigo, itens, palco = null;
  const est = { cj: null, tam: null, pref: null, peca: null, porta: 'dir', livre: null, cab: null, aberta: false };   // peca: { cj, p, c } quando a tela é a ficha de uma peça

  // ---------- tamanho: o que a pessoa escolheu continua valendo no próximo conjunto (6P também acha "4P/6P" e "6P a 10P")
  function serve(t, p) {
    const a = t.match(/(\d+)P a (\d+)P/), n = /^(\d+)P$/.exec(p);
    return !!n && (a ? +n[1] >= +a[1] && +n[1] <= +a[2] : t.split(/[^\dP]+/).includes(p));
  }
  const escolhe = l => l.find(t => t === est.pref) || l.find(t => est.pref && serve(t, est.pref)) || l[0];
  // a cabine (a que tem med) muda também com a porta e com a medida escrita
  const pecasDe = (cj, t) => cj.med ? window.Cabine.lista(cj, t, est.porta, est.livre) : cj.pecas.map(p => ({ p, c: p.cods.find(c => t in c.q) })).filter(x => x.c);
  const padrao = (cj, t) => t === LIVRE ? window.Cabine.igual(cj, est.livre) : t;      // tamanho padrão que tem a mesma medida, se houver
  const nomeTam = t => t === LIVRE ? est.livre.F + ' x ' + est.livre.L : t;
  const idDe = p => p.d || p.g;
  const duvida = (c, t) => (c.x || []).includes(t);
  const tq = (cj, t) => t === LIVRE ? cj.tams[0] : t;              // os opcionais da cabine são os mesmos em qualquer tamanho
  const opcionais = (cj, t) => cj.opc.filter(o => o.d || tq(cj, t) in o.q);
  const quantas = q => typeof q === 'number' ? (q ? pecas(q) : '') : q;
  const kitDe = (cj, t) => D.kits.find(k => k.cj === cj.id && k.t.includes(padrao(cj, t)));
  const fichaDe = (cod, cj) => '#p-' + cod + (porCodigo[cod][0].cj === cj ? '' : '-' + cj.id);

  // ---------- a cabine que a pessoa escolheu: vale para todos os códigos dela, também quando o próximo QR abre a página de novo
  const GUARDA = 'talos-tamanho', PORTAS = { cen: 'central', dir: 'lateral direita', esq: 'lateral esquerda' };
  function guarda() { try { localStorage.setItem(GUARDA, JSON.stringify({ pref: est.pref, cab: est.cab })); } catch (e) { /* sem memória no aparelho, vale só nesta página */ } }
  function lembra() {
    let g = null; try { g = JSON.parse(localStorage.getItem(GUARDA)); } catch (e) { /* idem */ } if (!g) return;
    const cj = D.conjuntos.find(c => c.med), c = g.cab; if (D.conjuntos.some(x => x.tams.includes(g.pref))) est.pref = g.pref;
    if (c && PORTAS[c.porta] && (cj.tams.includes(c.t) || (c.t === LIVRE && c.livre && !window.Cabine.erro(c.livre)))) est.cab = c;
  }
  function escolheu() { if (est.cj.med) { est.cab = { t: est.tam, porta: est.porta, livre: est.livre }; est.aberta = true; } guarda(); }
  function volta() { if (est.cab) { est.tam = est.cab.t; est.porta = est.cab.porta; est.livre = est.cab.livre || est.livre; } }
  const nomeCab = () => (est.cab.t === LIVRE ? est.cab.livre.F + ' x ' + est.cab.livre.L : est.cab.t) + ', porta ' + PORTAS[est.cab.porta];

  // primeira tela da cabine: só abre depois que a pessoa diz o tamanho
  function telaEscolha(cj) {
    semPalco(); fila(D.conjuntos, cj); const c = est.cab, l = c && c.livre;
    $('corpo').innerHTML = '<section class="escolha"><h1>' + esc(cj.nome) + '</h1><p class="lead">Qual é o tamanho da cabine? As peças e os códigos abrem nesse tamanho.</p><div class="tamanhos">' +
      cj.tams.map(t => { const m = window.Cabine.doPadrao(cj, t); return '<button type="button" data-abre="' + t + '"' + (c && c.t === t ? ' class="ultima"' : '') + '><b>' + t + '</b><span>' + m.F + ' x ' + m.L + ' mm</span>' + (c && c.t === t ? '<small>última escolha</small>' : '') + '</button>'; }).join('') +
      '</div></section><section class="escolha"><h2>Tamanho especial</h2><form id="especial">' + [['F', 'Largura (mm)'], ['L', 'Fundo (mm)'], ['P', 'Porta (mm)']].map(x => '<label>' + x[1] + '<input id="esp-' + x[0] + '" name="' + x[0] + '" inputmode="numeric" maxlength="4" autocomplete="off" value="' + (l ? l[x[0]] : '') + '"></label>').join('') + '<button type="submit">Abrir neste tamanho</button><p id="esp-erro" role="alert"></p></form></section>';
  }
  function abreCabine(t, livre) {
    est.cj = D.conjuntos.find(c => c.med); est.tam = t; if (est.cab) est.porta = est.cab.porta; if (livre) est.livre = livre; if (t !== LIVRE) est.pref = t;
    escolheu(); telaConjunto(est.cj); if (t === LIVRE) escreve(); scrollTo(0, 0);
  }

  // na ficha: em que cabine a pessoa está, e se a peça não vai nela
  function linhaCabine() {
    const x = est.peca; if (!x || !x.cj.med) { $('cab').innerHTML = ''; return; }
    const c = est.cab, ts = x.cj.tams.filter(t => t in x.c.q), vai = c && window.Cabine.lista(x.cj, c.t, c.porta, c.livre).some(y => y.c.c === x.c.c);
    $('cab').className = c && !vai ? 'fora' : '';
    $('cab').innerHTML = '<span>' + (!c ? 'Tamanho da cabine ainda não escolhido.' : vai ? 'Sua cabine: ' + esc(nomeCab()) + '.' : 'Esta peça não vai na sua cabine (' + esc(nomeCab()) + '). ' + (ts.includes(c.t) ? 'É de outra abertura de porta.' : 'É da ' + esc(faixa(ts).replace(/^do (.+) ao /, '$1 até a ')) + '.')) + '</span> <a href="#' + x.cj.id + '" data-trocar>' + (c ? 'Trocar' : 'Escolher') + '</a>';
  }

  // ---------- 3D
  function abre3d(desenho) {
    if (!palco) return;
    const cj = est.cj, a = cj.med && window.Cabine.desenho(cj, est.tam, est.porta, est.livre), k = a ? a.k : cj.m[est.tam] || cj.m['*'], muda = a && a.muda ? { chave: a.chave, f: a.muda } : null;
    $('b-perto').hidden = $('falta3d').hidden = true;
    if (!k || !D.kb[k]) { $('carga').hidden = false; $('carga-t').textContent = 'Este conjunto ainda não tem desenho'; return; }
    if (!palco.guarda[muda ? muda.chave : k]) { $('carga').hidden = false; $('carga-t').textContent = 'Abrindo o desenho'; $('carga-b').style.width = '0'; }
    palco.abre(k, D.kb[k], muda).then(ok => {
      if (!ok) return;
      $('carga').hidden = true; const achou = palco.acende(desenho || null); $('b-perto').hidden = !achou; $('falta3d').hidden = !desenho || !!achou;
      if (achou) setTimeout(() => est.peca && palco.perto(), 650); else palco.tudo();
    }).catch(() => { $('carga').hidden = false; $('carga-t').textContent = 'O desenho não abriu. Atualize a página.'; });
  }

  // cartão da peça tocada no 3D, sem sair da tela
  function tocou(p) {
    if (!est.cj) return;
    const fixa = est.peca && est.peca.p.d;
    if (!p) { $('toque').innerHTML = ''; $('b-perto').hidden = !palco.acende(fixa || null); return; }
    const o = p.g && opcionais(est.cj, est.tam).find(y => y.g === p.g);
    if (o) { mostraOpcional(o); return; }
    const k = p.k && kitDe(est.cj, est.tam), y = k && k.l.find(z => z.k === p.k && !z.o);
    if (y) { mostraParafuso(y); return; }
    const id = idDe(p), x = id && pecasDe(est.cj, est.tam).find(y => idDe(y.p) === id), q = x && x.c.q[est.tam];
    if (!x && !p.d) { $('toque').innerHTML = '<b>' + esc(p.nome) + '</b><span>' + (p.comprada ? 'Item comprado pronto.' : '') + '</span>'; return; }
    $('b-perto').hidden = !palco.acende(id); $('falta3d').hidden = true;
    if (!x) { const y = est.cj.pecas.find(z => z.d === p.d); $('toque').innerHTML = '<b>' + esc(y ? y.n : 'Peça da Talos') + '</b><span>Não vai no ' + esc(est.tam) + '.</span>'; return; }
    $('toque').innerHTML = '<b>' + esc(x.p.n) + '</b>' + (x.c.c ? '<span class="c">' + esc(x.c.c) + '</span>' : '') + (x.c.m ? '<span>' + esc(x.c.m) + ' mm</span>' : '') + '<span>' + (q ? pecas(q) : '') + (x.c.kg ? ', ' + num(x.c.kg, 2) + (q === 1 ? ' kg' : ' kg cada') : '') + '</span>' + (p.d === fixa || !x.c.c ? '' : '<a href="' + fichaDe(x.c.c, est.cj) + '">Abrir a ficha</a>');
  }

  // acende um grupo no 3D e diz quantos são; com muitos iguais, ver um só de perto não ajuda
  function acendeGrupo(g) { const n = palco.acende(g); $('b-perto').hidden = !n || n > 12; $('falta3d').hidden = true; return n; }

  // cartão do opcional, com ele aceso no 3D
  function mostraOpcional(o) {
    const t = tq(est.cj, est.tam), q = quantas(o.q[t]), dv = (o.x || []).includes(t) || o.q[t] === 0, n = acendeGrupo(o.g);
    $('toque').innerHTML = '<b>' + esc(o.n) + '</b><span>Opcional' + (o.md && o.md[t] ? '. ' + esc(o.md[t]) : '') + '</span><span>' + [q, dv ? 'quantidade a conferir' : ''].filter(Boolean).join(', ') + '</span>'; return n;
  }

  // cartão do parafuso do kit, com todos os iguais acesos
  function mostraParafuso(x) {
    const n = acendeGrupo(x.k);
    $('toque').innerHTML = '<b>' + esc(x.n) + '</b>' + (x.c ? '<span class="c">' + esc(x.c) + '</span>' : '') + '<span>' + unid(x.q) + '</span>' + (x.c ? '<a href="#p-' + esc(x.c) + '">Abrir a ficha</a>' : ''); return n;
  }

  // ---------- lista de peças de um tamanho só
  // quem tem código abre a ficha; quem não tem acende no 3D
  function lista(l) {
    const obs = c => (c.m ? '<small>' + esc(c.m) + ' mm</small>' : '') + (c.ob ? '<small>' + esc(c.ob) + '</small>' : '');
    return '<div class="pecas"><div class="cabeca" aria-hidden="true"><span></span><span>Peça</span><span>Código</span><span>Quantidade</span></div><ul>' + l.map(({ p, c }) => {
      const q = c.q[est.tam], tag = c.c ? 'a' : 'button';
      return '<li><' + tag + (c.c ? ' href="' + fichaDe(c.c, est.cj) + '"' : ' type="button" data-d="' + esc(idDe(p)) + '"') + '><i>' + p.num + '</i><b>' + esc(p.n) + (p.o ? ' <em>opcional</em>' : '') + obs(c) + '</b><span class="c' + (c.c ? '' : ' nao') + '">' + esc(c.c) + '</span><span class="q">' + (q ? pecas(q) : '') + (duvida(c, est.tam) ? '<em>a conferir</em>' : '') + '</span></' + tag + '></li>';
    }).join('') + '</ul></div>' + (l.some(x => duvida(x.c, est.tam)) ? '<p class="lead">' + (padrao(est.cj, est.tam) ? '“A conferir”: a lista e o desenho dão quantidades diferentes.' : '“A conferir”: a planilha e o projeto ainda não batem nessa peça. Aqui vale o projeto.') + '</p>' : '');
  }

  // itens que só vão quando o pedido inclui: os que já têm código abrem a ficha, os outros acendem no 3D
  function blocoOpcionais() {
    const cj = est.cj, t = tq(cj, est.tam), l = opcionais(cj, est.tam); if (!l.length) return '';
    const linha = o => {
      if (o.d) {
        const { p, c } = pecasDe(cj, est.tam).find(y => y.p.d === o.d), q = c.q[est.tam], f = c.c && fichaDe(c.c, cj);
        return '<li><b>' + esc(p.n) + (c.m ? '<small>' + esc(c.m) + ' mm</small>' : '') + '</b>' + (f ? '<a class="c" href="' + f + '">' + esc(c.c) + '</a>' : '<span class="c nao"></span>') + '<span class="q">' + (q ? pecas(q) : '') + (duvida(c, est.tam) ? ' <em>a conferir</em>' : '') + '</span>' + (f ? '<a class="v" href="' + f + '">Abrir a ficha</a>' : '<button type="button" class="v" data-d="' + p.d + '">Ver no desenho</button>') + '</li>';
      }
      const dv = (o.x || []).includes(t) || o.q[t] === 0;
      return '<li><b>' + esc(o.n) + (o.md && o.md[t] ? '<small>' + esc(o.md[t]) + '</small>' : '') + '</b><span class="c nao"></span><span class="q">' + esc(quantas(o.q[t])) + (dv ? ' <em>a conferir</em>' : '') + '</span>' + ((o.v || []).includes(t) ? '<button type="button" class="v" data-g="' + o.g + '">Ver no desenho</button>' : '') + '</li>';
    };
    return '<section><div class="cab"><h2>Opcionais ' + esc(doConjunto(cj, nomeTam(est.tam))) + '</h2><p class="lead">Só vão quando o pedido inclui.</p></div><ul class="opc">' + l.map(linha).join('') + '</ul></section>';
  }

  // kit de parafusos do tamanho escolhido; os que são de um opcional já aparecem em Opcionais
  const PORCA = 'Cada parafuso vai com porca, arruela lisa e arruela de pressão.';
  function blocoKit() {
    const cj = est.cj, t = padrao(cj, est.tam), k = kitDe(cj, est.tam);
    if (!k) return cj.med ? '<section><h2>Kit de parafusos ' + esc(doConjunto(cj, nomeTam(est.tam))) + '</h2><p class="lead">Este tamanho ainda não tem a lista de parafusos.</p></section>' : '';
    const nota = (k.por ? 'Para 1 ' + k.por + '. ' : '') + (k.l.some(x => x.j) ? PORCA : '');
    return '<section><div class="cab"><h2>Kit de parafusos ' + esc(doConjunto(cj, t)) + '</h2><p class="lead">' + esc(nota) + (k.x ? ' <em>Quantidades a conferir.</em>' : '') + '</p></div><ul class="opc">' + k.l.filter(x => !x.o).map(x =>
      '<li><b>' + esc(x.n) + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</b>' + (x.c ? '<a class="c" href="#p-' + esc(x.c) + '">' + esc(x.c) + '</a>' : '<span class="c nao"></span>') + '<span class="q">' + unid(x.q) + '</span>' + ((x.v || []).includes(t) ? '<button type="button" class="v" data-k="' + esc(x.k) + '">Ver no desenho</button>' : '') + '</li>').join('') + '</ul></section>';
  }

  // tudo o que muda quando a pessoa troca o tamanho
  function doTamanho() {
    const cj = est.cj, t = est.tam, l = pecasDe(cj, t), x = est.peca;
    document.querySelectorAll('#tams button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); $('toque').innerHTML = '';
    document.querySelectorAll('#porta button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === est.porta)); $('porta').hidden = !cj.med || !!x; $('livre').hidden = t !== LIVRE || !!x;
    linhaCabine();
    if (x) {
      const c = (l.find(y => y.c.c === x.c.c) || x).c, q = c.q[t], ts = cj.tams.filter(y => y in x.c.q), outras = l.filter(y => y.c.c !== x.c.c);
      $('sub').innerHTML = '<b>' + (q ? pecas(q) : '') + (t === LIVRE ? ' na ' + esc(nomeTam(t)) : ts.length > 1 ? ' no ' + esc(t) : '') + '</b>' + (x.c.kg ? ', ' + num(x.c.kg, 2) + (q === 1 ? ' kg' : ' kg cada') : '') + (q && duvida(c, t) ? '. Quantidade a conferir.' : '');
      $('corpo').innerHTML = ficha(x, ts) + (outras.length ? '<section><h2>Outras peças ' + esc(doConjunto(cj, nomeTam(t))) + '</h2>' + lista(outras) + '</section>' : '');
      abre3d(x.p.d); return;
    }
    const nota = [cj.recado[t], cj.med && window.Cabine.recado(cj, t, est.porta, est.livre), cj.recado['*']].filter(Boolean).join(' ');
    $('sub').innerHTML = (cj.tams.length > 1 ? '<b>' + esc(nomeTam(t)) + ':</b> ' : '') + (l.length > 1 ? l.length + ' peças diferentes' : '1 peça');
    $('corpo').innerHTML = '<section><div class="cab"><h2>' + (l.length > 1 ? 'Peças ' : 'Peça ') + esc(doConjunto(cj, nomeTam(t))) + '</h2>' + (nota ? '<p class="lead">' + esc(nota) + '</p>' : '') + '</div>' + lista(l) + '</section>' + blocoOpcionais();
    abre3d(null);
  }

  // livre: texto do botão do tamanho escrito pela pessoa, quando há
  function botoes(ts, livre) { $('tams').innerHTML = ts.length > 1 || livre ? ts.map(t => [t, t]).concat(livre ? [[LIVRE, livre]] : []).map(x => '<button type="button" data-t="' + esc(x[0]) + '">' + esc(x[1]) + '</button>').join('') : ''; }

  function telaConjunto(cj) {
    if (cj.med) { if (!est.aberta || !est.cab) return telaEscolha(cj); est.cj = cj; volta(); if (est.tam === LIVRE) escreve(); }
    if (est.cj !== cj || !(cj.tams.includes(est.tam) || (est.tam === LIVRE && cj.med))) est.tam = escolhe(cj.tams);
    est.cj = cj; est.peca = null; $('palco').hidden = false; fila(D.conjuntos, cj);
    $('volta').innerHTML = $('cod').innerHTML = ''; $('tit').textContent = cj.nome; botoes(cj.tams, cj.med && 'Outro tamanho'); doTamanho();
  }

  // ---------- ficha de uma peça
  function telaPeca(cod, conjunto) {
    const l = porCodigo[cod]; if (!l) return itens[cod] ? telaItem(itens[cod]) : telaNada(cod);
    const x = l.find(y => y.cj.id === conjunto) || l[0], ts = x.cj.tams.filter(t => t in x.c.q);
    let livre = '';
    if (x.cj.med && est.cab) { est.cj = x.cj; est.aberta = true; volta(); if (est.tam === LIVRE) est.tam = padrao(x.cj, LIVRE) || LIVRE; }
    if (x.cj.med) {                                               // há peça que só existe com um tipo de porta, e código que também serve no tamanho escrito
      const tem = (t, porta) => window.Cabine.lista(x.cj, t, porta, est.livre).some(y => y.c.c === cod), agora = est.cj === x.cj && est.tam === LIVRE;
      if (!(agora && tem(LIVRE, est.porta))) est.porta = [est.porta, 'dir', 'cen'].find(p => tem(ts[0], p));
      if (est.livre && !padrao(x.cj, LIVRE) && tem(LIVRE, est.porta)) livre = nomeTam(LIVRE);
    }
    if (est.cj !== x.cj || !(ts.includes(est.tam) || (est.tam === LIVRE && livre))) est.tam = escolhe(ts);
    est.cj = x.cj; est.peca = x; $('palco').hidden = false; fila(D.conjuntos, null);
    $('volta').innerHTML = '<a href="#' + x.cj.id + '">‹ ' + esc(x.cj.nome) + '</a>'; $('tit').textContent = x.p.n; $('cod').textContent = cod; botoes(ts, livre); doTamanho();
  }

  // "1250 x 300" é a chapa aberta, "caixa 35 x 139 x 752" é a peça pronta e "comp. 1090" é o comprimento
  function medida(m) {
    let x; if ((x = /^comp\. (.+)$/.exec(m))) return ['Medida', 'Comprimento ' + esc(x[1]) + ' mm'];
    if ((x = /^caixa (.+)$/.exec(m) || /^(.+) \(dobrada\)$/.exec(m))) return ['Medida', esc(x[1]) + ' mm', /dobrada/.test(m) ? 'Peça já dobrada' : 'Tamanho da peça pronta'];
    return ['Medida', esc(m) + ' mm', 'Chapa aberta, antes da dobra'];
  }

  function ficha({ cj, p, c }, ts) {
    const outros = porCodigo[c.c].filter(x => x.cj !== cj).map(x => '<a href="' + fichaDe(c.c, x.cj) + '">' + esc(x.cj.nome) + '</a> (' + esc(junta(x.cj.tams.filter(t => t in x.c.q))) + ')');
    const inox = c.i4 ? 'Inox 430: ' + num(c.i4, 2) + ' kg. Inox 304: ' + num(c.i3, 2) + ' kg.' : '';
    const l = [['Vai em', esc(cj.nome), outros.length ? 'Também em ' + outros.join(', ') : '']];
    if (cj.tams.length > 1) l.push(['Serve', esc(faixa(ts))]);
    if (cj.med && PORTA_DE[p.d]) l.push(['Abertura da porta', ...PORTA_DE[p.d]]);
    if (c.ch) l.push(['Chapa', num(c.ch) + ' mm', c.cf ? 'Espessura a confirmar' : '']);
    if (c.md) l.push(medida(c.md));
    if (c.kg) l.push(['Peso de uma', num(c.kg, 2) + ' kg', (c.est ? 'Estimado.' : 'Calculado pelo desenho.') + (inox ? ' ' + inox : '')]);
    l.push(['Número no desenho', String(p.num)]);
    return '<section><h2>Ficha da peça</h2><dl class="ficha">' + l.map(x => '<div><dt>' + x[0] + '</dt><dd>' + x[1] + (x[2] ? '<small>' + x[2] + '</small>' : '') + '</dd></div>').join('') + '</dl></section>';
  }

  // ---------- telas sem 3D
  function semPalco() { est.cj = est.peca = null; $('palco').hidden = true; fila(D.conjuntos, null); }

  const ehKit = x => x.a[0] === '4';
  function telaItem(x) {
    semPalco(); const onde = vaiEm(D, x.c), l = [['Tipo', x.t[1]], ['Especificação', x.e[1] || 'Sem nome no índice'], ['Medida', x.m]];
    if (onde.some(y => y.x.j)) l.push(['Vai com', 'Porca, arruela lisa e arruela de pressão']);
    $('corpo').innerHTML = '<section><p><a class="volta" href="#' + 'kits">‹ Kits' + '</a></p><h1>' + esc(nomeItem(x)) + '</h1><p class="codao">' + esc(x.c) + '</p><dl class="ficha">' +
      l.map(y => '<div><dt>' + y[0] + '</dt><dd>' + esc(y[1]) + '</dd></div>').join('') + '</dl></section>' +
      (onde.length ? '<section><h2>Onde vai</h2><table class="kit"><thead><tr><th scope="col">Conjunto</th><th scope="col">Unidades</th></tr></thead><tbody>' + onde.map(y =>
        '<tr><th scope="row">' + (y.k.cj ? '<a href="#' + y.k.cj + '">' + esc(y.k.n) + '</a>' : esc(y.k.n)) + '<small>' + [y.k.t ? faixa(y.k.t) : '', y.k.por ? 'para 1 ' + y.k.por : ''].filter(Boolean).map(esc).join(', ') + '</small></th><td><b>' + y.x.q + '</b>' + (y.k.x ? '<small>a conferir</small>' : '') + '</td></tr>').join('') + '</tbody></table></section>' : '');
  }

  function telaNada(cod) {
    semPalco();
    $('corpo').innerHTML = '<section><h1>Código ' + esc(cod) + ' não encontrado</h1><p class="lead">Confira o número na etiqueta ou procure pelo nome da peça lá em cima.</p><p><a class="volta" href="#arcada-inferior">Ver todas as peças</a></p></section>';
  }

  // códigos do índice, com a medida em cima e o código embaixo
  const codigos = (a, nome) => {
    const l = agrupa(D.indice).filter(x => x.a[0] === a);
    return l.length ? '<section><h2>' + nome + '</h2><div class="grade">' + l.map(x => '<div class="scroll"><table class="mini"><caption>' + esc(x.t[1]) + (x.e[1] ? ' › ' + esc(x.e[1]) : '') + '</caption><thead><tr>' + x.l.map(y => '<th scope="col">' + esc(y.m) + '</th>').join('') + '</tr></thead><tbody><tr>' + x.l.map(y => '<td><a href="#p-' + esc(y.c) + '">' + esc(y.c) + '</a></td>').join('') + '</tr></tbody></table></div>').join('') + '</div></section>' : '';
  };

  // um quadro por conjunto: o parafuso ao lado, os tamanhos em cima
  function quadro(g) {
    const itensDe = []; g.l.forEach(k => k.l.forEach(x => { if (!itensDe.some(y => y.k === x.k && !y.o === !x.o)) itensDe.push(x); }));
    const nota = [g.l[0].por ? 'para 1 ' + g.l[0].por : ''].concat(g.l.every(k => k.x) ? 'a conferir' : []).filter(Boolean).join(', '), parte = g.l.some(k => k.x) && !g.l.every(k => k.x);
    return '<section class="quadro"><h2>' + (g.cj ? '<a href="#' + g.id + '">' + esc(g.nome) + '</a>' : esc(g.nome)) + '</h2>' + (nota ? '<p>' + esc(nota.charAt(0).toUpperCase() + nota.slice(1)) + '</p>' : '') +
      '<table class="kit"><thead><tr><th scope="col">Item</th>' + g.l.map(k => '<th scope="col">' + esc(k.t && (g.l.length > 1 || g.cj.tams.length > k.t.length) ? faixa(k.t) : 'Unidades') + (parte && k.x ? '<small>a conferir</small>' : '') + '</th>').join('') + '</tr></thead><tbody>' +
      itensDe.map(x => '<tr><th scope="row">' + esc(x.n) + (x.o ? ' <em>opcional</em>' : '') + (x.c ? '<a class="c" href="#p-' + esc(x.c) + '">' + esc(x.c) + '</a>' : '') + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</th>' + g.l.map(k => { const y = k.l.find(z => z.k === x.k && !z.o === !x.o); return '<td>' + (y ? '<b>' + y.q + '</b>' : '<span aria-label="não leva">–</span>') + '</td>'; }).join('') + '</tr>').join('') + '</tbody></table></section>';
  }

  function telaKits() {
    semPalco();
    $('corpo').innerHTML = '<section><h1>Kits de parafusos</h1><p class="lead">' + PORCA + ' É a quantidade que a montagem usa, sem sobra.</p></section><div class="quadros">' + kitsPorConjunto(D).map(quadro).join('') + '</div>' + codigos('4', 'Códigos dos kits');
  }

  function rota(h) {
    const f = /^p-([^-]*)-?(.*)$/.exec(h), i = f && !porCodigo[f[1]] && itens[f[1]], outras = {  };
    if (outras[h]) outras[h](); else if (f) telaPeca(f[1], f[2]); else telaConjunto(D.conjuntos.find(c => c.id === h) || D.conjuntos[0]);
    menu(outras[h] ? h : i ? 'kits' : 'pecas');
  }

  // ---------- outro tamanho: a pessoa escreve a medida, e a lista e o 3D mudam quando ela para de escrever
  const campos = () => [...document.querySelectorAll('#livre input')];
  function escreve() { campos().forEach(i => { i.value = est.livre[i.name]; }); avisa(null); }
  function avisa(r) { $('livre-erro').textContent = r ? r.t : ''; campos().forEach(i => { r && r.k === i.name ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'); }); }
  function ligaLivre() {
    let espera;
    const vale = () => {
      const l = {}; campos().forEach(i => { l[i.name] = +i.value; }); const r = window.Cabine.erro(l); avisa(r);
      if (!r && ['F', 'L', 'P'].some(k => l[k] !== est.livre[k])) { est.livre = l; escolheu(); doTamanho(); }
    };
    $('livre').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, ''); clearTimeout(espera); espera = setTimeout(vale, 700); });
    $('livre').addEventListener('change', () => { clearTimeout(espera); vale(); });
    $('livre').addEventListener('submit', e => { e.preventDefault(); clearTimeout(espera); vale(); });
  }

  function liga() {
    busca(porCodigo, itens);
    $('tams').addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      if (b.dataset.t === LIVRE) { if (!est.livre) est.livre = window.Cabine.doPadrao(est.cj, est.tam); est.tam = LIVRE; escreve(); }
      else { est.tam = b.dataset.t; if (!est.pref || !serve(est.tam, est.pref)) est.pref = est.tam; }
      escolheu(); doTamanho();
    });
    $('porta').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) { est.porta = b.dataset.p; escolheu(); doTamanho(); } });
    ligaLivre();
    $('cab').addEventListener('click', e => { if (e.target.closest('[data-trocar]')) est.aberta = false; });
    $('corpo').addEventListener('click', e => { const b = e.target.closest('[data-abre]'); if (b) abreCabine(b.dataset.abre); });
    $('corpo').addEventListener('input', e => { if (e.target.closest('#especial')) e.target.value = e.target.value.replace(/\D/g, ''); });
    $('corpo').addEventListener('submit', e => {
      if (e.target.id !== 'especial') return; e.preventDefault();
      const l = {}, cs = [...e.target.querySelectorAll('input')]; cs.forEach(i => { l[i.name] = +i.value; }); const r = window.Cabine.erro(l);
      $('esp-erro').textContent = r ? r.t : ''; cs.forEach(i => { r && r.k === i.name ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'); });
      if (r) { const i = cs.find(y => y.name === r.k); if (i) i.focus(); } else abreCabine(LIVRE, l);
    });
    $('corpo').addEventListener('click', e => {
      const b = e.target.closest('[data-g],[data-k],[data-d]'); if (!b || !palco || !palco.modelo) return;
      const n = b.dataset.d ? (tocou({ d: b.dataset.d }), 1) : b.dataset.g ? mostraOpcional(est.cj.opc.find(o => o.g === b.dataset.g)) : mostraParafuso(kitDe(est.cj, est.tam).l.find(x => x.k === b.dataset.k && !x.o));
      if (n > 2) palco.tudo(); else palco.perto(); $('palco').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    });
    $('sep').addEventListener('input', e => { if (palco) { palco.separa(e.target.value / 100); palco.tudo(true); } });
    $('b-paraf').addEventListener('click', e => { const s = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', s); palco && palco.parafusos(s); });
    const faz = (id, f) => $(id).addEventListener('click', () => palco && palco.modelo && f());
    faz('b-mais', () => palco.zoom(.8)); faz('b-menos', () => palco.zoom(1.25)); faz('b-tudo', () => palco.tudo()); faz('b-perto', () => palco.perto());
  }

  fetch('dados.json').then(r => r.json()).then(d => {
    D = d; ({ porCodigo, itens } = indexa(D));
    try { palco = new window.Palco($('tres'), { tocou, esquerda: () => innerWidth > 860 ? document.querySelector('.fala').getBoundingClientRect().right : 0, embaixo: () => innerWidth > 860 ? 56 : 0, progresso: f => { $('carga-b').style.width = Math.round(f * 100) + '%'; } }); }
    catch (e) { $('carga-t').textContent = 'Este aparelho não abre o desenho'; document.querySelector('.botoes').hidden = true; }
    lembra(); liga(); navega(rota);
  }).catch(() => { $('sub').textContent = 'A lista de peças não abriu. Atualize a página.'; });
})();
