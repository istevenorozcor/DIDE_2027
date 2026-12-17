const ESTADOS = ['Sin iniciar', 'En curso', 'En riesgo', 'Detenida', 'Completada'];
const ZONA = 'America/Bogota';
const CAB = ['id', 'fecha', 'nombre', 'responsable', 'fuente', 'actividad', 'clave', 'estado', 'avance', 'detalle', 'evidencia'];

const guarda = {
  leer(k, d) { try { return JSON.parse(localStorage.getItem('dide_' + k)) ?? d; } catch { return d; } },
  poner(k, v) { try { localStorage.setItem('dide_' + k, JSON.stringify(v)); return true; } catch { return false; } }
};
const sello = f => new Date(f).toLocaleString('es-CO', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(',', '');
const uid = () => crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
const chip = e => h('span.estado.e' + Math.max(0, ESTADOS.indexOf(e)), {}, e);

leerPlanes().then(iniciar).catch(fallo);

function iniciar(regs) {
  const porClave = new Map(regs.map(r => [r.id, r]));
  const equipos = [...new Set(regs.flatMap(r => r.responsable))].sort();
  let reportes = guarda.leer('reportes', []);
  let url = guarda.leer('url', '') || window.CONFIG?.URL_DRIVE || '';
  let clave = guarda.leer('clave', '');
  let enlace = { ok: null, hora: null };
  const est = { equipo: new Set(), fuente: new Set(), prioridad: new Set(), texto: '', act: null, vista: 'actividad', kpi: 'todas', persona: new Set(), estado: new Set(), busca: '', desde: '', hasta: '', abiertas: new Set() };

  const orden = l => [...l].sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0);
  const de = k => orden(reportes.filter(r => r.clave === k));
  const tostada = h('div.tostada', { role: 'status' });
  document.body.append(tostada);
  const avisar = (t, mal) => { tostada.textContent = t; tostada.className = 'tostada ver' + (mal ? ' mal' : ''); clearTimeout(avisar.t); avisar.t = setTimeout(() => { tostada.className = 'tostada'; }, 3600); };

  const programado = r => {
    if (!r.carga) return null;
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit' }).formatToParts(new Date()).map(x => [x.type, x.value]));
    if (+p.year < 2027) return 0;
    if (+p.year > 2027) return 100;
    const t = Math.ceil(+p.month / 3);
    return Math.round(100 * Object.entries(r.carga).reduce((s, [k, v]) => s + (+k[1] <= t ? v : 0), 0));
  };

  async function pedir(opciones) {
    const r = await fetch(url + (opciones ? '' : (url.includes('?') ? '&' : '?') + 'clave=' + encodeURIComponent(clave)), opciones || { cache: 'no-store' });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'Error');
    return j;
  }

  let ocupado = false;
  async function sincronizar(visible) {
    if (!url || ocupado) return;
    ocupado = true;
    const antes = JSON.stringify(reportes);
    try {
      const pend = reportes.filter(r => r.pendiente);
      if (pend.length) await pedir({ method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ clave, reportes: pend.map(r => Object.fromEntries(CAB.map(c => [c, r[c]]))) }) });
      const j = await pedir();
      const ids = new Set(j.reportes.map(r => r.id));
      reportes = j.reportes.map(r => ({ ...r, avance: Number(r.avance) || 0 })).concat(reportes.filter(r => r.pendiente && !ids.has(r.id)));
      guarda.poner('reportes', reportes);
      enlace = { ok: true, hora: new Date() };
      if (visible) avisar('Google Drive sincronizado');
    } catch (e) {
      enlace = { ok: false, hora: new Date() };
      if (visible) avisar('Google Drive sin conexión: ' + e.message, true);
    }
    ocupado = false;
    if (JSON.stringify(reportes) !== antes) pintarDatos(); else pintarEnlace();
  }

  const equiposCaja = h('div.equipos');
  const actBusca = h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar actividad', oninput: e => { est.texto = sinTilde(e.target.value); pintarLista(); } });
  const alt = (s, v, f) => { s.has(v) ? s.delete(v) : s.add(v); f(); };
  const uni = c => [...new Set(regs.map(r => r[c]))];
  const base = () => regs.filter(r => !est.equipo.size || r.responsable.some(x => est.equipo.has(x)));
  const visibles = salvo => base().filter(r => (salvo === 'fuente' || !est.fuente.size || est.fuente.has(r.fuente)) && (salvo === 'prioridad' || !est.prioridad.size || est.prioridad.has(r.prioridad)) && (!est.texto || est.texto.split(' ').every(p => sinTilde([r.nombre, r.tema, r.eje, r.entidad].join(' ')).includes(p))));
  const fFuente = filtro('Fuente', () => uni('fuente').map(v => [v, visibles('fuente').filter(r => r.fuente === v).length]), () => est.fuente, v => alt(est.fuente, v, pintarLista));
  const fPrio = filtro('Prioridad', () => PRIORIDADES.map(v => [v, visibles('prioridad').filter(r => r.prioridad === v).length]), () => est.prioridad, v => alt(est.prioridad, v, pintarLista));
  const cuenta = h('span.vinculo', { style: 'padding-left:6px' });
  const lista = h('div.actividades');

  const nombre = h('input', { type: 'text', required: true, maxLength: 80, value: guarda.leer('nombre', ''), list: 'nombres', autocomplete: 'name' });
  const nombres = h('datalist', { id: 'nombres' });
  const equipo = h('select', { required: true });
  const estado = h('select', {}, ESTADOS.map(e => h('option', { value: e }, e)));
  const salida = h('output', {}, '0%');
  const avance = h('input', { type: 'range', min: 0, max: 100, step: 5, value: 0, 'aria-label': 'Avance', oninput: () => { salida.textContent = avance.value + '%'; } });
  const texto = h('textarea', { required: true, maxLength: 4000 });
  const evidencia = h('input', { type: 'url', placeholder: 'https://', maxLength: 500 });
  const sobre = h('div.sobre'), tituloAct = h('h3'), trazaCaja = h('div.traza');
  const enviar = h('button.boton.lleno', { type: 'submit' }, 'Enviar reporte');
  estado.addEventListener('change', () => { if (estado.value === 'Completada') avance.value = 100; if (estado.value === 'Sin iniciar') avance.value = 0; salida.textContent = avance.value + '%'; });
  const form = h('form.formulario', { onsubmit: registrar }, sobre, tituloAct, h('div.campos', {},
    h('label', {}, 'Nombre', nombre), h('label', {}, 'Responsable', equipo), h('label', {}, 'Estado', estado), h('label', {}, 'Avance', h('div.avance', {}, avance, salida)),
    h('label.todo', {}, 'Avance reportado', texto), h('label.todo', {}, 'Evidencia', evidencia)),
    h('div', { style: 'display:flex;gap:8px;margin-top:14px' }, enviar), trazaCaja);

  function registrar(ev) {
    ev.preventDefault();
    const r = porClave.get(est.act);
    if (!r || !nombre.value.trim() || !texto.value.trim()) return;
    const rep = { id: uid(), fecha: new Date().toISOString(), nombre: limpia(nombre.value), responsable: equipo.value, fuente: r.fuente, actividad: r.nombre, clave: r.id, estado: estado.value, avance: Number(avance.value), detalle: texto.value.trim(), evidencia: evidencia.value.trim(), pendiente: true };
    reportes.push(rep);
    guarda.poner('nombre', rep.nombre);
    if (!guarda.poner('reportes', reportes)) { reportes.pop(); avisar('Almacenamiento no disponible', true); return; }
    texto.value = evidencia.value = '';
    avisar('Reporte enviado · ' + sello(rep.fecha));
    pintarDatos();
    sincronizar();
  }

  const linea = (rs, conAct) => h('ol.linea', {}, rs.map(r => h('li', {}, h('div.sello', {}, h('b', {}, sello(r.fecha)), h('span', {}, r.nombre), h('span', {}, r.responsable), chip(r.estado), h('span', {}, num(r.avance) + '%'), r.pendiente && url ? h('span', { style: 'color:#AB0029' }, 'Pendiente de envío') : null),
    conAct ? h('b', { style: 'font-weight:500;display:block;margin-top:3px' }, r.actividad) : null, h('p', {}, r.detalle),
    /^https?:\/\//i.test(r.evidencia || '') ? h('a', { href: r.evidencia, target: '_blank', rel: 'noopener noreferrer', style: 'font-size:13px' }, 'Evidencia') : null)));

  function pintarForm(nuevo) {
    const r = porClave.get(est.act);
    form.hidden = !r;
    if (!r) return;
    const rs = de(r.id), u = rs[0];
    sobre.replaceChildren([r.fuente, r.entidad, r.responsable.join(' · ')].filter(Boolean).join(' · '), ' · ', prioridad(r.prioridad));
    tituloAct.textContent = r.nombre;
    if (nuevo) {
      equipo.replaceChildren(...(r.responsable.length > 1 ? [h('option', { value: '', disabled: true }, '')] : []), ...r.responsable.map(e => h('option', { value: e }, e)));
      const uno = [...est.equipo].find(e => r.responsable.includes(e));
      equipo.value = r.responsable.length === 1 ? r.responsable[0] : est.equipo.size === 1 && uno ? uno : '';
      estado.value = u?.estado || 'En curso';
      avance.value = u?.avance ?? 0;
      salida.textContent = avance.value + '%';
      texto.value = evidencia.value = '';
    }
    trazaCaja.replaceChildren(...(rs.length ? [h('div', { style: 'display:flex;align-items:center;margin:6px 0 12px' }, h('h2', { style: 'font-size:17px' }, `Trazabilidad · ${rs.length}`), h('button.boton.fino', { type: 'button', style: 'margin-left:auto', onclick: () => excel(rs, 'Reportes_actividad') }, 'Excel')), h('div', { style: 'max-height:300px;overflow:auto' }, linea(rs))] : []));
  }

  function pintarLista() {
    equiposCaja.replaceChildren(h('button', { type: 'button', 'aria-pressed': !est.equipo.size + '', onclick: () => { est.equipo.clear(); pintarLista(); } }, h('b', {}, 'Todos'), h('small', {}, `${regs.length} actividades`)),
      ...equipos.map(e => h('button', { type: 'button', 'aria-pressed': est.equipo.has(e) + '', onclick: () => { const ya = est.equipo.has(e); est.equipo.clear(); if (!ya) est.equipo.add(e); pintarLista(); } }, h('b', {}, e), h('small', {}, `${regs.filter(r => r.responsable.includes(e)).length} actividades`))));
    fFuente.pintar(); fPrio.pintar();
    const v = visibles().sort((a, b) => a.fuente.localeCompare(b.fuente) || PRIORIDADES.indexOf(a.prioridad) - PRIORIDADES.indexOf(b.prioridad) || a.nombre.localeCompare(b.nombre, 'es'));
    cuenta.textContent = `${v.length} actividades`;
    if (!v.some(r => r.id === est.act)) { est.act = v[0]?.id || null; pintarForm(true); }
    const y = lista.scrollTop;
    lista.replaceChildren(...(v.length ? v.map(r => { const u = de(r.id)[0]; return h('button.act', { type: 'button', 'aria-pressed': (r.id === est.act) + '', onclick: () => { est.act = r.id; pintarLista(); pintarForm(true); if (innerWidth < 1180) form.scrollIntoView(); } }, h('span.punto.p-' + r.prioridad, { title: r.prioridad }), h('span', {}, h('b', {}, r.nombre), h('small', {}, [r.fuente, r.entidad, r.responsable.join(', ')].filter(Boolean).join(' · '))), u ? h('span', { style: 'text-align:right' }, chip(u.estado), h('small', { style: 'display:block' }, num(u.avance) + '%')) : h('small', {}, 'Sin reporte')); }) : [h('div.vacio', {}, '0')]));
    lista.scrollTop = y;
  }

  const enlaceTxt = h('span.vinculo');
  const kpis = h('div.kpis');
  const fRep = { busca: h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar en reportes', oninput: e => { est.busca = sinTilde(e.target.value); pintarResumen(); } }), desde: h('input', { type: 'date', 'aria-label': 'Desde', style: 'width:auto', onchange: e => { est.desde = e.target.value; pintarResumen(); } }), hasta: h('input', { type: 'date', 'aria-label': 'Hasta', style: 'width:auto', onchange: e => { est.hasta = e.target.value; pintarResumen(); } }) };
  fRep.desde.className = fRep.hasta.className = 'fecha';
  const equipoRes = new Set();
  const rEq = filtro('Responsable', () => equipos.map(v => [v, null]), () => equipoRes, v => alt(equipoRes, v, pintarResumen));
  const rPer = filtro('Persona', () => [...new Set(reportes.map(r => r.nombre))].sort((a, b) => a.localeCompare(b, 'es')).map(v => [v, reportes.filter(r => r.nombre === v).length]), () => est.persona, v => alt(est.persona, v, pintarResumen));
  const rEst = filtro('Estado', () => ESTADOS.map(v => [v, null]), () => est.estado, v => alt(est.estado, v, pintarResumen));
  const vistas = h('div.seg', {}, [['actividad', 'Actividades'], ['crono', 'Cronología']].map(([k, t]) => h('button', { type: 'button', 'data-k': k, onclick: () => { est.vista = k; pintarResumen(); } }, t)));
  const bExpandir = h('button.boton.fino', { type: 'button', onclick: () => { const c = caja.querySelectorAll('.fila'); const todas = [...c].every(f => est.abiertas.has(f.dataset.k)); c.forEach(f => todas ? est.abiertas.delete(f.dataset.k) : est.abiertas.add(f.dataset.k)); pintarResumen(); } }, 'Expandir');
  const caja = h('div');

  const dia = f => new Date(f).toLocaleDateString('en-CA', { timeZone: ZONA });
  const pasaRep = r => (!est.persona.size || est.persona.has(r.nombre)) && (!est.desde || dia(r.fecha) >= est.desde) && (!est.hasta || dia(r.fecha) <= est.hasta);

  function agrupar() {
    const otras = [...new Set(reportes.map(r => r.clave))].filter(k => !porClave.has(k)).map(k => { const r = reportes.find(x => x.clave === k); return { id: k, nombre: r.actividad, fuente: r.fuente, responsable: [...new Set(reportes.filter(x => x.clave === k).map(x => x.responsable))], prioridad: '' }; });
    const restringe = est.persona.size || est.desde || est.hasta;
    return regs.concat(otras).map(a => { const todos = de(a.id); return { a, todos, rs: todos.filter(pasaRep), u: todos[0] }; })
      .filter(({ a, todos, rs, u }) => (!equipoRes.size || a.responsable.some(e => equipoRes.has(e))) && (!est.estado.size || est.estado.has(u?.estado || 'Sin iniciar')) && (!restringe || rs.length)
        && (!est.busca || est.busca.split(' ').every(p => sinTilde([a.nombre, ...todos.map(r => r.detalle + ' ' + r.nombre)].join(' ')).includes(p))));
  }
  const KPI = {
    todas: ['Actividades', () => true], con: ['Con reporte', g => g.u], sin: ['Sin reporte', g => !g.u],
    curso: ['En curso', g => g.u?.estado === 'En curso'], riesgo: ['En riesgo o detenidas', g => ['En riesgo', 'Detenida'].includes(g.u?.estado)], lista: ['Completadas', g => g.u?.estado === 'Completada']
  };
  const filtrados = () => agrupar().filter(KPI[est.kpi][1]).sort((x, y) => (y.u ? 1 : 0) - (x.u ? 1 : 0) || (x.u && y.u ? (x.u.fecha < y.u.fecha ? 1 : -1) : PRIORIDADES.indexOf(x.a.prioridad) - PRIORIDADES.indexOf(y.a.prioridad)));

  function pintarResumen() {
    [rEq, rPer, rEst].forEach(f => f.pintar());
    vistas.childNodes.forEach(b => b.setAttribute('aria-pressed', b.dataset.k === est.vista));
    const gs = agrupar();
    kpis.replaceChildren(...Object.entries(KPI).map(([k, [t, f]]) => h('button', { type: 'button', 'aria-pressed': (est.kpi === k) + '', onclick: () => { est.kpi = k; pintarResumen(); } }, h('b', {}, gs.filter(f).length), h('span', {}, t))));
    const v = filtrados();
    bExpandir.hidden = est.vista !== 'actividad';
    if (est.vista === 'crono') {
      const rs = orden(v.flatMap(g => g.rs));
      caja.replaceChildren(h('div.resumen', {}, rs.length ? h('div.crono', {}, linea(rs, true)) : h('div.vacio', {}, '0 reportes')));
      return;
    }
    caja.replaceChildren(h('div.resumen', {}, v.length ? v.map(({ a, rs, u }) => {
      const ab = est.abiertas.has(a.id), pr = programado(a);
      return h('div.fila' + (ab ? '.abierta' : ''), { 'data-k': a.id }, h('button', { type: 'button', 'aria-expanded': ab + '', onclick: () => { ab ? est.abiertas.delete(a.id) : est.abiertas.add(a.id); pintarResumen(); } },
        h('span.punto.p-' + a.prioridad, { title: a.prioridad }), h('span', {}, h('b', {}, a.nombre), h('small', {}, [a.fuente, a.responsable.join(', ')].join(' · '))), h('span.oc2', {}, u ? chip(u.estado) : h('small', {}, 'Sin reporte')),
        h('span.medida', { title: pr == null ? null : `Programado ${pr}%` }, h('span.medidor', {}, h('i', { style: `width:${u?.avance || 0}%` }), pr ? h('u', { style: `left:calc(${pr}% - 2px)` }) : null), h('span', {}, num(u?.avance || 0) + '%')),
        h('span.oc', {}, rs.length + (rs.length === 1 ? ' reporte' : ' reportes')), h('span.oc', {}, u ? [h('small', {}, sello(u.fecha)), u.nombre] : '')),
        ab ? h('div.cuerpo', {}, rs.length ? linea(rs) : h('small', {}, 'Sin reporte')) : null);
    }) : h('div.vacio', {}, '0 actividades')));
  }

  function pintarEnlace() {
    enlaceTxt.className = 'vinculo' + (url ? enlace.ok ? ' si' : enlace.ok === false ? ' no' : '' : '');
    enlaceTxt.textContent = url ? 'Google Drive' + (enlace.hora ? ' · ' + sello(enlace.hora).split(' ')[1] : '') : 'Almacenamiento local';
    const p = reportes.filter(r => r.pendiente).length;
    if (url && p) enlaceTxt.textContent += ` · ${p} pendiente${p > 1 ? 's' : ''}`;
  }
  function pintarDatos() {
    nombres.replaceChildren(...[...new Set(reportes.map(r => r.nombre))].map(n => h('option', { value: n })));
    pintarLista(); pintarForm(false); pintarResumen(); pintarEnlace();
    bExcel.disabled = !reportes.length;
  }

  function excel(rs, archivo) {
    const wb = XLSX.utils.book_new();
    const hoja = (filas, anchos, n) => { const s = XLSX.utils.aoa_to_sheet(filas); s['!cols'] = anchos.map(wch => ({ wch })); s['!autofilter'] = { ref: s['!ref'] }; XLSX.utils.book_append_sheet(wb, s, n); };
    hoja([['Fecha y hora', 'Nombre', 'Responsable', 'Fuente', 'Actividad', 'Estado', 'Avance (%)', 'Avance reportado', 'Evidencia', 'ID'], ...orden(rs).map(r => [sello(r.fecha), r.nombre, r.responsable, r.fuente, r.actividad, r.estado, Number(r.avance), r.detalle, r.evidencia, r.id])], [20, 24, 13, 16, 60, 14, 11, 80, 36, 38], 'Reportes');
    const ks = [...new Set(rs.map(r => r.clave))];
    hoja([['Actividad', 'Fuente', 'Responsable', 'Prioridad', 'Estado', 'Avance (%)', 'Reportes', 'Último reporte', 'Último en reportar', 'Personas'], ...ks.map(k => { const l = orden(rs.filter(r => r.clave === k)), a = porClave.get(k); return [l[0].actividad, l[0].fuente, a ? a.responsable.join('; ') : l[0].responsable, a?.prioridad || '', l[0].estado, Number(l[0].avance), l.length, sello(l[0].fecha), l[0].nombre, [...new Set(l.map(r => r.nombre))].join('; ')]; })], [60, 16, 18, 11, 14, 11, 10, 20, 24, 40], 'Resumen');
    XLSX.writeFile(wb, `${archivo}_${dia(new Date())}.xlsx`);
  }
  const bExcel = h('button.boton.lleno', { type: 'button', onclick: () => { const rs = filtrados().flatMap(g => g.rs); rs.length ? excel(rs, 'Reportes_seguimiento') : avisar('0 reportes', true); } }, 'Descargar Excel');

  const iUrl = h('input', { type: 'url', placeholder: 'https://script.google.com/macros/s/…/exec' });
  const iClave = h('input', { type: 'password', autocomplete: 'off' });
  const dialogo = h('dialog', {}, h('form', { method: 'dialog', onsubmit: async e => {
    e.preventDefault();
    const u = iUrl.value.trim();
    if (u && !/^https:\/\/script\.google(usercontent)?\.com\//.test(u)) { avisar('URL no válida', true); return; }
    url = u || window.CONFIG?.URL_DRIVE || ''; clave = iClave.value.trim();
    guarda.poner('url', u); guarda.poner('clave', clave);
    enlace = { ok: null, hora: null };
    dialogo.close(); pintarEnlace(); await sincronizar(true);
  } }, h('h2', {}, 'Google Drive'), h('div.campos', {}, h('label.todo', {}, 'URL de la aplicación web', iUrl), h('label.todo', {}, 'Clave', iClave)),
    h('div.pie', {}, h('button.boton.fino', { type: 'button', onclick: () => dialogo.close() }, 'Cancelar'), h('button.boton.lleno', { type: 'submit' }, 'Vincular'))));

  $('#app').append(equiposCaja, h('div.barra', {}, actBusca, fFuente, fPrio, cuenta, h('div.der', {}, enlaceTxt, h('button.boton.fino', { type: 'button', onclick: () => { iUrl.value = url; iClave.value = clave; dialogo.showModal(); } }, 'Vincular Google Drive'))),
    h('div.trabajo', {}, lista, form), nombres,
    h('div.titulo', { style: 'margin-top:44px' }, h('h2', {}, 'Resumen por actividad'), h('div.der', {}, h('button.boton.fino', { type: 'button', onclick: () => url ? sincronizar(true) : pintarDatos() }, 'Actualizar'), bExcel)),
    kpis, h('div.barra', {}, vistas, fRep.busca, rEq, rEst, rPer, fRep.desde, fRep.hasta, bExpandir), caja, dialogo);
  document.head.append(h('style', {}, '.fecha{border:1px solid var(--linea);border-radius:10px;padding:7px 10px;font-size:14px}'));
  est.act = null;
  pintarDatos(); pintarForm(true);
  sincronizar();
  setInterval(() => { if (!document.hidden) sincronizar(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
  addEventListener('storage', e => { if (e.key === 'dide_reportes') { reportes = guarda.leer('reportes', []); pintarDatos(); } });
}
