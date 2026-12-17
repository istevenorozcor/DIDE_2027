const DIM = {
  fuente: 'Fuente', entidad: 'Entidad', eje: 'Eje PND', tema: 'Tema', pagina: 'Página',
  responsable: 'Responsable', prioridad: 'Prioridad', trimestre: 'Trimestre'
};
const CAPAS = [
  ['eje', 'Eje PND'], ['tema', 'Tema'], ['pagina', 'Página'], ['iniciativa', 'Iniciativa'], ['entidad', 'Entidad'],
  ['responsable', 'Responsable'], ['prioridad', 'Prioridad'], ['producto', 'Producto 2027'], ['trimestre', 'Carga T1–T4']
];
const ASPECTO = {
  eje: { r: 13, f: '#2D2E5A', forma: 'circulo' }, tema: { r: 7.5, f: '#fff', s: '#2D2E5A', forma: 'circulo' },
  pagina: { r: 3.5, f: '#A9AEB8', forma: 'circulo' }, iniciativa: { r: 6.5, forma: 'circulo' },
  entidad: { r: 10, f: '#69717E', forma: 'cuadro' }, responsable: { r: 17, f: '#1E347D', forma: 'circulo' },
  prioridad: { r: 12, forma: 'rombo' }, producto: { r: 9, forma: 'cuadro' }, trimestre: { r: 10, f: '#FFCA00', s: '#2D2E5A', forma: 'circulo' }
};
const TABLA = ['EJE PND', 'TEMA', 'PÁGINA', 'TEXTO', 'Iniciativa', 'Responsable', 'Prioridad'];

leerPlanes().then(iniciar).catch(fallo);

