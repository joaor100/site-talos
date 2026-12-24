// O que as duas páginas usam do mesmo jeito: textos, menu, faixa de conjuntos e busca.
window.Comum = (function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n, casas) => Number(n || 0).toLocaleString('pt-BR', casas == null ? {} : { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const pecas = n => n === 1 ? '1 peça' : n + ' peças';
  const junta = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1];
  const faixa = l => l.length > 2 && l.every(t => /^\d+P$/.test(t)) ? 'do ' + l[0] + ' ao ' + l[l.length - 1] : junta(l);
  const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const baixa = s => s.charAt(0).toLowerCase() + s.slice(1);

  // "da arcada inferior", "do contrapeso até 1000 kg"
  function doConjunto(cj, tam) {
    const t = !tam || cj.tams.length < 2 ? '' : ' ' + (/^(Até|Mais|Padrão|Baixa|Hidráulico|Duplo|Unilateral)/.test(tam) ? baixa(tam) : tam);
    return (/^(Arcada|Cabine|Base|Porta)/.test(cj.nome) ? 'da ' : 'do ') + baixa(cj.nome) + t;
  }

  // de cada código para a peça e o conjunto (a mesma peça pode ir em mais de um)
  function indexa(D) {
    const porCodigo = {}, itens = {};
    D.conjuntos.forEach(cj => cj.pecas.forEach(p => p.cods.forEach(c => (porCodigo[c.c] = porCodigo[c.c] || []).push({ cj, p, c }))));
    D.indice.forEach(x => { if (x.c) itens[x.c] = x; });
    return { porCodigo, itens };
  }

  const nomeItem = x => (x.e[1] || x.t[1]) + ' ' + x.m;

  // kits de parafusos: uma tabela por conjunto, com os tamanhos em cima, e onde vai cada código
  const kitsPorConjunto = D => { const g = []; D.kits.forEach(k => { const id = k.cj || k.n, x = g.find(y => y.id === id); if (x) x.l.push(k); else g.push({ id, nome: k.n, cj: D.conjuntos.find(c => c.id === k.cj), l: [k] }); }); return g; };
  const vaiEm = (D, cod) => D.kits.flatMap(k => k.l.filter(x => x.c === cod).map(x => ({ k, x })));
  const unid = q => q === 1 ? '1 unidade' : q + ' unidades';

  // itens do índice agrupados: aquisição, tipo e especificação
  function agrupa(l) {
    const g = [];
    l.forEach(x => {
      const k = x.a.join(' ') + '|' + x.t.join(' ') + '|' + x.e.join(' '); let y = g.find(z => z.k === k);
      if (!y) g.push(y = { k, a: x.a, t: x.t, e: x.e, l: [] }); y.l.push(x);
    });
    return g.sort((a, b) => a.k < b.k ? -1 : 1);
  }

  function menu(v) {
    document.querySelectorAll('.topo nav a').forEach(a => { const on = a.dataset.v === v; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  }

  // faixa com todos os conjuntos; as setas só aparecem quando há mais para o lado
  function fila(conjuntos, atual) {
    const f = $('fila'); f.hidden = !atual; if (!atual) return;
    if (!f.firstChild) {
      f.innerHTML = '<button type="button" aria-label="Conjuntos anteriores">‹</button><ul>' + conjuntos.map(c => '<li><a href="#' + c.id + '"><img src="img/' + c.id + '.webp" alt="" width="54" height="40">' + esc(c.nome) + '</a></li>').join('') + '</ul><button type="button" aria-label="Mais conjuntos">›</button>';
      const l = f.children[1], setas = () => { f.children[0].hidden = l.scrollLeft < 8; f.children[2].hidden = l.scrollLeft > l.scrollWidth - l.clientWidth - 8; };
      l.addEventListener('scroll', setas, { passive: true }); addEventListener('resize', setas);
      f.children[0].addEventListener('click', () => l.scrollBy({ left: -l.clientWidth * .7, behavior: 'smooth' }));
      f.children[2].addEventListener('click', () => l.scrollBy({ left: l.clientWidth * .7, behavior: 'smooth' }));
      f.setas = setas;
    }
    f.querySelectorAll('a').forEach(a => {
      const on = a.getAttribute('href') === '#' + atual.id; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
      if (on) { const l = f.children[1], li = a.parentNode; l.scrollLeft = li.offsetLeft - (l.clientWidth - li.offsetWidth) / 2; }
    });
    f.setas();
  }

  // busca do topo: por código ou por nome
  function busca(porCodigo, itens) {
    const campo = $('procura'), a = $('achados');
    campo.addEventListener('input', () => {
      const t = semAcento(campo.value.trim()), r = []; if (!t) { a.hidden = true; return; }
      for (const c in porCodigo) { const x = porCodigo[c][0]; if (c.startsWith(t) || semAcento(x.p.n).includes(t)) r.push([c, x.p.n, x.cj.nome + (x.cj.tams.length > 1 ? ', ' + junta(x.cj.tams.filter(y => y in x.c.q)) : '')]); if (r.length > 60) break; }
      for (const c in itens) if (!porCodigo[c] && (c.startsWith(t) || semAcento(nomeItem(itens[c]) + ' ' + itens[c].t[1]).includes(t))) r.push([c, nomeItem(itens[c]), itens[c].t[1]]);
      a.innerHTML = r.length ? r.slice(0, 7).map(x => '<a href="#p-' + esc(x[0]) + '"><b>' + esc(x[0]) + '</b><span>' + esc(x[1]) + '</span><small>' + esc(x[2]) + '</small></a>').join('') : '<p>Nada com esse código ou nome.</p>';
      a.hidden = false;
    });
    $('busca').addEventListener('submit', e => { e.preventDefault(); const l = a.querySelector('a'); if (l) { location.hash = l.getAttribute('href'); campo.value = ''; a.hidden = true; } });
    document.addEventListener('click', e => { if (!e.target.closest('#busca')) a.hidden = true; else if (e.target.closest('#achados a')) { campo.value = ''; a.hidden = true; } });
  }

  // troca a tela quando muda o endereço, e volta para o alto da página
  function navega(rota) {
    let primeira = true;
    const vai = () => { $('achados').hidden = true; rota(decodeURIComponent(location.hash.slice(1))); if (!primeira) window.scrollTo(0, 0); primeira = false; };
    addEventListener('hashchange', vai); vai();
  }

  return { $, esc, num, pecas, junta, faixa, baixa, doConjunto, indexa, nomeItem, kitsPorConjunto, vaiEm, unid, agrupa, menu, fila, busca, navega };
})();
