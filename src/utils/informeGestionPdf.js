// PDF "Informe de gestión EWV" (A4 horizontal): resumen, detalle aperturado y, si está
// habilitada, evolución mensual.
// Dibuja el objeto de armarInforme(): las cifras son las mismas de la pantalla.
import { jsPDF } from "jspdf";
import { formatPesos } from "./informeGestion.js";
import { SERIES_EVOLUCION, escalaBarras, formatPct, millones, variacionPct } from "./informeGestionMejoras.js";

const NEGRO = [17, 17, 17];
const GRIS = [85, 85, 85];
const FONDO = [241, 241, 241];
const LINEA = [214, 214, 214];
const ROJO = [160, 48, 48];
const BLANCO = [255, 255, 255];
const PT = 0.3528; // mm por punto

/** @param {string} logo imagen del logo (dataURL PNG); sin logo, el título parte al margen. */
export function crearInformeGestionPdf(inf, logo) {
  const doc = new jsPDF({ orientation: "l", unit: "mm", format: "a4", compress: true });
  const W = doc.internal.pageSize.getWidth();
  const m = 10.5, der = W - m, anchoCol = 134, xPos = der - anchoCol, yPie = 200;

  const txt = (t, x, y, { size = 9, bold = false, color = NEGRO, align = "left", max } = {}) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
    if (max) {
      const w = doc.getTextWidth(t);
      if (w > max) doc.setFontSize((size * max) / w);
    }
    doc.text(t, x, y, { align });
  };
  const linea = (x1, x2, y, color = LINEA, grosor = 0.2) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(grosor);
    doc.line(x1, y, x2, y);
  };
  const relleno = (x, y, w, h, color) => {
    doc.setFillColor(...color);
    doc.rect(x, y, w, h, "F");
  };
  const colorDe = (v) => (v < 0 ? ROJO : NEGRO);

  const encabezado = (hoja, { altoLogo, size, yRegla }) => {
    let x = m;
    if (logo) {
      const w = (altoLogo * 479) / 437;
      doc.addImage(logo, "PNG", m, 4.5, w, altoLogo, "logo", "FAST");
      x = m + w + 5;
    }
    txt(inf.titulo, x, 5 + size * PT, { size, bold: true });
    txt(hoja, x, 5 + size * PT + 7.2, { size: size * 0.42 + 1.2, color: GRIS });
    txt("INFORME PRELIMINAR", der, 9.2, { size: 9, bold: true, color: GRIS, align: "right" });
    txt(`${inf.periodoTexto}${inf.parcial ? " (mes en curso)" : ""} | CLP`, der, 15, { size: 9, color: GRIS, align: "right" });
    linea(m, der, yRegla, NEGRO, 0.3);
  };
  const pie = (texto, n) => {
    linea(m, der, yPie);
    txt(texto, m, yPie + 4.5, { size: 8, color: GRIS });
    txt(`${n} / ${inf.evolucion ? 3 : 2}`, der, yPie + 4.5, { size: 8, color: GRIS, align: "right" });
  };

  // ── Hoja 1: resumen
  encabezado(`${inf.sociedades} | Hoja 1: Resumen`, { altoLogo: 29, size: 25, yRegla: 37 });
  const anchoKpi = (der - m - 7.4) / 3;
  inf.kpis.forEach((k, i) => {
    const x = m + i * (anchoKpi + 3.7);
    relleno(x, 45, anchoKpi, 24.3, FONDO);
    txt(k.label.toUpperCase(), x + 4.2, 51, { size: 8, bold: true, color: GRIS });
    txt(formatPesos(k.valor), x + 4.2, 59.8, { size: 20, bold: true, color: colorDe(k.valor), max: anchoKpi - 8 });
    txt(k.nota, x + 4.2, 65.2, { size: 8, color: GRIS, max: k.variacion ? 43 : anchoKpi - 8 });
    if (k.variacion) txt(k.variacion, x + anchoKpi - 4.2, 65.2, { size: 8, bold: true, align: "right", max: 38 });
  });

  const hayExtras = Boolean(inf.explicacion || inf.financiero);
  const tablaResumen = (b, x) => {
    txt(b.titulo, x, 80.2, { size: 15.5, bold: true, max: anchoCol });
    let y = 85.5;
    relleno(x, y, anchoCol, 8.5, NEGRO);
    txt("Concepto", x + 3.6, y + 5.4, { size: 10, bold: true, color: BLANCO });
    // Con comparación: total | mes anterior | variación | %
    const comp = b.comparacion;
    const xs = comp ? [69, 93.5, 117.5, 133] : [anchoCol - 3.6];
    (comp ? ["Total CLP", comp[0].toUpperCase() + comp.slice(1), "Variación", "%"] : ["Total CLP"]).forEach((t, i) =>
      txt(t, x + xs[i], y + 5.4, { size: comp ? 8.5 : 10, bold: true, color: BLANCO, align: "right" })
    );
    y += 8.5;
    const alto = Math.min(hayExtras ? 7.8 : 10.5, 74 / b.resumen.length);
    for (const f of b.resumen) {
      if (f.tipo === "grupo") relleno(x, y, anchoCol, alto, FONDO);
      const size = comp ? 8.5 : 11, yt = y + alto / 2 + (comp ? 1.1 : 1.4);
      txt(f.label, x + (comp ? 2 : 3.6), yt, { size, bold: f.tipo === "grupo", max: comp ? 44 : undefined });
      txt(formatPesos(f.total), x + xs[0], yt, { size, bold: true, color: colorDe(f.total), align: "right" });
      if (comp) {
        const dif = f.total - f.anterior;
        txt(formatPesos(f.anterior), x + xs[1], yt, { size, color: colorDe(f.anterior), align: "right" });
        txt(formatPesos(dif), x + xs[2], yt, { size, color: colorDe(dif), align: "right" });
        txt(formatPct(variacionPct(f.total, f.anterior)), x + xs[3], yt, { size: 8, align: "right", max: 14 });
      }
      y += alto;
      linea(x, x + anchoCol, y);
    }
    return y;
  };
  /** Lista corta bajo una tabla: título y filas { label, detalle, monto, fuerte }. */
  const lista = (titulo, filas, x, y0, nota) => {
    let yy = y0 + 6.5;
    txt(titulo, x, yy, { size: 10.5, bold: true, max: anchoCol });
    yy += 2.2;
    for (const f of filas) {
      if (f.fuerte) relleno(x, yy, anchoCol, 4.7, FONDO);
      txt(f.label + (f.detalle ? ` (${f.detalle})` : ""), x + 2, yy + 3.4, { size: 8.5, bold: f.fuerte });
      txt(f.monto, x + anchoCol - 2, yy + 3.4, { size: 8.5, bold: true, color: f.negativo ? ROJO : NEGRO, align: "right" });
      yy += 4.7;
      linea(x, x + anchoCol, yy, LINEA, 0.15);
    }
    if (nota) {
      yy += 4;
      txt(nota, x, yy, { size: 8, color: GRIS, max: anchoCol });
    }
    return yy;
  };
  const conSigno = (v) => `${v > 0 ? "+" : ""}${formatPesos(v)}`;
  let yEr = tablaResumen(inf.er, m);
  let yPos = tablaResumen(inf.pos, xPos);
  if (inf.explicacion)
    yEr = lista(inf.explicacion.titulo, [
      ...inf.explicacion.items.map((i) => ({ label: i.label, detalle: i.detalle, monto: conSigno(i.impacto), negativo: i.impacto < 0 })),
      { label: "Efecto total en el resultado", monto: conSigno(inf.explicacion.variacion), negativo: inf.explicacion.variacion < 0, fuerte: true },
    ], m, yEr);
  if (inf.financiero)
    yPos = lista(inf.financiero.titulo, inf.financiero.filas.map((f) => ({ label: f.label, monto: formatPesos(f.total), negativo: f.total < 0, fuerte: f.tipo === "grupo" })), xPos, yPos, inf.financiero.nota);
  // Las notas nunca pisan el pie, aunque las listas lleguen abajo.
  let y = Math.max(yEr, yPos) + (hayExtras ? 4.5 : 7);
  const paso = hayExtras ? 3.6 : 5.2;
  for (const n of ["La hoja 2 presenta la apertura de los conceptos de este resumen por sociedad y cuenta contable.", ...inf.notas]) {
    txt(n, m, y, { size: hayExtras ? 7.5 : 8.5, color: GRIS, max: der - m });
    y += paso;
  }
  pie("Administración y Finanzas | Informe de gestión y saldos de cuentas seleccionadas de Softland.", 1);

  // ── Hoja 2: detalle. Si hay más filas, se comprimen para que siempre quepa en una hoja.
  doc.addPage();
  encabezado(`${inf.sociedades} | Hoja 2: Detalle aperturado de la hoja 1`, { altoLogo: 22, size: 22, yRegla: 29.6 });
  const anchoMonto = 23.7;
  const tablaDetalle = (b, x) => {
    txt(b.titulo, x, 36, { size: 13, bold: true, max: anchoCol });
    const cols = [...inf.columnas, { key: null, label: "Total CLP" }];
    const xMonto = (i) => x + anchoCol - 1.8 - (cols.length - 1 - i) * anchoMonto;
    const anchoLabel = anchoCol - cols.length * anchoMonto - 4;
    relleno(x, 38.7, anchoCol, 6, NEGRO);
    txt("Concepto / cuenta", x + 1.8, 42.6, { size: 8, bold: true, color: BLANCO });
    cols.forEach((c, i) => txt(c.label, xMonto(i), 42.6, { size: 8, bold: true, color: BLANCO, align: "right" }));
    const ideal = (f) => (f.codigo ? 7.7 : f.tipo === "detalle" ? 4.3 : 6.1);
    const k = Math.min(1, 147 / b.detalle.reduce((s, f) => s + ideal(f), 0));
    const size = 8 * Math.max(0.7, Math.min(1, k * 1.05));
    let yy = 44.7;
    for (const f of b.detalle) {
      const h = ideal(f) * k;
      const total = f.tipo === "total";
      const fuerte = f.tipo === "grupo" || total;
      if (fuerte) relleno(x, yy, anchoCol, h, total ? NEGRO : FONDO);
      const yTexto = yy + h / 2 + size * PT * 0.35;
      if (f.codigo) {
        txt(f.codigo, x + 2.1, yy + h / 2 - 0.7, { size: size * 0.9, bold: true, color: GRIS });
        txt(f.label, x + 2.1, yy + h / 2 + 2.5 * k, { size, max: anchoLabel });
      } else {
        txt(f.label, x + (f.tipo === "detalle" ? 2.1 : 1.8), yTexto, { size, bold: fuerte, color: total ? BLANCO : NEGRO, max: anchoLabel });
      }
      cols.forEach((c, i) => {
        const v = c.key ? f.valores[c.key] : f.total;
        txt(formatPesos(v), xMonto(i), yTexto, { size, bold: fuerte, color: total ? BLANCO : colorDe(v), align: "right", max: anchoMonto - 1.5 });
      });
      yy += h;
      if (!fuerte) linea(x, x + anchoCol, yy, LINEA, 0.15);
    }
    txt(b.pie, x, yy + 4.2, { size: 8, color: GRIS, max: anchoCol });
  };
  tablaDetalle(inf.er, m);
  tablaDetalle(inf.pos, xPos);
  pie("Administración y Finanzas | Detalle aperturado del informe de gestión.", 2);

  // ── Hoja 3: evolución mensual (barras y su tabla)
  if (inf.evolucion) {
    const datos = inf.evolucion;
    doc.addPage();
    encabezado(`${inf.sociedades} | Hoja 3: Evolución mensual`, { altoLogo: 22, size: 22, yRegla: 29.6 });
    const sep = 8, ancho = (der - m - 2 * sep) / 3, arriba = 50, abajo = 98;
    const cap = (t) => t[0].toUpperCase() + t.slice(1);
    SERIES_EVOLUCION.forEach((s, n) => {
      const x = m + n * (ancho + sep), pasoX = ancho / datos.length, w = Math.min(5.2, pasoX - 1);
      txt(s.titulo, x, 37, { size: 10.5, bold: true });
      txt("Millones CLP", x, 41.2, { size: 7.5, color: GRIS });
      const { y0, y: aY } = escalaBarras(datos.map((d) => d[s.key]), arriba, abajo);
      datos.forEach((d, i) => {
        const v = d[s.key], cx = x + pasoX * (i + 0.5), actual = i === datos.length - 1;
        txt(cap(d.mes.slice(0, 3)), cx, 106, { size: 7, color: GRIS, align: "center" });
        if (v === null) return txt("s/d", cx, y0 - 1.5, { size: 7, color: GRIS, align: "center" });
        const yv = aY(v);
        relleno(cx - w / 2, Math.min(y0, yv), w, Math.abs(yv - y0), v < 0 ? ROJO : actual ? NEGRO : [163, 163, 163]);
        if (actual) txt(millones(v), cx, v < 0 ? yv + 3.4 : yv - 1.5, { size: 7.5, bold: true, align: "center" });
      });
      linea(x, x + ancho, y0, GRIS, 0.2);
    });
    const xs = [m + 130, m + 200, der - 3];
    let yy = 114;
    relleno(m, yy, der - m, 6, NEGRO);
    txt("Mes", m + 2, yy + 4, { size: 8, bold: true, color: BLANCO });
    SERIES_EVOLUCION.forEach((s, i) => txt(s.titulo, xs[i], yy + 4, { size: 8, bold: true, color: BLANCO, align: "right" }));
    yy += 6;
    for (const d of datos) {
      txt(cap(d.mes), m + 2, yy + 3.9, { size: 8.5 });
      SERIES_EVOLUCION.forEach((s, i) => {
        const v = d[s.key];
        txt(v === null ? "s/d" : formatPesos(v), xs[i], yy + 3.9, { size: 8.5, color: v === null ? GRIS : colorDe(v), align: "right" });
      });
      yy += 5.6;
      linea(m, der, yy, LINEA, 0.15);
    }
    txt("s/d: Softland no tiene movimientos de resultado en ese mes. Fuente: Softland.", m, yy + 4.5, { size: 8, color: GRIS });
    pie("Administración y Finanzas | Evolución mensual.", 3);
  }
  return doc;
}

export async function descargarInformeGestionPdf(inf, urlLogo, fileName) {
  const blob = await (await fetch(urlLogo)).blob();
  const logo = await new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onload = () => ok(lector.result);
    lector.onerror = () => mal(lector.error);
    lector.readAsDataURL(blob);
  });
  crearInformeGestionPdf(inf, logo).save(fileName);
}