function iniciar(regs) {
  const sel = {};
  Object.keys(DIM).concat('registro').forEach(d => { sel[d] = new Set(); });
  const est = { texto: '', modo: 'radial', aislar: false, ocultas: new Set(), completa: false, foco: null, fila: 'responsable', col: 'prioridad', medida: 'n' };
  const porId = new Map(regs.map(r => [r.id, r]));
  const mundo = Object.fromEntries(Object.keys(DIM).map(d => [d, ordenar(d, [...new Set(regs.flatMap(r => valores(r, d)))])]));

  const cumple = (r, salvo) => {
    for (const d in DIM) if (d !== salvo && sel[d].size && !valores(r, d).some(v => sel[d].has(v))) return false;
    if (salvo !== 'registro' && sel.registro.size && !sel.registro.has(r.id)) return false;
    if (est.texto) {
      const t = sinTilde([r.nombre, r.eje, r.tema, r.texto, r.entidad, r.responsable.join(' ')].join(' '));
      if (!est.texto.split(' ').every(p => t.includes(p))) return false;
    }
    return true;
  };
  const hayFiltro = () => est.texto || Object.values(sel).some(s => s.size);
  const alternar = (d, v) => { sel[d].has(v) ? sel[d].delete(v) : sel[d].add(v); };

  const filtros = Object.keys(DIM).map(d => filtro(DIM[d], () => mundo[d].map(v => [v, regs.filter(r => cumple(r, d) && valores(r, d).includes(v)).length]), () => sel[d], v => { alternar(d, v); pintar(); }));
  const busca = h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar', oninput: e => { est.texto = sinTilde(e.target.value); pintar(); } });
  const limpiar = h('button.boton.fino', { type: 'button', onclick: () => { Object.values(sel).forEach(s => s.clear()); est.texto = busca.value = ''; est.foco = null; pintar(); } }, 'Limpiar');
  const fichas = h('div.fichas');

  const lienzo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const modos = { radial: 'Radial', columnas: 'Columnas', libre: 'Libre' };
  const segModos = h('div.seg', {}, Object.entries(modos).map(([k, t]) => h('button', { type: 'button', 'data-k': k, onclick: () => { est.modo = k; dibujar(true); } }, t)));
  const bAislar = h('button.boton.fino', { type: 'button', onclick: () => { est.aislar = !est.aislar; dibujar(true); } }, 'Aislar selección');
  const calor = h('div.calor', {}, PRIORIDADES.map(p => h('button', { type: 'button', 'data-k': p, style: `background:${CALOR[p]};color:${p === 'Alta' ? '#fff' : '#2D2E5A'}`, onclick: () => { alternar('prioridad', p); pintar(); } }, p)));
  const icono = t => {
    const s = d3.create('svg').attr('viewBox', '-8 -8 16 16');
    const a = ASPECTO[t];
    s.append('path').attr('d', trazo(a.forma, t === 'pagina' ? 3 : 5.5)).attr('fill', a.f || CALOR.Media).attr('stroke', a.s || 'none').attr('stroke-width', 1.5);
    return s.node();
  };
  const capas = h('div.capas', {}, CAPAS.map(([k, t]) => h('button', { type: 'button', 'data-k': k, onclick: () => { est.ocultas.has(k) ? est.ocultas.delete(k) : est.ocultas.add(k); dibujar(true); } }, icono(k), t)));
  const cifras = h('div.cifras');
  const detalle = h('div.panel.detalle', { hidden: true });
  const agrega = h('div.panel.agrega', { hidden: true });
  const bAgrega = h('button.boton.fino', { type: 'button', onclick: () => { agrega.hidden = !agrega.hidden; pintarAgrega(); encuadrar(500); } }, 'Agregación');
  const cajon = h('div.cajon', {}, detalle, agrega);
  const red = h('div.red', {}, lienzo, h('div.modos', {}, segModos, bAislar, bAgrega), h('div.arriba', {}, cifras, calor), capas,
    cajon,
    h('div.zoom', {}, h('button', { type: 'button', 'aria-label': 'Acercar', onclick: () => svg.transition().duration(250).call(zoom.scaleBy, 1.4) }, '+'),
      h('button', { type: 'button', 'aria-label': 'Alejar', onclick: () => svg.transition().duration(250).call(zoom.scaleBy, 1 / 1.4) }, '–'),
      h('button', { type: 'button', 'aria-label': 'Ajustar', onclick: () => encuadrar(500) }, '⤢')));

  const tituloTabla = h('div.titulo');
  const marco = h('div.marco');

  $('#app').append(h('div.barra', {}, busca, ...filtros, limpiar), fichas, red, tituloTabla, marco);

  const svg = d3.select(lienzo);
  const plano = svg.append('g');
  const gE = plano.append('g'), gN = plano.append('g');
  const zoom = d3.zoom().scaleExtent([0.2, 6]).on('zoom', e => { plano.attr('transform', e.transform); quitarGlobo(); });
  svg.call(zoom).on('dblclick.zoom', null);
  let nodos = new Map(), enlaces = [], vecinos = new Map(), limites = [0, 0, 100, 100];

  function trazo(f, r) {
    if (f === 'cuadro') return `M${-r} ${-r}H${r}V${r}H${-r}Z`;
    if (f === 'rombo') return `M0 ${-r}L${r} 0L0 ${r}L${-r} 0Z`;
    return `M${-r} 0A${r} ${r} 0 1 0 ${r} 0A${r} ${r} 0 1 0 ${-r} 0Z`;
  }

  function grafo(lista) {
    const N = new Map(), E = [];
    const nodo = (t, v, txt) => { const id = t + '¦' + v; if (!N.has(id)) N.set(id, { id, tipo: t, valor: v, texto: txt ?? v, ids: new Set() }); return N.get(id); };
    for (const r of lista) {
      const n = nodo(r.tipo, r.id, r.nombre);
      n.reg = r; n.prioridad = r.prioridad; n.ids.add(r.id);
      const une = (d, peso) => valores(r, d).forEach(v => { const m = nodo(d, v); m.ids.add(r.id); E.push({ a: n.id, b: m.id, d, peso: peso?.(v), p: r.prioridad }); });
      ['eje', 'tema', 'pagina', 'entidad', 'responsable', 'prioridad'].forEach(d => une(d));
      une('trimestre', v => r.carga?.[v]);
    }
    const tt = new Set();
    for (const r of lista) if (r.eje && r.tema) { const k = r.tema + '¦' + r.eje; if (!tt.has(k)) { tt.add(k); E.push({ a: 'tema¦' + r.tema, b: 'eje¦' + r.eje, d: 'tema-eje' }); } }
    const ok = id => !est.ocultas.has(id.split('¦')[0]);
    const temaVisible = !est.ocultas.has('tema');
    for (const k of [...N.keys()]) if (!ok(k)) N.delete(k);
    return [N, E.filter(e => ok(e.a) && ok(e.b) && !(e.d === 'eje' && temaVisible)).map(e => ({ ...e, id: e.a + '>' + e.b }))];
  }

  const ordenRegs = l => [...l].sort((a, b) => (a.tipo < b.tipo ? -1 : a.tipo > b.tipo ? 1 : 0) || (a.eje || '').localeCompare(b.eje || '', 'es', { numeric: true }) || (a.tema || '').localeCompare(b.tema || '', 'es') || (+a.pagina || 0) - (+b.pagina || 0) || a.nombre.localeCompare(b.nombre, 'es'));
  const pol = (ang, r) => [r * Math.sin(ang), -r * Math.cos(ang)];

  function radial(lista) {
    const l = ordenRegs(lista), n = l.length || 1;
    const R = Math.max(250, Math.min(392, (n + 12) * 4.7)), prods = l.filter(r => r.tipo === 'producto');
    let pos = 0, previo = null;
    const ang = new Map();
    for (const r of [...l.filter(r => r.tipo === 'iniciativa'), ...prods]) {
      if (previo && previo.tipo !== r.tipo) pos += 1.6;
      else if (previo && previo.eje !== r.eje) pos += 0.7;
      ang.set(r.id, pos); pos += 1; previo = r;
    }
    const total = Math.max(pos + 0.6, 16);
    const giro = 0.25 + (prods.length ? prods.length / 2 / total : 0.5 - (pos - 1) / 2 / total);
    const aAng = p => { const v = Math.floor(p), f = p - v, y = f < 0.5 ? -1 + 4 * f : 3 - 4 * f; const t = Math.acos(-Math.max(-0.985, Math.min(0.985, y))); return v * 2 * Math.PI + (f < 0.5 ? t : 2 * Math.PI - t); };
    const base = prods.length ? (pos - prods.length) / total : 0;
    for (const [k, v] of ang) ang.set(k, aAng(giro + (v + 0.5) / total + (prods.length ? 1 - (base + prods.length / total) : 0)));
    const media = ids => { const xs = [...ids].filter(i => porId.get(i)).map(i => ang.get(i)).filter(x => x != null); return d3.mean(xs); };
    for (const d of nodos.values()) {
      if (d.reg) { d.ang = ang.get(d.valor); [d.x, d.y] = pol(d.ang, R); d.R = R; }
      else if (d.tipo === 'pagina') { d.ang = media(d.ids); [d.x, d.y] = pol(d.ang, R - 30); }
    }
    const cen = prods.length ? d3.mean(prods, r => ang.get(r.id)) : Math.PI / 2;
    const reparte = (tipo, r, minimo) => {
      const xs = [...nodos.values()].filter(d => d.tipo === tipo).map(d => { d.ang = media(d.ids); return d; }).sort((a, b) => a.ang - b.ang);
      for (let k = 0; k < 60; k++) for (let i = 1; i < xs.length; i++) { const f = minimo - (xs[i].ang - xs[i - 1].ang); if (f > 0) { xs[i].ang += f / 2; xs[i - 1].ang -= f / 2; } }
      if (prods.length && xs.length) {
        const lo = cen - 2 * Math.PI + 0.5, hi = cen - 0.5;
        xs.forEach((d, i) => { d.ang = Math.max(d.ang, i ? xs[i - 1].ang + minimo : lo); });
        for (let i = xs.length - 1; i >= 0; i--) xs[i].ang = Math.min(xs[i].ang, i < xs.length - 1 ? xs[i + 1].ang - minimo : hi);
      }
      xs.forEach(d => { [d.x, d.y] = pol(d.ang, r); });
    };
    reparte('tema', R * 0.74, 0.28);
    reparte('eje', R * 0.53, 0.3);
    [...nodos.values()].filter(d => d.tipo === 'trimestre').sort((a, b) => a.valor < b.valor ? -1 : 1).forEach((d, i, q) => { d.ang = cen + (i - (q.length - 1) / 2) * 0.24; [d.x, d.y] = pol(d.ang, R * 0.72); });
    const nucleo = ['responsable', 'entidad', 'prioridad'].flatMap(t => mundo[t].map(v => nodos.get(t + '¦' + v)).filter(Boolean));
    nucleo.forEach((d, i) => { d.ang = cen - 0.7 + (i / nucleo.length) * 2 * Math.PI; [d.x, d.y] = pol(d.ang, R * 0.27); });
    limites = [-R - 262, -R - 12, R + 262, R + 12];
  }

  function columnas(lista) {
    const X = { eje: 0, tema: 130, pagina: 345, iniciativa: 420, entidad: 770, responsable: 900, prioridad: 900, producto: 1060, trimestre: 1400 };
    const l = ordenRegs(lista);
    const ini = l.filter(r => r.tipo === 'iniciativa');
    const alto = Math.max(ini.length * 14, 420);
    for (const d of nodos.values()) d.x = X[d.tipo];
    ini.forEach((r, i) => { const d = nodos.get('iniciativa¦' + r.id); if (d) d.y = (i + 0.5) * alto / ini.length; });
    const yDe = new Map(ini.map((r, i) => [r.id, (i + 0.5) * alto / ini.length]));
    const reparte = (tipo, sep) => {
      const xs = [...nodos.values()].filter(d => d.tipo === tipo).map(d => { d.y = d3.mean([...d.ids].map(i => yDe.get(i)).filter(v => v != null)) ?? 0; return d; }).sort((a, b) => a.y - b.y);
      for (let k = 0; k < 80; k++) for (let i = 1; i < xs.length; i++) { const f = sep - (xs[i].y - xs[i - 1].y); if (f > 0) { xs[i].y += f / 2; xs[i - 1].y -= f / 2; } }
      xs.forEach((d, i) => { d.y = Math.max(d.y, i ? xs[i - 1].y + sep : 12); });
      for (let i = xs.length - 1; i >= 0; i--) xs[i].y = Math.min(xs[i].y, i < xs.length - 1 ? xs[i + 1].y - sep : alto - 8);
    };
    reparte('pagina', 13); reparte('tema', 30); reparte('eje', 46);
    const pila = (xs, a, b) => xs.filter(Boolean).forEach((d, i, q) => { d.y = a + (b - a) * (i + 0.5) / q.length; });
    const de = t => mundo[t].map(v => nodos.get(t + '¦' + v));
    pila(de('entidad'), alto * 0.2, alto * 0.8);
    pila(de('responsable'), alto * 0.05, alto * 0.5);
    pila(de('prioridad'), alto * 0.55, alto * 0.95);
    pila(l.filter(r => r.tipo === 'producto').map(r => nodos.get('producto¦' + r.id)), alto * 0.12, alto * 0.88);
    pila(de('trimestre'), alto * 0.25, alto * 0.75);
    limites = [-180, -14, 1420, alto + 10];
  }

  function libre(lista) {
    radial(lista);
    const ns = [...nodos.values()];
    const ls = enlaces.map(e => ({ source: e.a, target: e.b, d: e.d }));
    const s = d3.forceSimulation(ns).randomSource(d3.randomLcg(7))
      .force('l', d3.forceLink(ls).id(d => d.id).distance(e => e.d === 'pagina' ? 34 : e.d === 'tema' ? 70 : 130).strength(e => e.d === 'tema' || e.d === 'pagina' || e.d === 'tema-eje' ? 0.35 : 0.04))
      .force('q', d3.forceManyBody().strength(d => d.tipo === 'pagina' ? -60 : d.reg ? -260 : -380)).force('c', d3.forceCollide(d => d.reg ? 31 : ASPECTO[d.tipo].r + 12))
      .force('x', d3.forceX().strength(0.035)).force('y', d3.forceY().strength(0.11)).stop();
    for (let i = 0; i < 260; i++) s.tick();
    ns.forEach(d => { delete d.vx; delete d.vy; delete d.index; });
    limites = [d3.min(ns, d => d.x) - 90, d3.min(ns, d => d.y) - 40, d3.max(ns, d => d.x) + 90, d3.max(ns, d => d.y) + 40];
  }

  function curva(e) {
    const a = nodos.get(e.a), b = nodos.get(e.b);
    let c, d;
    if (est.modo === 'radial') {
      const f = e.d === 'pagina' || e.d === 'trimestre' ? 0.92 : e.d === 'tema' || e.d === 'tema-eje' ? 0.84 : 0.5;
      c = [a.x * f, a.y * f]; d = e.d === 'trimestre' ? [b.x * 1.12, b.y * 1.06] : [b.x * 1.25, b.y * 1.25];
    } else if (est.modo === 'columnas') {
      const m = (b.x - a.x) * 0.5;
      c = [a.x + m, a.y]; d = [b.x - m, b.y];
    } else { c = [a.x + (b.x - a.x) / 3, a.y + (b.y - a.y) / 3]; d = [a.x + (b.x - a.x) * 2 / 3, a.y + (b.y - a.y) * 2 / 3]; }
    return `M${a.x.toFixed(1)},${a.y.toFixed(1)}C${c.map(v => v.toFixed(1))} ${d.map(v => v.toFixed(1))} ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
  }

  const rotulo = d => {
    if (d.reg) return renglones(d.texto, est.modo === 'libre' ? 20 : est.modo === 'radial' ? 44 : 54, est.modo === 'libre' ? 2 : 1);
    if (d.tipo === 'eje') return est.modo === 'columnas' ? renglones(d.texto, 27, 2) : [/^EJE \d+/i.exec(d.texto)?.[0] || corta(d.texto, 14)];
    if (d.tipo === 'tema') return renglones(d.texto, est.modo === 'columnas' ? 36 : 17, 2);
    return [d.texto];
  };
  function renglones(t, ancho, max) {
    const s = []; let l = '';
    for (const p of t.split(' ')) { if ((l + ' ' + p).trim().length > ancho && l) { s.push(l); l = p; } else l = (l + ' ' + p).trim(); }
    s.push(l);
    if (s.length > max) { s.length = max; s[max - 1] = corta(s[max - 1], ancho - 1).replace(/…$/, '') + '…'; }
    return s;
  }
  const lado = d => {
    const r = ASPECTO[d.tipo].r;
    if (d.tipo === 'responsable' || d.tipo === 'trimestre') return [0, 0, 'middle'];
    if (est.modo === 'radial' && (d.reg)) return [Math.sign(Math.sin(d.ang)) * (r + 7), 0, Math.sin(d.ang) > 0 ? 'start' : 'end'];
    if (est.modo === 'columnas') return d.tipo === 'pagina' ? [0, -6, 'middle'] : d.tipo === 'eje' ? [-r - 6, 0, 'end'] : [r + 6, 0, 'start'];
    return d.tipo === 'pagina' ? [0, -7, 'middle'] : [0, r + 9, 'middle'];
  };

  function dibujar(mover) {
    const lista = est.aislar && hayFiltro() ? regs.filter(r => cumple(r)) : regs;
    const antes = nodos;
    [nodos, enlaces] = grafo(lista);
    for (const d of nodos.values()) { const p = antes.get(d.id); if (p) { d.x0 = p.x; d.y0 = p.y; } }
    ({ radial, columnas, libre })[est.modo](lista);
    vecinos = new Map([...nodos.keys()].map(k => [k, new Set([k])]));
    enlaces.forEach(e => { vecinos.get(e.a).add(e.b); vecinos.get(e.b).add(e.a); });
    const dur = mover ? 750 : 0;
    gE.selectAll('path').data(enlaces, e => e.id).join(
      en => en.append('path').attr('class', 'enlace').attr('d', curva).attr('opacity', 0),
      up => up, ex => ex.remove())
      .attr('stroke', e => e.d === 'prioridad' ? (e.p === 'Baja' ? '#D9BE62' : CALOR[e.p] || '#69717E') : e.d === 'trimestre' ? '#E0A800' : '#2D2E5A')
      .attr('stroke-width', e => e.d === 'trimestre' ? 0.8 + e.peso * 7 : e.d === 'tema-eje' ? 2 : 1)
      .transition().duration(dur).attr('d', curva).attr('opacity', e => e.d === 'trimestre' ? 0.32 : e.d === 'tema-eje' ? 0.4 : e.d === 'prioridad' ? 0.2 : 0.14);
    const g = gN.selectAll('g.nodo').data([...nodos.values()], d => d.id).join(en => {
      const q = en.append('g').attr('tabindex', 0).attr('role', 'button').attr('transform', d => `translate(${d.x},${d.y})`);
      q.append('path').attr('class', 'halo'); q.append('path').attr('class', 'forma'); q.append('text');
      return q;
    });
    g.attr('class', d => 'nodo ' + (['eje', 'responsable', 'entidad', 'prioridad', 'trimestre'].includes(d.tipo) ? 'grande' : ''))
      .attr('aria-label', d => d.texto)
      .on('pointerenter', (ev, d) => { resaltar(d); info(ev, d); }).on('pointermove', (ev, d) => info(ev, d)).on('pointerleave', () => { resaltar(null); quitarGlobo(); })
      .on('click', (ev, d) => { ev.stopPropagation(); elegir(d); }).on('keydown', (ev, d) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(d); } })
      .call(d3.drag().clickDistance(4).on('start', () => quitarGlobo()).on('drag', function (ev, d) {
        d.x = ev.x; d.y = ev.y; d3.select(this).attr('transform', `translate(${d.x},${d.y})`);
        gE.selectAll('path').filter(e => e.a === d.id || e.b === d.id).attr('d', curva);
      }));
    const tono = d => d.reg ? CALOR[d.prioridad] || '#69717E' : d.tipo === 'prioridad' ? CALOR[d.valor] || '#69717E' : ASPECTO[d.tipo].f;
    g.select('.halo').attr('d', d => trazo(ASPECTO[d.tipo].forma, ASPECTO[d.tipo].r + (d.prioridad === 'Alta' ? 6 : d.prioridad === 'Media' ? 4 : 2))).attr('fill', tono).attr('opacity', d => d.reg ? { Alta: 0.22, Media: 0.26, Baja: 0.4 }[d.prioridad] || 0.2 : 0);
    g.select('.forma').attr('d', d => trazo(ASPECTO[d.tipo].forma, ASPECTO[d.tipo].r)).attr('fill', tono)
      .attr('stroke', d => ASPECTO[d.tipo].s || (d.prioridad === 'Baja' || d.valor === 'Baja' ? '#C9AE5B' : d.tipo === 'producto' ? '#2D2E5A' : '#fff')).attr('stroke-width', d => d.tipo === 'tema' ? 2 : 1.4);
    g.select('text').each(function (d) {
      const [x, y, an] = lado(d), ls = rotulo(d), dentro = d.tipo === 'responsable' || d.tipo === 'trimestre';
      const t = d3.select(this).attr('text-anchor', an).attr('x', x).attr('y', y).style('fill', d.tipo === 'responsable' ? '#fff' : d.tipo === 'pagina' ? '#5C6373' : null).style('stroke-width', dentro ? 0 : null).style('font-size', d.tipo === 'responsable' ? '11.5px' : d.tipo === 'trimestre' ? '9.5px' : d.tipo === 'pagina' ? '8.5px' : null);
      const centro = est.modo === 'columnas' ? -(ls.length - 1) / 2 : 0;
      t.selectAll('tspan').data(ls).join('tspan').attr('x', x).attr('dy', (l, i) => i ? '1.08em' : (0.35 + centro * 1.08) + 'em').text(l => l);
    });
    g.filter(d => d.x0 != null && dur).attr('transform', d => `translate(${d.x0},${d.y0})`);
    g.transition().duration(dur).attr('transform', d => `translate(${d.x},${d.y})`);
    segModos.childNodes.forEach(b => b.setAttribute('aria-pressed', b.dataset.k === est.modo));
    capas.childNodes.forEach(b => b.setAttribute('aria-pressed', !est.ocultas.has(b.dataset.k)));
    bAislar.classList.toggle('lleno', est.aislar);
    resaltar(null);
    if (mover) encuadrar(dur);
  }

  function encuadrar(dur) {
    const { width: wt, height: at } = lienzo.getBoundingClientRect();
    if (!wt) return;
    const w = wt - (wt > 1000 && (!detalle.hidden || !agrega.hidden) ? 384 : 0), a = at - 112;
    const [x0, y0, x1, y1] = limites;
    const k = Math.min(w / (x1 - x0), a / (y1 - y0), 1.8);
    const t = d3.zoomIdentity.translate(w / 2 - k * (x0 + x1) / 2, 58 + a / 2 - k * (y0 + y1) / 2).scale(k);
    (dur ? svg.transition().duration(dur) : svg).call(zoom.transform, t);
  }

  function elegidos() {
    const s = new Set();
    for (const d in DIM) sel[d].forEach(v => s.add(d + '¦' + v));
    sel.registro.forEach(i => s.add(porId.get(i).tipo + '¦' + i));
    return s;
  }

  function resaltar(d) {
    let vivos = null;
    const marcados = elegidos();
    if (d) vivos = vecinos.get(d.id);
    else if (hayFiltro()) {
      vivos = new Set();
      regs.filter(r => cumple(r)).forEach(r => (vecinos.get(r.tipo + '¦' + r.id) || []).forEach(v => vivos.add(v)));
      marcados.forEach(m => vivos.add(m));
    }
    const centro = d ? d.id : null;
    gN.selectAll('g.nodo').classed('fuera', n => vivos && !vivos.has(n.id)).classed('sel', n => marcados.has(n.id));
    const pocos = vivos && vivos.size < 60;
    gE.selectAll('path').classed('fuera', e => vivos && (centro ? e.a !== centro && e.b !== centro : !(vivos.has(e.a) && vivos.has(e.b))))
      .classed('viva', e => centro ? e.a === centro || e.b === centro : pocos && vivos.has(e.a) && vivos.has(e.b));
  }

  function info(ev, d) {
    const rs = [...d.ids].map(i => porId.get(i));
    const cap = CAPAS.find(c => c[0] === d.tipo)[1];
    const pi = rs.filter(r => r.tipo === 'iniciativa').length, pp = rs.length - pi;
    verGlobo(ev, h('small', {}, cap), h('b', {}, d.texto), d.reg
      ? h('div', {}, prioridad(d.prioridad), ' · ', d.reg.responsable.join(', '))
      : h('div', {}, [pi ? `${pi} iniciativa${pi > 1 ? 's' : ''}` : '', pp ? `${pp} producto${pp > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')));
  }

  function elegir(d) {
    if (d.reg) { const ya = sel.registro.has(d.valor); sel.registro.clear(); if (!ya) sel.registro.add(d.valor); est.foco = ya ? null : d.valor; }
    else alternar(d.tipo, d.valor);
    pintar();
  }

  function pintarDetalle() {
    const r = sel.registro.size === 1 ? porId.get([...sel.registro][0]) : null, habia = !detalle.hidden;
    detalle.hidden = !r;
    if (habia !== !!r && agrega.hidden) encuadrar(500);
    if (!r) return;
    const par = (k, v) => v && v.length !== 0 ? [h('dt', {}, k), h('dd', {}, v)] : [];
    detalle.replaceChildren(h('h3', {}, r.nombre), h('dl', {}, par('Fuente', r.fuente), par('Entidad', r.entidad), par('Eje PND', r.eje), par('Tema', r.tema), par('Página', r.pagina), par('Responsable', r.responsable.join(' · ')), par('Prioridad', prioridad(r.prioridad))),
      r.carga ? h('div.cargas', {}, Object.entries(r.carga).map(([t, v]) => h('div', { style: `background:${v ? `rgba(255,202,0,${0.2 + v * 0.8})` : '#F2EFEC'}` }, 'Carga ' + t, h('b', {}, num(v * 100) + '%')))) : h('div.texto', {}, r.texto));
  }

  function pintarAgrega() {
    bAgrega.classList.toggle('lleno', !agrega.hidden);
    if (agrega.hidden) return;
    const opc = (d, act, f) => h('select', { onchange: e => { f(e.target.value); pintarAgrega(); } }, Object.entries(d).map(([k, t]) => h('option', { value: k, selected: k === act }, t)));
    const base = regs.filter(r => cumple(r));
    const F = ordenar(est.fila, [...new Set(base.flatMap(r => valores(r, est.fila)))]);
    const C = ordenar(est.col, [...new Set(base.flatMap(r => valores(r, est.col)))]);
    const med = (rs, t) => est.medida === 'n' ? rs.length : d3.sum(rs, r => r.carga ? (t ? r.carga[t] : d3.sum(Object.values(r.carga))) : 0);
    const celda = (f, c) => {
      const rs = base.filter(r => (f == null || valores(r, est.fila).includes(f)) && (c == null || valores(r, est.col).includes(c)));
      return [rs, med(rs, est.col === 'trimestre' && c ? c : est.fila === 'trimestre' && f ? f : null)];
    };
    const max = d3.max(F.flatMap(f => C.map(c => celda(f, c)[1]))) || 1;
    const fmt = v => est.medida === 'n' ? num(v) : num(v, v % 1 ? 2 : 0);
    const tono = (v, c, f) => {
      const p = est.col === 'prioridad' ? c : est.fila === 'prioridad' ? f : null;
      const k = 0.14 + 0.86 * v / max;
      return p && p !== 'Baja' ? d3.interpolateRgb('#fff', CALOR[p] || '#69717E')(k) : p ? CALOR.Baja : d3.interpolateRgb('#fff', '#2D2E5A')(k);
    };
    const claro = c => { const x = d3.rgb(c); return x.r * 0.3 + x.g * 0.59 + x.b * 0.11 < 140; };
    const ejes = Object.fromEntries(Object.entries(DIM).map(([k, t]) => [k, k === 'trimestre' ? 'Trimestre' : t]));
    const anchos = Object.fromEntries(Object.entries(ejes).filter(([k]) => !['tema', 'pagina', 'eje'].includes(k)));
    agrega.replaceChildren(h('h2', {}, 'Agregación'), h('div.ejes', {}, h('label', {}, 'Filas', opc(ejes, est.fila, v => { est.fila = v; })), h('label', {}, 'Columnas', opc(anchos, est.col, v => { est.col = v; })), h('label', {}, 'Medida', opc({ n: 'Registros', c: 'Carga PAA' }, est.medida, v => { est.medida = v; }))),
      base.length ? h('table.matriz', {}, h('thead', {}, h('tr', {}, h('th', {}), C.map(c => h('th', {}, c)), h('th', {}, 'Total'))),
        h('tbody', {}, F.map(f => h('tr', {}, h('th', {}, f), C.map(c => {
          const [rs, v] = celda(f, c), t = tono(v, c, f);
          return v ? h('td', { tabIndex: 0, style: `background:${t};color:${claro(t) ? '#fff' : '#2D2E5A'}`, onpointermove: e => verGlobo(e, h('b', {}, `${f} · ${c}`), h('small', {}, `${rs.filter(r => r.tipo === 'iniciativa').length} iniciativas · ${rs.filter(r => r.tipo === 'producto').length} productos`)), onpointerleave: quitarGlobo, onclick: () => { sel[est.fila].clear(); sel[est.fila].add(f); sel[est.col].clear(); sel[est.col].add(c); quitarGlobo(); pintar(); } }, fmt(v)) : h('td.vacia', {}, '');
        }), h('td.total', {}, fmt(celda(f)[1])))))) : h('div.vacio', {}, '0'));
  }

  function filasTabla() {
    const v = regs.filter(r => cumple(r));
    const ini = v.filter(r => r.tipo === 'iniciativa');
    if (ini.length || !v.length) return [ini, null];
    const eq = new Set(v.flatMap(r => r.responsable));
    return [regs.filter(r => r.tipo === 'iniciativa' && r.responsable.some(x => eq.has(x))), [...eq]];
  }

  function pintarTabla() {
    const [fs, via] = filasTabla();
    const lista = ordenRegs(fs);
    tituloTabla.replaceChildren(h('h2', {}, 'Bases PND 2026-2030'), h('span.cuenta', {}, `${lista.length} de ${regs.filter(r => r.tipo === 'iniciativa').length}` + (via ? ` · Responsable: ${via.join(', ')}` : '')),
      h('div.der', {}, h('button.boton.fino', { type: 'button', 'aria-pressed': est.completa, onclick: () => { est.completa = !est.completa; pintarTabla(); } }, est.completa ? 'Contraer texto' : 'Texto completo')));
    const lleno = i => lista.filter(r => r.crudo[i] != null && String(r.crudo[i]).trim()).length;
    const solo = lista.length === 1;
    const top = marco.scrollTop;
    marco.replaceChildren(h('table.tabla' + (est.completa || solo ? '.completa' : ''), {}, h('thead', {}, h('tr', {}, TABLA.map((t, i) => h('th', {}, t, h('small', {}, `${lleno(i)}/${lista.length}`))))),
      h('tbody', {}, lista.map(r => {
        const fila = h('tr' + (sel.registro.has(r.id) ? '.sel' : ''), { onclick: () => elegir({ reg: r, valor: r.id }) }, h('td', {}, r.eje), h('td', {}, r.tema), h('td', {}, r.pagina),
          h('td.largo', {}, h('div', {}, r.texto), r.texto.length > 260 ? h('button.mas', { type: 'button', onclick: e => { e.stopPropagation(); const a = fila.classList.toggle('abierta'); e.target.textContent = a ? 'Contraer' : 'Ver completo'; } }, 'Ver completo') : null),
          h('td', {}, h('b', { style: 'font-weight:500' }, r.nombre), h('div', { style: 'color:#5C6373;font-size:12.5px' }, r.entidad)), h('td', {}, r.responsable.join(', ')), h('td', {}, prioridad(r.prioridad)));
        return fila;
      }))));
    marco.scrollTop = top;
  }

  function pintar() {
    filtros.forEach(f => f.pintar());
    fichas.replaceChildren(...Object.entries(sel).flatMap(([d, s]) => [...s].map(v => h('button.ficha', { type: 'button', onclick: () => { s.delete(v); pintar(); } }, h('span', {}, d === 'registro' ? porId.get(v).nombre : `${DIM[d]}: ${v}`)))));
    const v = regs.filter(r => cumple(r));
    const c = t => [v.filter(r => r.tipo === t).length, regs.filter(r => r.tipo === t).length];
    cifras.replaceChildren(...[['producto', 'Productos 2027'], ['iniciativa', 'Iniciativas PND']].map(([t, n]) => { const [a, b] = c(t); return h('div', {}, h('b', {}, a, h('small', {}, ' / ' + b)), h('span', {}, n)); }));
    calor.childNodes.forEach(b => b.setAttribute('aria-pressed', sel.prioridad.has(b.dataset.k)));
    bAislar.disabled = !hayFiltro();
    if (!hayFiltro() && est.aislar) { est.aislar = false; dibujar(true); } else if (est.aislar) dibujar(true); else resaltar(null);
    pintarDetalle(); pintarAgrega(); pintarTabla();
  }

  dibujar(false); pintar(); encuadrar(0);
  let ancho = innerWidth;
  addEventListener('resize', () => { if (Math.abs(innerWidth - ancho) > 20) { ancho = innerWidth; encuadrar(0); } });
}
