import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CatalogProduct,
  DelegateProfile,
  StockBatch,
  StockMovement,
  VisitDelivery,
} from '../types';
import { computeProductSummaries } from './excelService';
import { formatDateFr, formatDateTimeFr } from './fefo';

/**
 * Convertit n'importe quelle image dataURL (PNG ou SVG) en PNG base64 compatible jsPDF.
 */
async function toPngDataUrl(dataUrl?: string): Promise<string | null> {
  if (!dataUrl) return null;
  if (dataUrl.startsWith('data:image/png')) return dataUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 300;
        canvas.height = 100;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export async function exportSupervisorPdfReport(params: {
  profile: DelegateProfile;
  catalog: CatalogProduct[];
  batches: StockBatch[];
  visits: VisitDelivery[];
  movements: StockMovement[];
  startDate?: string;
  endDate?: string;
  labFilter?: string;
}): Promise<void> {
  const { profile, catalog, batches, visits, movements, startDate, endDate, labFilter } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const navy: [number, number, number] = [27, 42, 74]; // #1B2A4A
  const gold: [number, number, number] = [197, 160, 89]; // #C5A059

  // En-tête professionnel MedPocket
  doc.setFillColor(...navy);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setFillColor(...gold);
  doc.rect(0, 30, pageWidth, 1.5, 'F');

  const logoPng = await toPngDataUrl('./icons/logo.png');
  const textX = logoPng ? 38 : 14;
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', 12, 4, 22, 22);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(logoPng ? 14 : 16);
  doc.text('MEDPOCKET — ÉTAT RÉCAPITULATIF DES ÉCHANTILLONS & STOCK', textX, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  const periodLabel =
    startDate || endDate
      ? `Période : ${startDate ? formatDateFr(startDate) : 'Début'} au ${
          endDate ? formatDateFr(endDate) : "Aujourd'hui"
        }`
      : 'Période : Historique complet';
  const labLabel = labFilter && labFilter !== 'ALL' ? `Laboratoire : ${labFilter}` : 'Tous laboratoires';
  doc.text(
    `Délégué : ${profile.delegateName} (${profile.sector})  •  ${labLabel}  •  ${periodLabel}`,
    textX,
    20.5
  );
  doc.text(`Généré le ${formatDateTimeFr(new Date().toISOString())}`, textX, 26);

  const summaries = computeProductSummaries(
    catalog,
    batches,
    movements,
    startDate,
    endDate,
    labFilter
  );

  const filteredVisits = visits
    .filter((v) => {
      const d = v.visitDate.split('T')[0];
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      if (labFilter && labFilter !== 'ALL') {
        return v.items.some((it) => it.laboratorySnapshot === labFilter);
      }
      return true;
    })
    .sort((a, b) => b.visitDate.localeCompare(a.visitDate));

  const totalInitial = summaries.reduce((s, r) => s + r.initialStock, 0);
  const totalEntries = summaries.reduce((s, r) => s + r.entries, 0);
  const totalExits = summaries.reduce((s, r) => s + r.exits, 0);
  const totalFinal = summaries.reduce((s, r) => s + r.finalStock, 0);

  // Encart synthèse KPI
  doc.setFillColor(248, 249, 250);
  doc.setDrawColor(215, 222, 232);
  doc.roundedRect(14, 36, pageWidth - 28, 16, 2, 2, 'FD');
  doc.setTextColor(...navy);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Stock Initial : ${totalInitial} b.`, 20, 45.5);
  doc.text(`Entrées : +${totalEntries} b.`, 65, 45.5);
  doc.text(`Sorties (Remises) : -${totalExits} b.`, 105, 45.5);
  doc.text(`Stock Final : ${totalFinal} b.`, 156, 45.5);

  // Section 1 : Tableau Stock Initial / Entrées / Sorties / Stock Final
  doc.setFontSize(11);
  doc.setTextColor(...navy);
  doc.text('1. Synthèse des mouvements de stock par produit', 14, 60);

  autoTable(doc, {
    startY: 63,
    head: [['Laboratoire', 'Médicament (DCI)', 'Présentation', 'Initial', 'Entrées', 'Sorties', 'Final']],
    body: summaries.map((r) => [
      r.laboratory,
      `${r.commercialName}\n(${r.dci})`,
      r.presentation,
      String(r.initialStock),
      `+${r.entries}`,
      `-${r.exits}`,
      String(r.finalStock),
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [38, 50, 56] },
    headStyles: { fillColor: navy, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 249, 250] },
    columnStyles: {
      3: { halign: 'center' },
      4: { halign: 'center' },
      5: { halign: 'center' },
      6: { halign: 'center', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  // Préparer les images de signatures en PNG
  const sigMap = new Map<string, string>();
  for (const v of filteredVisits) {
    if (v.signatureStatus === 'signed' && v.signatureDataUrl) {
      const png = await toPngDataUrl(v.signatureDataUrl);
      if (png) sigMap.set(v.id, png);
    }
  }

  // Section 2 : Sorties par praticien avec signatures & dates
  const afterTableY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
  let section2Y = afterTableY + 10;
  if (section2Y > 240) {
    doc.addPage();
    section2Y = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...navy);
  doc.text(`2. Journal des remises par praticien (${filteredVisits.length} visite(s))`, 14, section2Y);

  const visitRows: Array<{ visitId: string; cells: string[] }> = filteredVisits.map((v) => {
    const items =
      labFilter && labFilter !== 'ALL'
        ? v.items.filter((it) => it.laboratorySnapshot === labFilter)
        : v.items;
    const productsText = items
      .map((it) => `${it.productNameSnapshot} (Lot ${it.batchNumberSnapshot}) × ${it.quantity}`)
      .join('\n');
    return {
      visitId: v.id,
      cells: [
        formatDateTimeFr(v.visitDate),
        `${v.contactNameSnapshot}\n${v.contactSpecialtySnapshot} • ${v.contactGovernorateSnapshot}`,
        productsText,
        v.signatureStatus === 'signed' ? '' : 'Cachet / Différée',
      ],
    };
  });

  autoTable(doc, {
    startY: section2Y + 3,
    head: [['Date / Heure', 'Praticien / Pharmacien', 'Échantillons & Lots remis', 'Signature']],
    body: visitRows.map((r) => r.cells),
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      minCellHeight: 14,
      valign: 'middle',
      textColor: [38, 50, 56],
    },
    headStyles: { fillColor: navy, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 249, 250] },
    columnStyles: {
      0: { cellWidth: 28 },
      1: { cellWidth: 48 },
      2: { cellWidth: 72 },
      3: { cellWidth: 34, halign: 'center' },
    },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const rowMeta = visitRows[data.row.index];
        if (!rowMeta) return;
        const png = sigMap.get(rowMeta.visitId);
        if (png) {
          const pad = 1.5;
          const imgW = data.cell.width - pad * 2;
          const imgH = data.cell.height - pad * 2;
          doc.addImage(png, 'PNG', data.cell.x + pad, data.cell.y + pad, imgW, imgH);
        }
      }
    },
    margin: { left: 14, right: 14 },
  });

  // Pied de page numéroté
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 130, 145);
    doc.text(
      `MedPocket Tunisie — Document de traçabilité terrain • Page ${i}/${pageCount}`,
      14,
      doc.internal.pageSize.getHeight() - 8
    );
  }

  const todayStr = new Date().toISOString().split('T')[0];
  doc.save(`MedPocket_Etat_Superviseur_${todayStr}.pdf`);
}
