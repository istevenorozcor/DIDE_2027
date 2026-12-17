const $ = (s, r = document) => r.querySelector(s);

function h(etq, atr, ...hijos) {
  const [base, ...clases] = etq.split('.');
  const e = document.createElement(base || 'div');
  if (clases.length) e.className = clases.join(' ');
  for (const [k, v] of Object.entries(atr || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else if (k in e && !k.includes('-') && k !== 'list' && k !== 'href') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat(9).filter(x => x != null && x !== false));
  return e;
}

const sinTilde = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const limpia = t => String(t ?? '').replace(/[ \t\u00a0]+/g, ' ').trim();
const num = (v, d = 0) => v == null || isNaN(v) ? '–' : Number(v).toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
const corta = (t, n) => t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
const CALOR = { Alta: '#AB0029', Media: '#ECB82B', Baja: '#F6E3A8' };
const PRIORIDADES = ['Alta', 'Media', 'Baja'];

async function respaldo(nombre) {
  if (!window.RESPALDO) await new Promise((ok, mal) => document.head.append(h('script', { src: 'respaldo.js', onload: ok, onerror: mal })));
  return window.RESPALDO[nombre];
}

async function leerJSON(nombre) {
  if (location.protocol === 'file:') return respaldo(nombre);
  const r = await fetch(nombre, { cache: 'no-cache' });
  if (!r.ok) throw new Error(nombre);
  return r.json();
}

async function leerLibro(nombre) {
  if (location.protocol === 'file:') return XLSX.read(await respaldo(nombre), { type: 'base64' });
  const r = await fetch(nombre, { cache: 'no-cache' });
  if (!r.ok) throw new Error(nombre);
  return XLSX.read(await r.arrayBuffer());
}

const partir = t => [...new Set(String(t ?? '').split(/[;,/]/).map(x => limpia(x).toUpperCase()).filter(Boolean))];
const nivel = t => { const s = sinTilde(t); return s ? s[0].toUpperCase() + s.slice(1) : ''; };

async function leerPlanes() {
  const [a, b] = await Promise.all([leerLibro('PAA_Productos.xlsx'), leerLibro('Bases_PND.xlsx')]);
  const regs = [];
  const visto = {};
  const clave = (f, n) => {
    const k = f + '|' + sinTilde(n);
    visto[k] = (visto[k] || 0) + 1;
    return visto[k] > 1 ? k + '|' + visto[k] : k;
  };
  for (const hoja of a.SheetNames) {
    const filas = XLSX.utils.sheet_to_json(a.Sheets[hoja], { header: 1, defval: null });
    const ic = filas.findIndex(f => f.some(c => sinTilde(c).startsWith('producto')));
    if (ic < 0) continue;
    const cab = filas[ic].map(sinTilde);
    const col = t => cab.findIndex(c => c.startsWith(t));
    const cargas = cab.map((c, i) => [/^carga t?(\d)/.exec(c)?.[1], i]).filter(x => x[0]);
    for (const f of filas.slice(ic + 1)) {
      const n = limpia(f[col('producto')]);
      if (!n) continue;
      const carga = Object.fromEntries(cargas.map(([t, i]) => ['T' + t, Number(f[i]) || 0]));
      regs.push({ id: clave('PAA', n), fuente: 'PAA 2027', tipo: 'producto', nombre: n, responsable: partir(f[col('responsable')]), prioridad: nivel(f[col('prioridad')]), carga, trimestre: Object.keys(carga).filter(t => carga[t] > 0) });
    }
  }
  const unico = {};
  const canon = t => { const l = limpia(t); return unico[sinTilde(l)] ??= l; };
  for (const hoja of b.SheetNames) {
    const filas = XLSX.utils.sheet_to_json(b.Sheets[hoja], { header: 1, defval: null });
    const ic = filas.findIndex(f => f.some(c => sinTilde(c) === 'eje pnd'));
    if (ic < 0) continue;
    const cab = filas[ic].map(sinTilde);
    const [e, t, p, x, i, r, o] = ['eje', 'tema', 'pagina', 'texto', 'iniciativa', 'responsable', 'prioridad'].map(k => cab.findIndex(c => c.startsWith(k)));
    for (const f of filas.slice(ic + 1)) {
      if (!f.some(c => c != null && String(c).trim())) continue;
      const n = limpia(f[i]) || corta(limpia(f[x]), 60);
      regs.push({ id: clave('PND', n), fuente: 'PND 2026-2030', tipo: 'iniciativa', nombre: n, entidad: limpia(hoja), eje: canon(f[e]), tema: canon(f[t]), pagina: limpia(f[p]), texto: String(f[x] ?? '').trim(), responsable: partir(f[r]), prioridad: nivel(f[o]), crudo: [f[e], f[t], f[p], f[x], f[i], f[r], f[o]] });
    }
  }
  return regs;
}

const valores = (r, d) => { const v = r[d]; return v == null || v === '' ? [] : Array.isArray(v) ? v : [v]; };
const ordenar = (d, vs) => d === 'prioridad' ? PRIORIDADES.filter(p => vs.includes(p)).concat(vs.filter(v => !PRIORIDADES.includes(v))) : vs.sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));

function filtro(titulo, opciones, elegidos, alCambiar, rotulo = x => x) {
  const lista = h('div.lista', { hidden: true });
  const boton = h('button', { type: 'button', 'aria-expanded': 'false', onclick: () => abrir(lista.hidden) });
  const caja = h('div.filtro', {}, boton, lista);
  const abrir = si => {
    document.querySelectorAll('.filtro .lista').forEach(l => { l.hidden = true; l.previousSibling.setAttribute('aria-expanded', 'false'); });
    lista.hidden = !si;
    boton.setAttribute('aria-expanded', si);
    if (si) {
      lista.style.left = '0';
      const d = lista.getBoundingClientRect().right - document.documentElement.clientWidth + 12;
      if (d > 0) lista.style.left = -d + 'px';
    }
  };
  caja.pintar = () => {
    const s = elegidos();
    boton.textContent = titulo + (s.size ? ' · ' + s.size : '');
    caja.classList.toggle('activo', s.size > 0);
    lista.replaceChildren(...opciones().map(([v, c]) => h('label', {}, h('input', { type: 'checkbox', checked: s.has(v), onchange: () => alCambiar(v) }), h('span', {}, rotulo(v)), c == null ? null : h('small', {}, c))));
  };
  caja.addEventListener('keydown', e => { if (e.key === 'Escape') { abrir(false); boton.focus(); } });
  return caja;
}
document.addEventListener('click', e => {
  if (!e.target.closest('.filtro')) document.querySelectorAll('.filtro .lista').forEach(l => { l.hidden = true; });
});

const globo = h('div.globo');
document.body.append(globo);
const verGlobo = (ev, ...c) => {
  globo.replaceChildren(...c.flat().filter(Boolean));
  globo.classList.add('ver');
  const { width: w, height: a } = globo.getBoundingClientRect();
  globo.style.left = Math.min(innerWidth - w - 8, ev.clientX + 16) + 'px';
  globo.style.top = (ev.clientY + a + 24 > innerHeight ? ev.clientY - a - 12 : ev.clientY + 16) + 'px';
};
const quitarGlobo = () => globo.classList.remove('ver');

const prioridad = p => h('span.prio', {}, h('span.punto.p-' + p), p);
const fallo = e => { console.error(e); $('#app').replaceChildren(h('div.aviso', {}, 'Archivo no disponible: ' + e.message)); };
