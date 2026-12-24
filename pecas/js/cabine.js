// Cabine em qualquer tamanho e com a porta no centro ou de um dos lados: as contas de cada peça e o ajuste do 3D.
// As contas saíram do projeto do Inventor. Conferidas nos 6 tamanhos padrão e em duas cabines especiais do projeto: 1450 x 2050 e 1500 x 1500.
window.Cabine = (function () {
  'use strict';
  const LIVRE = 'livre';
  const mm = x => String(Math.round(x * 2) / 2).replace('.', ',');

  // o que sai da largura (F), do fundo (L) e do vão da porta (P)
  function conta({ F, L, P }, porta) {
    let nL = Math.floor((L - 330) / 355), E = L - 330 - 355 * nL; const curta = E < 60;       // sobrou pouco: tira uma lateral de 355 e a menor cresce
    if (curta) { nL--; E += 355; }
    const par = F < 1060 ? 0 : F < 1400 ? 170 : 355;             // parede do fundo, dos dois lados da Lateral D: nada, duas de 170 ou duas de 355
    return { F, L, P, porta, nL, E, curta, par, D: F - { 0: 660, 170: 1040, 355: 1377 }[par], B: porta === 'cen' ? (F - P) / 2 : F - 70 - P, reforcos: F < 1200 ? 4 : 6 };
  }

  // de cada peça: [quantidade, medida usada só para achar o código]
  const lateral = v => v.porta === 'cen' ? 0 : 1, sub = (v, a, b) => (v.F / 3 + a) * (v.L + b);
  const REGRA = {
    'CB-01': v => [2 * v.nL + (v.par === 355 ? 2 : 0), ''],
    'CB-02': v => [2, mm(v.E) + ' x 2520'],
    'CB-03': () => [1], 'CB-04': () => [1], 'CB-05': () => [2, ''],
    'CB-06': v => [1, mm(v.D) + ' x 2520'],
    'e170': v => [v.par === 170 ? 2 : 0, '170 x 2520'],
    'CB-07': v => [lateral(v), ''],
    'CB-08': v => [2 - lateral(v), mm(v.B) + ' x 2520'],
    'CB-09': v => [1, mm(v.P) + ' x 435'],
    'CB-10': v => [lateral(v), mm(v.P / 2)],
    'CB-11': v => [2, Math.round(v.F / 3 - 2) + ' x ' + mm(v.L - 5)],
    'CB-12': v => [1, Math.round(v.F / 3 - 2) + ' x ' + mm(v.L - 5)],
    'CB-13': v => [2, '70 x ' + mm(v.L - 17)],
    'CB-14': v => [1, '70 x ' + mm(v.F - 2)],
    'CB-15': v => [2, '65 x ' + mm(v.L - 17)],
    'CB-16': () => [6, ''],
    'CB-17': v => [2, mm(v.F + 46) + ' x ' + mm(v.L / 2)],
    'CB-18': v => [2, mm(v.F - 10)],
    'CB-19': v => [2, mm(v.L / 2 - 30)],
    'CB-20': v => [2, mm(v.L / 2 - 230)],
    'CB-21': () => [8, ''],
    'CB-22': v => [1, mm(v.F + 44) + ' x ' + mm(v.L + 22)],
    'CB-23': v => [v.reforcos, mm(v.L - 40)],
    'CB-24': () => [2, ''],
    'CB-25': v => [1, mm(v.P)],
    'CB-26': v => [1, mm(v.P - 20) + ' x 630'],
    'CB-27': () => [1, ''],
    'CB-28': v => [4, mm(v.L - 92)],
    'CB-29': v => [2, mm(v.F - 256)],
    'CB-30': () => [4], 'CB-31': () => [4, ''],
    'CB-32': v => [1, mm(v.F - 20)],
    'CB-33': () => [2, ''],
    'CB-34': v => [2, mm(v.F - 50)],
  };
  // peças que só vão com um tipo de porta
  const DUAS = 'Com porta de 2 folhas vai só a tapa vista 2', PORTA_DE = { 'CB-07': ['Lateral direita'], 'CB-08': ['Central'], 'CB-10': ['Lateral', DUAS] };
  const E170 = { g: 'e170', n: 'Peça E 170', num: '', cods: [] };

  const doPadrao = (cj, t) => ({ F: cj.med[t][0], L: cj.med[t][1], P: cj.med[t][2] });
  const igual = (cj, l) => cj.tams.find(t => { const m = doPadrao(cj, t); return m.F === l.F && m.L === l.L && m.P === l.P; });
  // a peça de outro tamanho tem código quando sai igual à de um tamanho padrão
  const codigo = (cj, p, m) => m ? p.cods.find(c => Object.keys(c.q).some(t => REGRA[p.d](conta(doPadrao(cj, t), 'cen'))[1] === m)) : p.cods[0];
  function doTamanhoPadrao(cj, s, t, porta) {
    const l = [];
    cj.pecas.forEach(p => {
      const c = p.cods.find(x => s in x.q); if (!c) return;
      if ((p.d === 'CB-07' || p.d === 'CB-10') && porta === 'cen') return;
      if (p.d === 'CB-08' && porta !== 'cen') { l.push({ p: Object.assign({}, p, { n: 'Lateral B' }), c: { c: '', q: { [t]: 1 } } }); return; }
      if (p.d === 'CB-07' && porta === 'esq') { l.push({ p, c: { c: '', q: { [t]: 1 } } }); return; }
      c = Object.assign({}, c, { q: { [t]: c.q[s] } });
      l.push({ p, c: p.d === 'CB-10' ? Object.assign({}, c, { ob: DUAS }) : c });
    });
    return l;
  }
  function lista(cj, t, porta, livre) {
    const s = t === LIVRE ? igual(cj, livre) : t;
    if (s) return doTamanhoPadrao(cj, s, t, porta);
    const v = conta(livre, porta), l = [], todas = cj.pecas.slice(); todas.splice(todas.findIndex(p => p.d === 'CB-06') + 1, 0, E170);
    todas.forEach(p => {
      const [q, m] = REGRA[p.d || p.g](v); if (!q) return;
      const c = p.d === 'CB-07' && porta === 'esq' ? null : codigo(cj, p, m);
      l.push({ p: p.d === 'CB-08' && q === 1 ? Object.assign({}, p, { n: 'Lateral B' }) : p, c: { c: c ? c.c : '', q: { [t]: q }, ob: p.d === 'CB-10' ? DUAS : '' } });
    });
    return l;
  }
  function recado(cj, t, porta, livre) {
    const r = [];
    if (t === LIVRE && !igual(cj, livre)) r.push('Tamanho especial: as peças sem código são feitas sob medida. O desenho é o do tamanho padrão mais parecido.');
    else if (porta !== 'dir') r.push('O desenho mostra a porta lateral direita.');
    return r.join(' ');
  }
  // o que a pessoa escreveu serve?
  const LIMITE = { F: [800, 2000, 'A largura vai'], L: [800, 2500, 'O fundo vai'], P: [600, 1200, 'A porta vai'] };
  function erro(l) {
    for (const k in LIMITE) { const [a, b, n] = LIMITE[k]; if (!(l[k] >= a && l[k] <= b)) return { k, t: n + ' de ' + a + ' a ' + b + ' mm.' }; }
    return l.F < l.P + 100 ? { k: 'F', t: 'Com porta de ' + l.P + ' mm, a largura começa em ' + (l.P + 100) + ' mm.' } : null;
  }

  // o desenho do tamanho padrão mais parecido, com o mesmo tipo de parede no fundo
  const longe = (a, b) => Math.abs(a.F - b.F) + Math.abs(a.L - b.L);
  function desenho(cj, t, porta, livre) {
    if (t !== LIVRE || igual(cj, livre)) return { k: cj.m[t === LIVRE ? igual(cj, livre) : t] };
    const v = conta(livre, porta), iguais = cj.tams.filter(x => conta(doPadrao(cj, x), 'dir').par === v.par);
    const base = (iguais.length ? iguais : cj.tams).slice().sort((a, b) => longe(doPadrao(cj, a), v) - longe(doPadrao(cj, b), v))[0];
    return { k: cj.m[base] };
  }
  return { LIVRE, PORTA_DE, lista, recado, erro, desenho, igual, doPadrao };
})();
