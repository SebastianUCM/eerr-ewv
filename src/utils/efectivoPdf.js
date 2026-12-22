// PDF de "Efectivo y efectivo equivalente" con el formato del Excel de contabilidad.
// Recibe los textos ya formateados, así el PDF no puede decir otra cosa que la pantalla.
import { jsPDF } from "jspdf";

const AZUL = [0, 112, 192];
const GRIS = [201, 201, 201];
const LINEA = [217, 217, 217];
const SUAVE = [100, 116, 139];

/**
 * @param {{
 *   titulo: string, subtitulo: string, nota: string, fileName: string,
 *   bloques: { filas: string[][], total: string[] }[],  // fila: [empresa, cuenta, monto]; total: [título, monto]
 *   total: string[],
 * }} p
 */
export function crearEfectivoPdf(p) {
  const doc = new jsPDF({ orientation: "p", unit: "mm", format: "letter", compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const m = 14, alto = 5.6, tam = 8.2;
  const anchos = [19, W - m * 2 - 19 - 35, 35];
  const xs = [m, m + anchos[0], m + anchos[0] + anchos[1]];
  let y = m;

  const fuente = (negrita, tamano = tam, color = [0, 0, 0]) => {
    doc.setFont("helvetica", negrita ? "bold" : "normal");
    doc.setFontSize(tamano);
    doc.setTextColor(...color);
  };
  const celda = (i, fondo) => {
    doc.setDrawColor(...LINEA);
    doc.setLineWidth(0.2);
    if (fondo) doc.setFillColor(...fondo);
    doc.rect(xs[i], y, anchos[i], alto, fondo ? "FD" : "S");
  };
  /** Texto en una línea: si no cabe, reduce la letra en vez de cortarlo. */
  const texto = (t, i) => {
    const max = anchos[i] - 5;
    const w = doc.getTextWidth(t);
    if (w > max) doc.setFontSize((doc.getFontSize() * max) / w);
    doc.text(t, xs[i] + 1.5, y + 3.9);
  };
  const monto = (t) => {
    doc.text("$", xs[2] + 1.5, y + 3.9);
    doc.text(t, xs[2] + anchos[2] - 1.5, y + 3.9, { align: "right" });
  };
  const cabecera = () => {
    ["EMPRESA", "EFECTIVO Y EFECTIVO EQUIVALENTE", "MONTO CLP"].forEach((t, i) => {
      celda(i, AZUL);
      fuente(true, tam, [255, 255, 255]);
      doc.text(t, xs[i] + anchos[i] / 2, y + 3.9, { align: "center" });
    });
    y += alto;
  };
  const cabe = (h) => y + h <= H - m;
  const filaTotal = ([titulo, valor]) => {
    if (!cabe(alto)) { doc.addPage(); y = m; }
    celda(1, GRIS); celda(2, GRIS);
    fuente(true); texto(titulo, 1);
    fuente(true); monto(valor);
    y += alto;
  };

  fuente(true, 13); doc.text(p.titulo, m, y + 4);
  fuente(false, 9, SUAVE); doc.text(p.subtitulo, m, y + 9.5);
  y += 14;

  for (const b of p.bloques) {
    if (!cabe(alto * 3)) { doc.addPage(); y = m; }
    cabecera();
    for (const [empresa, cuenta, valor] of b.filas) {
      if (!cabe(alto)) { doc.addPage(); y = m; cabecera(); }
      [0, 1, 2].forEach((i) => celda(i));
      fuente(false); texto(empresa, 0);
      fuente(false); texto(cuenta, 1);
      fuente(false); if (valor) monto(valor);
      y += alto;
    }
    filaTotal(b.total);
    y += alto * 1.5;
  }
  filaTotal(p.total);

  fuente(false, 7.5, SUAVE);
  const nota = doc.splitTextToSize(p.nota, W - m * 2);
  if (!cabe(4 + nota.length * 3.5)) { doc.addPage(); y = m; }
  doc.text(nota, m, y + 5);
  return doc;
}

export function descargarEfectivoPdf(p) {
  crearEfectivoPdf(p).save(p.fileName);
}
