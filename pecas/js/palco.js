// Palco 3D: mostra a montagem lida do Inventor, com a peça escolhida acesa em cobre.
// Cada arquivo de 3d/ traz as peças (malha) e as posições reais de cada uma na montagem, em centímetros.
(function () {
  'use strict';
  const T = window.THREE;
  const COBRE = 0xb8562f;

  // giro (graus) para deixar cada modelo em pé, e de onde a câmera olha [volta, altura] em graus
  const VISTA = {
    ai: { olhar: [58, 12] }, as: { olhar: [58, 12] }, arc_lat: { olhar: [42, 12] },
    arc_lat_baixa: { giro: [0, 0, 90], olhar: [42, 12] }, cba: { olhar: [32, 16] },
    pc: { olhar: [24, 8] }, pg: { olhar: [24, 8] }
  };

  // material das peças compradas, pela posição na lista (a escolha é feita em gera_dados.py)
  const TINTAS = [
    { color: 0xb9c0c6, metalness: .95, roughness: .3 },   // parafusos, pinos e cabos
    { color: 0x4d5a64, metalness: .7, roughness: .42 },   // polias e máquina
    { color: 0xe9e7e0, metalness: 0, roughness: .55 },    // nylon
    { color: 0x23272b, metalness: 0, roughness: .8 },     // borracha
    { color: 0xe6eef3, metalness: 1, roughness: .04 },    // espelho
    { color: 0x8b8f91, metalness: 0, roughness: .95 }     // pedra
  ];
  // três tons de aço, para uma chapa não se confundir com a do lado
  const ACO = [0xa0a9b0, 0x8a949c, 0xb0b8be];

  function bytes(s) {
    const b = atob(s), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u.buffer;
  }

  // sala com painéis de luz: é o que dá o reflexo de metal
  function ambiente(r) {
    const s = new T.Scene();
    const sala = new T.Mesh(new T.BoxGeometry(24, 16, 24), new T.MeshBasicMaterial({ color: 0x34444f, side: T.BackSide }));
    s.add(sala);
    const luz = (cor, forca, l, a, p, x, y, z) => {
      const m = new T.Mesh(new T.BoxGeometry(l, a, p), new T.MeshBasicMaterial({ color: new T.Color(cor).multiplyScalar(forca) }));
      m.position.set(x, y, z); s.add(m);
    };
    luz(0xffffff, 7, 10, .2, 5, 0, 7.6, 0);     // teto
    luz(0xffffff, 3.4, .2, 9, 5, -11.6, 1, 4);   // janela à esquerda
    luz(0xcfe0ff, 1.5, .2, 5, 8, 11.6, 2, -4);   // rebatedor frio à direita
    luz(0xffd9c4, 1.1, 7, 4, .2, 5, 2, 11.6);    // rebatedor quente na frente
    luz(0x0c1a24, 1, 23, .2, 23, 0, -7.8, 0);    // chão escuro
    const g = new T.PMREMGenerator(r), t = g.fromScene(s, .03).texture;
    g.dispose(); return t;
  }

  // chapa laminada: manchas e riscos bem leves no brilho, para o aço não parecer plástico
  function chapa() {
    const c = document.createElement('canvas'), n = 512; c.width = c.height = n; const x = c.getContext('2d'); let s = 7;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const repete = f => { for (const a of [-n, 0, n]) for (const b of [-n, 0, n]) { x.save(); x.translate(a, b); f(); x.restore(); } };
    x.fillStyle = '#a0a0a0'; x.fillRect(0, 0, n, n);
    for (let i = 0; i < 130; i++) { const v = 90 + r() * 140 | 0, p = [r() * n, r() * n, 20 + r() * 70, 8 + r() * 26, r() * 3]; x.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',.09)'; repete(() => { x.beginPath(); x.ellipse(p[0], p[1], p[2], p[3], p[4], 0, 7); x.fill(); }); }
    for (let i = 0; i < 700; i++) { const v = r() < .5 ? 70 : 225, a = r() * n, b = r() * n, l = 20 + r() * 110; x.strokeStyle = 'rgba(' + v + ',' + v + ',' + v + ',.1)'; repete(() => { x.beginPath(); x.moveTo(a, b); x.lineTo(a + l, b + (l - 60) * .02); x.stroke(); }); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
  }

  // a textura entra pelo lado da face: cada chapa recebe o desenho reto, sem esticar
  function planifica(geo) {
    const p = geo.attributes.position.array, n = geo.attributes.normal.array, uv = new Float32Array(p.length / 3 * 2);
    for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
      const a = Math.abs(n[i]), b = Math.abs(n[i + 1]), c = Math.abs(n[i + 2]);
      uv[j] = (a > b && a > c ? p[i + 2] : p[i]) / .45; uv[j + 1] = (b > a && b > c ? p[i + 2] : p[i + 1]) / .45;
    }
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  }

  function anel() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.lineWidth = 9; x.strokeStyle = '#fff'; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke();
    x.lineWidth = 7; x.strokeStyle = '#e0703f'; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke();
    return new T.CanvasTexture(c);
  }

  class Palco {
    // malha de uma peça do arquivo: vértices em centímetros e triângulos
    static vertices(p) { const q = new Int16Array(bytes(p.v)), v = new Float32Array(q.length); for (let j = 0; j < q.length; j++) v[j] = q[j] * p.e + p.c[j % 3]; return v; }
    static indices(p) { const b = bytes(p.i); return p.b === 16 ? new Uint16Array(b) : new Uint32Array(b); }

    constructor(el, aviso) {
      this.el = el; this.aviso = aviso || {}; this.guarda = {}; this.ajustados = []; this.modelo = null; this.sujo = true; this.k = 0;
      const r = this.r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!this.aviso.foto });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1;
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
      el.appendChild(r.domElement);
      this.cena = new T.Scene(); this.cena.environment = ambiente(r);
      this.cam = new T.PerspectiveCamera(27, 1, .02, 200);
      this.toque();
      const c = this.ctl = new T.OrbitControls(this.cam, r.domElement);
      r.domElement.style.touchAction = 'pan-y'; c.enableDamping = true; c.dampingFactor = .12; c.screenSpacePanning = true; c.addEventListener('change', () => { this.sujo = true; });
      const sol = this.sol = new T.DirectionalLight(0xfff6ee, 2.5); sol.castShadow = true;
      sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -.0004; sol.shadow.normalBias = .004;
      this.cena.add(sol, sol.target, new T.HemisphereLight(0xeaf2f8, 0x1b3345, .14));
      this.chao = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: .34 }));
      this.chao.rotation.x = -Math.PI / 2; this.chao.receiveShadow = true; this.cena.add(this.chao);
      this.anel = anel(); this.chapa = chapa();
      this.calmo = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      new ResizeObserver(() => this.tamanho()).observe(el); this.tamanho();
      const laco = () => {
        requestAnimationFrame(laco);
        if (!this.el.clientWidth || !this.modelo) return;
        if (this.anima) this.anima();
        this.ctl.update();
        if (this.sujo) { this.sujo = false; r.render(this.cena, this.cam); }
      };
      laco();
    }

    tamanho() {
      const l = this.el.clientWidth, a = this.el.clientHeight; if (!l || !a) return;
      const esq = this.aviso.esquerda ? this.aviso.esquerda() : 0;   // texto por cima, à esquerda: o modelo vai para o meio do espaço livre
      this.r.setSize(l, a, false); this.cam.aspect = l / a; this.livre = Math.max(.3, (l - esq) / a);
      const pe = this.aviso.embaixo ? this.aviso.embaixo() : 0; this.alto = (a - pe) / a;   // botões por cima, embaixo: o modelo sobe
      if (esq || pe) this.cam.setViewOffset(l, a, -esq / 2, pe / 2, l, a); else this.cam.clearViewOffset();
      this.cam.updateProjectionMatrix(); this.sujo = true;
      if (this.modelo && this.enquadre) this.enquadre();
    }

    // o último arquivo fica à mão: a cabine é refeita a cada medida escrita
    baixa(k, total) {
      if (!this.cru || this.cru.k !== k) { const c = this.cru = { k, d: this.arquivo(k, total) }; c.d.catch(() => { if (this.cru === c) this.cru = null; }); }
      return this.cru.d;
    }

    async arquivo(k, total) {
      const res = await fetch('3d/' + k + '.json'); if (!res.ok) throw new Error('sem arquivo');
      const partes = []; let n = 0; const lê = res.body.getReader();
      for (;;) {
        const { done, value } = await lê.read(); if (done) break;
        partes.push(value); n += value.length; if (this.aviso.progresso) this.aviso.progresso(Math.min(1, n / (total || n)));
      }
      return JSON.parse(await new Blob(partes).text());
    }

    // modelo pronto para a cena. muda = ajuste feito no aparelho, como a cabine de outro tamanho; desses só ficam guardados os 4 últimos
    async pega(k, total, muda, pedido) {
      const chave = muda ? muda.chave : k; if (this.guarda[chave]) return this.guarda[chave];
      const d = await this.baixa(k, total); if (pedido !== this.pedido) return null;      // já escolheram outro: não monta à toa
      const mo = this.guarda[chave] = this.monta(muda ? muda.f(d) : d, k);
      if (muda) this.ajustados.push(chave);
      if (this.ajustados.length > 4) { const x = this.ajustados.shift(), v = this.guarda[x]; delete this.guarda[x]; if (v !== this.modelo) v.partes.forEach(p => { p.geo.dispose(); p.mat.dispose(); if (p.linhas) p.linhas[0].geometry.dispose(); }); }
      return mo;
    }

    monta(d, k) {
      const g = new T.Group(), vista = VISTA[k] || VISTA[k.split('_')[0]] || {}, partes = [];
      if (vista.giro) g.rotation.set(...vista.giro.map(x => x * Math.PI / 180));
      d.partes.forEach((p, i) => {
        const v = p.w || Palco.vertices(p); for (let j = 0; j < v.length; j++) v[j] *= .01;
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(v, 3));
        geo.setIndex(new T.BufferAttribute(p.j || Palco.indices(p), 1));
        geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();
        planifica(geo);
        const tinta = TINTAS[p.t];
        const mat = new T.MeshStandardMaterial(Object.assign({ side: T.DoubleSide, envMapIntensity: .82, roughnessMap: this.chapa }, tinta || { color: ACO[i % 3], metalness: .84, roughness: .58 }));
        partes.push({ nome: p.n, d: p.d, g: p.g, k: p.k, comprada: p.p, fixa: p.f, geo, mat, pos: [], centro: geo.boundingSphere.center.clone(), raio: geo.boundingSphere.radius });
      });
      d.occ.forEach(o => {
        const m = o.slice(1), M = new T.Matrix4().set(m[0], m[1], m[2], m[3] * .01, m[4], m[5], m[6], m[7] * .01, m[8], m[9], m[10], m[11] * .01, 0, 0, 0, 1);
        partes[o[0]].pos.push(M);
      });
      const caixa = new T.Box3(), cx = new T.Box3();
      partes.forEach(p => p.pos.forEach(M => caixa.union(cx.copy(p.geo.boundingBox).applyMatrix4(M))));
      const meio = caixa.getCenter(new T.Vector3());
      partes.forEach((p, i) => {
        p.malha = new T.InstancedMesh(p.geo, p.mat, p.pos.length); p.malha.frustumCulled = false; p.malha.castShadow = p.malha.receiveShadow = true;
        p.malha.userData.i = i; g.add(p.malha);
        if (p.d) {
          const ed = new T.EdgesGeometry(p.geo, 32); p.linhas = [];
          const ml = p.matLinha = new T.LineBasicMaterial({ color: 0x14242f, transparent: true, opacity: .38 });
          p.pos.forEach(() => { const l = new T.LineSegments(ed, ml); l.matrixAutoUpdate = false; g.add(l); p.linhas.push(l); });
        }
      });
      g.updateMatrixWorld(true);
      const mundo = new T.Box3(); partes.forEach(p => p.pos.forEach(M => mundo.union(cx.copy(p.geo.boundingBox).applyMatrix4(M).applyMatrix4(g.matrixWorld))));
      return { k, g, partes, meio, mundo, vista, aneis: [] };
    }

    // posição de cada peça; k > 0 afasta as peças do centro
    separa(k) {
      const mo = this.modelo; if (!mo) return; this.k = k;
      const M = new T.Matrix4(), c = new T.Vector3(), d = new T.Vector3();
      mo.partes.forEach(p => {
        p.pos.forEach((base, i) => {
          M.copy(base); c.copy(p.centro).applyMatrix4(base); d.copy(c).sub(mo.meio).multiplyScalar(k * .9);
          M.elements[12] += d.x; M.elements[13] += d.y; M.elements[14] += d.z;
          p.malha.setMatrixAt(i, M);
          if (p.linhas) { p.linhas[i].matrix.copy(M); p.linhas[i].matrixWorldNeedsUpdate = true; }
        });
        p.malha.instanceMatrix.needsUpdate = true;
      });
      this.chao.visible = k < .04; this.poeAneis(); this.sujo = true;
    }

    async abre(k, total, muda) {
      const pedido = this.pedido = Symbol(k), mo = await this.pega(k, total, muda, pedido).catch(e => { if (pedido === this.pedido) throw e; });
      if (!mo || pedido !== this.pedido) return false;
      if (this.modelo !== mo) {
        if (this.modelo) this.cena.remove(this.modelo.g);
        this.modelo = mo; this.cena.add(mo.g); this.aceso = null; this.pinta(null);
        this.chao.position.y = mo.mundo.min.y - .002;
        const c = mo.mundo.getCenter(new T.Vector3()), R = mo.mundo.getSize(new T.Vector3()).length() / 2;
        this.sol.position.set(c.x + R * .9, c.y + R * 1.9, c.z + R * 1.25); this.sol.target.position.copy(c); this.sol.target.updateMatrixWorld();
        const s = this.sol.shadow.camera; s.left = s.bottom = -R * 1.25; s.right = s.top = R * 1.25; s.near = .01; s.far = R * 5; s.updateProjectionMatrix();
        this.parafusos(this.comParafuso !== false); this.separa(this.k); this.tudo(true);
      }
      return true;
    }

    // enquadra uma caixa pela direção de vista do modelo
    mira(caixa, folga, ja) {
      const c = caixa.getCenter(new T.Vector3()), v = this.modelo.vista.olhar || [38, 20], a = v[0] * Math.PI / 180, e = v[1] * Math.PI / 180;
      const dir = new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
      const frente = dir.clone().negate(), dirX = new T.Vector3().crossVectors(frente, new T.Vector3(0, 1, 0)).normalize(), cima = new T.Vector3().crossVectors(dirX, frente);
      const tv = Math.tan(this.cam.fov * Math.PI / 360), th = tv * this.livre, p = new T.Vector3(); let dist = 0;
      for (let i = 0; i < 8; i++) {
        p.set(i & 1 ? caixa.max.x : caixa.min.x, i & 2 ? caixa.max.y : caixa.min.y, i & 4 ? caixa.max.z : caixa.min.z).sub(c);
        dist = Math.max(dist, Math.abs(p.dot(dirX)) / th + p.dot(dir), Math.abs(p.dot(cima)) / (tv * this.alto) + p.dot(dir));
      }
      const olho = c.clone().addScaledVector(dir, dist * folga); this.cam.near = dist * .02; this.cam.far = dist * 30; this.cam.updateProjectionMatrix();
      if (ja || this.calmo) { this.anima = null; this.cam.position.copy(olho); this.ctl.target.copy(c); this.sujo = true; return; }
      const p0 = this.cam.position.clone(), a0 = this.ctl.target.clone(), t0 = performance.now();
      this.anima = () => {
        const t = Math.min(1, (performance.now() - t0) / 700), s = t * t * (3 - 2 * t);
        this.cam.position.lerpVectors(p0, olho, s); this.ctl.target.lerpVectors(a0, c, s); this.sujo = true; if (t === 1) this.anima = null;
      };
    }

    tudo(ja) { this.enquadre = () => this.tudo(true); this.mira(this.modelo.mundo, 1.12 + this.k * .75, ja); }

    perto(ja) {
      if (!this.aceso || !this.aceso.length) return this.tudo(ja);
      this.enquadre = () => this.perto(true);
      const mo = this.modelo, cx = new T.Box3(), p = mo.partes[this.aceso[0]], M = new T.Matrix4(); p.malha.getMatrixAt(0, M);
      cx.copy(p.geo.boundingBox).applyMatrix4(M).applyMatrix4(mo.g.matrixWorld);
      cx.expandByScalar(Math.max(p.raio * .55, .05));
      if (cx.getSize(new T.Vector3()).length() > mo.mundo.getSize(new T.Vector3()).length() * .85) return this.tudo(ja);   // peça do tamanho do conjunto
      this.mira(cx, 1.15, ja);
    }

    zoom(f) { const c = this.ctl.target, d = this.cam.position.clone().sub(c).multiplyScalar(f); this.anima = null; this.enquadre = null; this.cam.position.copy(c).add(d); this.sujo = true; }

    parafusos(sim) { this.comParafuso = sim; if (this.modelo) this.modelo.partes.forEach((p, i) => { if (p.fixa) p.malha.visible = sim || !!(this.aceso && this.aceso.includes(i)); }); this.sujo = true; }

    // acende a peça pelo desenho (ex.: AI-01), o opcional pelo nome (ex.: polia) ou o parafuso do kit pela medida (ex.: M12x35); o resto fica transparente
    acende(d) {
      const mo = this.modelo; if (!mo) return 0;
      const l = []; mo.partes.forEach((p, i) => { if (d && (p.d === d || p.g === d || p.k === d)) l.push(i); });
      l.sort((a, b) => mo.partes[b].raio - mo.partes[a].raio);
      this.aceso = l.length ? l : null; this.parafusos(this.comParafuso !== false); this.pinta(this.aceso); this.poeAneis(); this.sujo = true;
      return l.length ? mo.partes[l[0]].pos.length : 0;
    }

    pinta(l) {
      this.modelo.partes.forEach((p, i) => {
        const este = l && l.includes(i), m = p.mat;
        if (!p.cor) p.cor = { c: m.color.clone(), me: m.metalness, r: m.roughness };
        m.color.copy(este ? new T.Color(COBRE) : p.cor.c); m.metalness = este ? .25 : p.cor.me; m.envMapIntensity = este ? .55 : .82; m.roughness = este ? .62 : p.cor.r;
        m.emissive.setHex(este ? 0x3a1508 : 0); m.toneMapped = !este; m.transparent = !!l && !este; m.opacity = l && !este ? .2 : 1; m.depthWrite = !l || este; m.needsUpdate = true;
        p.malha.renderOrder = este ? 1 : 2; p.malha.castShadow = !l || este;
        if (p.matLinha) { p.matLinha.color.setHex(este ? 0x4a1a08 : (l ? 0xc4d3dd : 0x14242f)); p.matLinha.opacity = este ? .8 : (l ? .2 : .38); }
      });
    }

    // argola de tamanho fixo na tela: acha peça pequena no meio da montagem
    poeAneis() {
      const mo = this.modelo; if (!mo) return; mo.aneis.forEach(a => mo.g.remove(a)); mo.aneis = [];
      if (!this.aceso) return; const M = new T.Matrix4(), p = mo.partes[this.aceso[0]], R = mo.mundo.getSize(new T.Vector3()).length() / 2;
      if (p.raio > R * .16 || p.pos.length > 12) return;
      p.pos.forEach((x, i) => {
        p.malha.getMatrixAt(i, M); const s = new T.Sprite(new T.SpriteMaterial({ map: this.anel, sizeAttenuation: false, depthTest: false, transparent: true }));
        s.position.copy(p.centro).applyMatrix4(M); s.scale.setScalar(.052); s.renderOrder = 9; mo.g.add(s); mo.aneis.push(s);
      });
    }

    // gira o modelo com o dedo; no mouse quem gira é o OrbitControls
    gira(dx, dy) {
      const a = this.ctl.target, d = this.cam.position.clone().sub(a), e = new T.Spherical().setFromVector3(d), k = 2 * Math.PI / Math.max(this.el.clientWidth, this.el.clientHeight);
      e.theta -= dx * k; e.phi -= dy * k; e.makeSafe(); this.cam.position.copy(a).add(d.setFromSpherical(e)); this.anima = null; this.enquadre = null; this.sujo = true;
    }

    // no celular: arrastar para cima ou para baixo rola a página, para os lados gira o modelo, dois dedos aproximam
    dedos(el) {
      let d = null; const para = { capture: true, passive: true };
      el.addEventListener('touchstart', e => { d = e.touches.length > 1 ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }; if (d) e.stopImmediatePropagation(); }, para);
      el.addEventListener('touchmove', e => {
        if (!d) return; e.stopImmediatePropagation(); const t = e.touches[0], dx = t.clientX - d.x, dy = t.clientY - d.y;
        if (!d.gira) { if (d.rola || Math.hypot(dx, dy) < 6) return; if (Math.abs(dy) > Math.abs(dx)) { d.rola = true; return; } d.gira = true; }
        this.gira(dx, dy); d.x = t.clientX; d.y = t.clientY;
      }, para);
      for (const n of ['touchend', 'touchcancel']) el.addEventListener(n, () => { d = null; }, para);
    }

    toque() {
      const el = this.r.domElement; let x = 0, y = 0; this.dedos(el);
      el.addEventListener('wheel', e => { if (!this.preso && !e.ctrlKey) e.stopImmediatePropagation(); }, true);
      el.addEventListener('pointerleave', () => { this.preso = false; });
      el.addEventListener('pointerdown', e => { this.preso = true; x = e.clientX; y = e.clientY; this.anima = null; this.enquadre = null; });
      el.addEventListener('pointerup', e => {
        if (Math.hypot(e.clientX - x, e.clientY - y) > 6 || !this.modelo || !this.aviso.tocou) return;
        const b = el.getBoundingClientRect(), raio = new T.Raycaster();
        raio.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.cam);
        const h = raio.intersectObjects(this.modelo.partes.filter(p => p.malha.visible).map(p => p.malha));
        this.aviso.tocou(h.length ? this.modelo.partes[h[0].object.userData.i] : null);
      });
    }
  }
  window.Palco = Palco;
})();
