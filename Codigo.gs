const CLAVE = '';
const CAMPOS = ['id', 'fecha', 'nombre', 'responsable', 'fuente', 'actividad', 'clave', 'estado', 'avance', 'detalle', 'evidencia'];

function hoja_() {
  const props = PropertiesService.getScriptProperties();
  let libro = null;
  const id = props.getProperty('LIBRO');
  if (id) {
    libro = SpreadsheetApp.openById(id);
  } else {
    libro = SpreadsheetApp.create('Seguimiento DIDE 2027 - Reportes');
    props.setProperty('LIBRO', libro.getId());
  }
  let hoja = libro.getSheetByName('Reportes');
  if (!hoja) {
    hoja = libro.insertSheet('Reportes', 0);
    hoja.getRange(1, 1, 1, CAMPOS.length).setValues([CAMPOS]).setFontWeight('bold').setBackground('#2D2E5A').setFontColor('#FFFFFF');
    hoja.setFrozenRows(1);
    hoja.getRange('A:K').setNumberFormat('@');
  }
  return hoja;
}

function instalar() {
  Logger.log(hoja_().getParent().getUrl());
}

function responder_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function texto_(v, max) {
  const t = String(v == null ? '' : v).slice(0, max);
  return /^[=+\-@']/.test(t) ? "'" + t : t;
}

function doGet(e) {
  try {
    if (CLAVE && (!e.parameter || e.parameter.clave !== CLAVE)) return responder_({ ok: false, error: 'Clave no válida' });
    const datos = hoja_().getDataRange().getDisplayValues();
    const reportes = datos.slice(1).filter(f => f[0]).map(f => Object.fromEntries(CAMPOS.map((c, i) => [c, f[i]])));
    return responder_({ ok: true, reportes: reportes });
  } catch (err) {
    return responder_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  const candado = LockService.getScriptLock();
  try {
    const cuerpo = JSON.parse(e.postData.contents);
    if (CLAVE && cuerpo.clave !== CLAVE) return responder_({ ok: false, error: 'Clave no válida' });
    candado.waitLock(20000);
    const hoja = hoja_();
    const n = hoja.getLastRow();
    const previos = new Set(n > 1 ? hoja.getRange(2, 1, n - 1, 1).getDisplayValues().map(f => f[0]) : []);
    const filas = (cuerpo.reportes || []).slice(0, 500).filter(r => r.id && r.actividad && r.nombre && !previos.has(String(r.id))).map(r => CAMPOS.map(c => texto_(c === 'avance' ? Math.max(0, Math.min(100, Number(r.avance) || 0)) : r[c], 5000)));
    if (filas.length) {
      const rango = hoja.getRange(n + 1, 1, filas.length, CAMPOS.length);
      rango.setNumberFormat('@');
      rango.setValues(filas);
      SpreadsheetApp.flush();
    }
    return responder_({ ok: true, recibidos: filas.length });
  } catch (err) {
    return responder_({ ok: false, error: String(err.message || err) });
  } finally {
    candado.releaseLock();
  }
}
