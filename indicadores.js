const SERIES = ['pib', 'servicios', 'no_tradicionales', 'ied', 'visitantes'];
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const C = { obs: '#2D2E5A', pro: '#AB0029', meta: '#B98700', oro: '#ECB82B', malla: '#ECE8E4', eje: '#5C6373' };
const lee = p => { const [a, b] = p.split('-'); return b[0] === 'T' ? `${b} ${a}` : `${MES[+b - 1]} ${a}`; };

Promise.all(SERIES.map(s => leerJSON(s + '.json'))).then(iniciar).catch(fallo);

function siguiente(p, f) {
  const [a, b] = p.split('-');
  const n = +a * f + +b.replace('T', '');
  return f === 4 ? `${Math.floor(n / 4)}-T${n % 4 + 1}` : `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`;
}

function iniciar(datos) {
  const est = { i: Math.max(0, SERIES.indexOf(location.hash.slice(1))), vista: 'nivel', rango: '5', tabla: false };
  const indices = h('div.indices', { role: 'group' });
  const titulo = h('div.titulo'), unidad = h('div.unidad'), caja = h('div', { id: 'grafica' }), pie = h('div.pie-grafica'), tabla = h('div.datos', { hidden: true });
  $('#app').append(indices, h('div.lamina', {}, titulo, unidad, caja, tabla, pie));
  const g = echarts.init(caja, null, { renderer: 'canvas' });
  addEventListener('resize', () => g.resize());
  addEventListener('hashchange', () => { const i = SERIES.indexOf(location.hash.slice(1)); if (i >= 0 && i !== est.i) { est.i = i; est.vista = 'nivel'; pintar(); } });

  const puntos = d => {
    if (est.vista === 'nivel' || d.sufijo === '%') return [d.historico, d.pronostico];
    const todo = new Map(d.historico.concat(d.pronostico).map(x => [x.p, x.v]));
    const atras = p => { const [a, b] = p.split('-'); return todo.get(`${a - 1}-${b}`); };
    const tasa = (v, p) => (v / atras(p) - 1) * 100;
    return [d.historico.filter(x => atras(x.p)).map(x => ({ ...x, v: tasa(x.v, x.p) })), d.pronostico.map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'p' ? v : tasa(v, x.p)])))];
  };
  const esPct = d => d.sufijo === '%' || est.vista === 'tasa';
  const fmt = (d, v) => num(v, esPct(d) ? 1 : d.decimales) + (esPct(d) ? '%' : '');

  function chispa(d) {
    const x = d.historico.slice(d.frecuencia === 4 ? -20 : -36).map(p => p.v), f = d.pronostico.map(p => p.v), t = x.concat(f);
    const a = Math.min(...t), b = Math.max(...t), X = i => (i / (t.length - 1) * 196 + 2).toFixed(1), Y = v => (36 - (v - a) / (b - a || 1) * 32).toFixed(1);
    const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', '0 0 200 40'); s.setAttribute('preserveAspectRatio', 'none');
    const linea = (vs, o, color, tr) => { const p = document.createElementNS(ns, 'polyline'); p.setAttribute('points', vs.map((v, i) => `${X(i + o)},${Y(v)}`).join(' ')); p.setAttribute('fill', 'none'); p.setAttribute('stroke', color); p.setAttribute('stroke-width', 2); p.setAttribute('vector-effect', 'non-scaling-stroke'); if (tr) p.setAttribute('stroke-dasharray', tr); s.append(p); };
    linea(x, 0, 'currentColor'); linea([x.at(-1), ...f], x.length - 1, '#ECB82B', '4 3');
    return s;
  }

  function repo() {
    if (window.CONFIG?.REPO) return window.CONFIG.REPO;
    const m = /^([^.]+)\.github\.io$/.exec(location.hostname);
    if (!m) return null;
    const p = location.pathname.split('/').filter(Boolean);
    return `${m[1]}/${p.length && !p[0].endsWith('.html') ? p[0] : location.hostname}`;
  }

  function red(d) {
    const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', '0 0 200 118');
    const el = (t, a, c) => { const e = document.createElementNS(ns, t); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); if (c) e.textContent = c; s.append(e); };
    const capas = d.red.forma.map((n, i, q) => { const m = Math.min(n, 8); return Array.from({ length: m }, (_, k) => [18 + i * 164 / (q.length - 1), 50 + (k - (m - 1) / 2) * 11.5]); });
    for (let i = 1; i < capas.length; i++) capas[i - 1].forEach(a => capas[i].forEach(b => el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: C.obs, 'stroke-opacity': .16, 'stroke-width': .7 })));
    capas.forEach((c, i) => { c.forEach(p => el('circle', { cx: p[0], cy: p[1], r: 3.8, fill: i === 0 ? C.oro : i === capas.length - 1 ? C.pro : C.obs })); el('text', { x: c[0][0], y: 113, 'text-anchor': 'middle', 'font-size': 11, fill: C.obs, 'font-weight': 500 }, d.red.forma[i]); });
    return s;
  }

  function dibujar(d) {
    const [H, P] = puntos(d);
    const ejes = H.map(x => x.p).concat(P.map(x => x.p));
    const conMeta = d.meta && est.vista === 'nivel';
    if (conMeta) while (ejes.at(-1) < `${d.meta.anio}-${d.frecuencia === 4 ? 'T4' : '12'}`) ejes.push(siguiente(ejes.at(-1), d.frecuencia));
    const n = H.length, vacio = Array(n - 1).fill(null), u = H[n - 1];
    const banda = (a, b, op, nombre) => [
      { name: nombre, type: 'line', stack: nombre, symbol: 'none', silent: true, lineStyle: { opacity: 0 }, data: [...vacio, u.v, ...P.map(x => x[a])], stackStrategy: 'all', tooltip: { show: false } },
      { name: nombre, type: 'line', stack: nombre, symbol: 'none', silent: true, lineStyle: { opacity: 0 }, areaStyle: { color: C.pro, opacity: op }, data: [...vacio, 0, ...P.map(x => x[b] - x[a])], stackStrategy: 'all', tooltip: { show: false } }];
    const series = [
      { name: 'Observado', type: 'line', data: H.map(x => x.v), symbol: 'circle', symbolSize: 8, showSymbol: false, lineStyle: { width: 2.2, color: C.obs }, itemStyle: { color: C.obs, borderColor: '#fff', borderWidth: 2 }, markLine: esPct(d) ? { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: '#B9B4AE', type: 'solid', width: 1 }, data: [{ yAxis: 0 }] } : undefined,
        markPoint: { symbol: 'circle', symbolSize: 9, itemStyle: { color: C.obs, borderColor: '#fff', borderWidth: 2 }, label: { formatter: fmt(d, u.v), position: 'bottom', distance: 9, color: C.obs, fontWeight: 700, fontSize: 13, backgroundColor: 'rgba(255,255,255,.85)', padding: [2, 4] }, data: [{ coord: [u.p, u.v] }] } },
      { name: 'Pronóstico', type: 'line', data: [...vacio, u.v, ...P.map(x => x.v)], symbol: (v, q) => q.dataIndex < n ? 'none' : 'circle', symbolSize: 9, lineStyle: { width: 2.2, type: [3, 4], color: C.pro }, itemStyle: { color: C.pro, borderColor: '#fff', borderWidth: 2 } },
      ...banda('lo95', 'hi95', .10, 'Intervalo 95 %'), ...banda('lo80', 'hi80', .16, 'Intervalo 80 %')].map((x, i) => ({ ...x, z: i < 2 ? 4 + i : 2 }));
    if (conMeta) {
      const tr = ejes.filter(p => p.startsWith(d.meta.anio + '-'));
      series.push({ name: 'Meta indicativa', type: 'line', data: ejes.map(p => tr.includes(p) ? d.meta.valor : null), symbol: 'none', lineStyle: { width: 6, color: C.oro, cap: 'round' }, itemStyle: { color: C.oro }, markLine: { silent: true, symbol: 'none', lineStyle: { color: C.oro, type: 'dashed', width: 1.2 }, label: { show: false }, data: [[{ coord: [P.at(-1).p, d.meta.valor] }, { coord: [tr[0], d.meta.valor] }]] }, markPoint: { symbol: 'circle', symbolSize: 2, itemStyle: { color: C.oro }, label: { show: true, formatter: `${num(d.meta.valor)}% en ${d.meta.anio}\n{a|${d.meta.nombre}}`, position: 'top', distance: 10, align: 'right', color: C.obs, fontWeight: 700, fontSize: 15, rich: { a: { fontSize: 12, color: C.meta, fontWeight: 500, padding: [3, 0, 0, 0] } } }, data: [{ coord: [tr.at(-1), d.meta.valor] }] } });
    }
    const ini = est.rango === 'todo' ? 0 : Math.max(0, ejes.indexOf(P.at(-1).p) + 1 - est.rango * d.frecuencia - 3);
    const iN = new Map(H.map(x => [x.p, x])), iP = new Map(P.map(x => [x.p, x]));
    g.setOption({
      textStyle: { fontFamily: 'Space Grotesk' }, animationDuration: 700, animationDurationUpdate: 450,
      grid: { left: 12, right: 30, top: 54, bottom: 76, containLabel: true },
      legend: { top: 4, left: 4, icon: 'roundRect', itemWidth: 18, itemHeight: 5, textStyle: { color: C.obs, fontSize: 13 }, data: ['Observado', 'Pronóstico', 'Intervalo 80 %', 'Intervalo 95 %', ...(conMeta ? ['Meta indicativa'] : [])].map(n => n.startsWith('Intervalo') ? { name: n, itemStyle: { color: C.pro, opacity: n.includes('80') ? .34 : .15 } } : { name: n }) },
      tooltip: { trigger: 'axis', backgroundColor: '#fff', borderColor: '#E6E1DC', padding: [10, 14], textStyle: { color: C.obs, fontFamily: 'Space Grotesk' }, axisPointer: { lineStyle: { color: C.obs, width: 1, type: 'solid', opacity: .4 } },
        formatter: q => {
          const p = q[0].axisValue, o = iN.get(p), f = iP.get(p), c = h('div');
          if (o) c.append(h('b', { style: 'font-size:17px;display:block' }, fmt(d, o.v)), h('span', { style: 'color:#5C6373;font-size:12.5px' }, lee(p) + (o.e ? ' · ' + o.e : '')));
          else if (f) c.append(h('b', { style: `font-size:17px;display:block;color:${C.pro}` }, fmt(d, f.v)), h('div', { style: 'color:#5C6373;font-size:12.5px' }, lee(p) + ' · Pronóstico'), h('div', { style: 'font-size:12.5px' }, `80 %: ${fmt(d, f.lo80)} a ${fmt(d, f.hi80)}`), h('div', { style: 'font-size:12.5px' }, `95 %: ${fmt(d, f.lo95)} a ${fmt(d, f.hi95)}`));
          else if (conMeta && p.startsWith(d.meta.anio + '-')) c.append(h('b', { style: 'font-size:17px;display:block' }, `${num(d.meta.valor)}%`), h('span', { style: 'color:#5C6373;font-size:12.5px' }, `${d.meta.anio} · ${d.meta.nota} · ${d.meta.nombre}`));
          else return '';
          return c;
        } },
      xAxis: { type: 'category', data: ejes, boundaryGap: false, axisLine: { lineStyle: { color: '#B9B4AE' } }, axisTick: { show: false }, axisLabel: { color: C.eje, hideOverlap: true, formatter: lee } },
      yAxis: { type: 'value', scale: true, axisLabel: { color: C.eje, formatter: v => num(v) + (esPct(d) ? '%' : '') }, splitLine: { lineStyle: { color: C.malla } } },
      dataZoom: [{ type: 'inside', startValue: ini, endValue: ejes.length - 1 }, { type: 'slider', startValue: ini, endValue: ejes.length - 1, height: 26, bottom: 10, borderColor: 'transparent', backgroundColor: '#F7F3F0', fillerColor: 'rgba(45,46,90,.10)', dataBackground: { lineStyle: { color: '#A9AEB8' }, areaStyle: { color: '#D9D6D2' } }, selectedDataBackground: { lineStyle: { color: C.obs }, areaStyle: { color: '#B8B9CE' } }, handleStyle: { color: C.obs, borderColor: C.obs }, moveHandleStyle: { color: C.oro }, labelFormatter: (i, p) => lee(p), textStyle: { color: C.eje } }],
      series
    }, true);
  }

  function pintarPie(d) {
    const lin = (k, v) => v ? h('p', {}, h('b', {}, k + ': '), v) : null;
    const r = d.red, v = d.validacion, u = d.sufijo === '%' ? ' pp' : '', dec = d.sufijo === '%' ? 2 : d.decimales;
    pie.replaceChildren(h('div', {}, lin('Fuente', d.fuente), lin('Periodicidad', d.periodicidad), lin('Unidades', d.unidad), lin('Corte', lee(d.corte)), lin('Actualización de la fuente', d.actualizado), ...d.notas.map(t => h('p', {}, t)), d.meta ? lin(`${d.meta.nota} ${d.meta.anio}`, `${num(d.meta.valor)}%, ${d.meta.nombre}`) : null, lin('Consistencia', d.controles.join('; ')), lin('Procesado', new Date(d.procesado).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' }))),
      h('div.neurona', {}, red(d), h('div', {}, lin('Red neuronal', `${r.tipo}, ${r.forma.join('–')}`), lin('Entradas', r.entradas), lin('Transformación', r.transformacion), lin('Activación', r.activacion), lin('Entrenamiento', `${r.optimizador}, L2 = ${num(r.l2, 1)}, mediana de ${r.ensamble} redes`), lin('Parámetros', `${r.parametros} por red; ${r.observaciones} observaciones (${r.muestra.split(' a ').map(lee).join(' a ')})`),
        lin('Error absoluto medio fuera de muestra', `${num(v.mae, dec)}${u} en ${v.origenes} orígenes a ${v.horizonte} periodos; ${num(v.mae_referencia, dec)}${u} con ${v.referencia}`))));
  }

  function pintarTabla(d) {
    const [H, P] = puntos(d);
    caja.hidden = est.tabla; tabla.hidden = !est.tabla;
    if (!est.tabla) { g.resize(); return; }
    const fila = (x, f) => h('tr' + (f ? '.futuro' : ''), { style: 'cursor:default' }, h('td', {}, lee(x.p)), h('td', {}, h('b', {}, fmt(d, x.v))), h('td', {}, f ? `${fmt(d, x.lo80)} a ${fmt(d, x.hi80)}` : ''), h('td', {}, f ? `${fmt(d, x.lo95)} a ${fmt(d, x.hi95)}` : ''), h('td', {}, f ? 'Pronóstico' : x.e));
    tabla.replaceChildren(h('table.tabla', {}, h('thead', {}, h('tr', {}, ['Periodo', est.vista === 'tasa' ? 'Variación anual' : d.unidad, 'Intervalo 80 %', 'Intervalo 95 %', 'Estado'].map(t => h('th', {}, t)))), h('tbody', {}, [...P].reverse().map(x => fila(x, true)), [...H].reverse().map(x => fila(x)))));
  }

  function pintar() {
    const d = datos[est.i];
    indices.replaceChildren(...datos.map((x, i) => h('button', { type: 'button', 'aria-pressed': (i === est.i) + '', onclick: () => { est.i = i; est.vista = 'nivel'; history.replaceState(null, '', '#' + SERIES[i]); pintar(); } }, h('span', {}, x.titulo), h('b', {}, num(x.historico.at(-1).v, x.decimales) + x.sufijo), h('small', {}, lee(x.corte)), chispa(x))));
    const R = repo(), id = SERIES[est.i];
    const colab = R ? `https://colab.research.google.com/github/${R}/blob/${window.CONFIG?.RAMA || 'main'}/${id}.ipynb` : `${id}.ipynb`;
    const seg = (ops, act, f) => h('div.seg', {}, ops.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': (k === act) + '', onclick: () => f(k) }, t)));
    const anios = (d.historico.length) / d.frecuencia;
    titulo.replaceChildren(h('h2', {}, d.titulo), h('div.der', {}, d.sufijo === '%' ? null : seg([['nivel', 'Nivel'], ['tasa', 'Variación anual']], est.vista, k => { est.vista = k; pintar(); }),
      seg([['3', '3 años'], ['5', '5 años'], ['10', '10 años'], ['todo', 'Todo']].filter(([k]) => k === 'todo' || +k < anios), est.rango === 'todo' || +est.rango < anios ? est.rango : 'todo', k => { est.rango = k; pintar(); }),
      h('button.boton.fino', { type: 'button', onclick: () => { est.tabla = !est.tabla; pintar(); } }, est.tabla ? 'Gráfica' : 'Tabla'), h('a.boton.fino', { href: d.archivo, download: true }, 'Base'), h('a.boton.lleno', { href: colab, target: '_blank', rel: 'noopener' }, 'Colab')));
    unidad.textContent = est.vista === 'tasa' ? 'Variación anual, %' : d.unidad;
    pintarTabla(d); dibujar(d); pintarPie(d);
  }
  (document.fonts?.ready || Promise.resolve()).then(pintar);
}
