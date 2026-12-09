import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface PdfCompanyMeta {
  companyName?: string;
  address?: string;
  phone?: string;
  email?: string;
}

export interface PdfKpiItem {
  label: string;
  value: string;
  note?: string;
}

export interface PdfTableSection {
  title: string;
  head: string[];
  body: (string | number)[][];
  foot?: (string | number)[];
  rightAlignCols?: number[];
}

export interface PdfReportConfig {
  filename: string;
  title: string;
  subtitle: string;
  periodLabel: string;
  company?: PdfCompanyMeta | null;
  kpis: PdfKpiItem[];
  sections: PdfTableSection[];
}

function sanitizePdfText(input: string | number | undefined | null): string {
  return String(input ?? '')
    .replace(/[\u202F\u00A0]/g, ' ')
    .replace(/[–—]/g, '-')
    .replace(/[’‘]/g, "'")
    .replace(/«\s?/g, '"')
    .replace(/\s?»/g, '"')
    .replace(/…/g, '...')
    .replace(/·/g, '|');
}

export function exportStructuredPdfReport(config: PdfReportConfig): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  const companyName = sanitizePdfText(config.company?.companyName || 'IVOPACK CI');
  const companyAddress = sanitizePdfText(
    config.company?.address || "Zone Industrielle de Yopougon, Abidjan, Côte d'Ivoire"
  );
  const companyContact = sanitizePdfText(
    [config.company?.phone, config.company?.email].filter(Boolean).join('  |  ')
  );
  const generatedAt = sanitizePdfText(
    new Date().toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })
  );

  // Top brand accent strip
  doc.setFillColor(2, 132, 199); // sky-600
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Header left: Company info
  doc.setTextColor(15, 23, 42); // slate-900
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(companyName, marginX, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139); // slate-500
  doc.text(companyAddress, marginX, 20);
  if (companyContact) {
    doc.text(companyContact, marginX, 24.5);
  }

  // Header right: Report title & period
  doc.setTextColor(2, 132, 199);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(sanitizePdfText(config.title), pageWidth - marginX, 15, { align: 'right' });

  doc.setTextColor(51, 65, 85); // slate-700
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Période : ${sanitizePdfText(config.periodLabel)}`, pageWidth - marginX, 20, {
    align: 'right',
  });
  doc.setTextColor(100, 116, 139);
  doc.text(`Édité le ${generatedAt}`, pageWidth - marginX, 24.5, { align: 'right' });

  // Divider line
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.setLineWidth(0.4);
  doc.line(marginX, 29, pageWidth - marginX, 29);

  // Subtitle
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfText(config.subtitle), marginX, 34.5);

  let cursorY = 39;

  // KPI cards grid (up to 4 cards on one row)
  if (config.kpis.length > 0) {
    const gap = 3;
    const count = config.kpis.length;
    const cardWidth = (contentWidth - gap * (count - 1)) / count;
    const cardHeight = 20;

    config.kpis.forEach((kpi, idx) => {
      const x = marginX + idx * (cardWidth + gap);
      doc.setFillColor(248, 250, 252); // slate-50
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, cursorY, cardWidth, cardHeight, 2, 2, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(sanitizePdfText(kpi.label), x + 3, cursorY + 5.5, { maxWidth: cardWidth - 6 });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(sanitizePdfText(kpi.value), x + 3, cursorY + 12.2, { maxWidth: cardWidth - 6 });

      if (kpi.note) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.7);
        doc.setTextColor(100, 116, 139);
        doc.text(sanitizePdfText(kpi.note), x + 3, cursorY + 17.2, { maxWidth: cardWidth - 6 });
      }
    });

    cursorY += cardHeight + 8;
  }

  // Table sections
  config.sections.forEach((section) => {
    if (cursorY > pageHeight - 40) {
      doc.addPage();
      cursorY = 16;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sanitizePdfText(section.title), marginX, cursorY);
    cursorY += 3;

    const columnStyles: Record<number, { halign: 'right' | 'left' | 'center' }> = {};
    (section.rightAlignCols || []).forEach((colIdx) => {
      columnStyles[colIdx] = { halign: 'right' };
    });

    const sanitizedHead = [section.head.map((h) => sanitizePdfText(h))];
    const sanitizedBody =
      section.body.length > 0
        ? section.body.map((row) => row.map((cell) => sanitizePdfText(cell)))
        : [[sanitizePdfText('Aucune donnée sur cette période'), ...Array(Math.max(0, section.head.length - 1)).fill('')]];
    const sanitizedFoot = section.foot ? [section.foot.map((c) => sanitizePdfText(c))] : undefined;

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, bottom: 18 },
      head: sanitizedHead,
      body: sanitizedBody,
      foot: sanitizedFoot,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8.3,
        cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.2,
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles,
    });

    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    cursorY = (finalY ?? cursorY + 20) + 9;
  });

  // Page footers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`${companyName} - Rapport interne`, marginX, pageHeight - 8.5);
    doc.text(`Page ${p} / ${totalPages}`, pageWidth - marginX, pageHeight - 8.5, { align: 'right' });
  }

  doc.save(config.filename);
}
