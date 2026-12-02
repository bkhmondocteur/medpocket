import * as XLSX from 'xlsx';
import {
  CatalogProduct,
  DelegateProfile,
  StockBatch,
  StockMovement,
  VisitDelivery,
} from '../types';
import { formatDateFr, formatDateTimeFr, getBatchAlertLevel, getRemainingDays } from './fefo';

export interface CatalogColumnMapping {
  laboratory: string;
  commercialName: string;
  dci: string;
  form: string;
  presentation: string;
  ammNumber: string;
}

export interface ParsedCatalogRow {
  rowIndex: number;
  laboratory: string;
  commercialName: string;
  dci: string;
  form: string;
  presentation: string;
  ammNumber: string;
  status: 'valid' | 'duplicate' | 'error';
  errors: string[];
  duplicateReason?: string;
  duplicateProductId?: string;
}

export interface RawSpreadsheetData {
  headers: string[];
  rows: Record<string, unknown>[];
  fileName: string;
}

export function normalizeText(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function buildProductCompositeKey(
  lab: string,
  name: string,
  form: string,
  presentation: string
): string {
  return [lab, name, form, presentation].map(normalizeText).join('|');
}

export function downloadCatalogTemplate(): void {
  const rows = [
    {
      Laboratoire: 'SAIPH',
      'Nom du médicament': 'SAIPHOXIL 1g',
      DCI: 'Amoxicilline',
      'Forme galénique': 'Comprimé pelliculé',
      Présentation: 'Boîte de 14 comprimés',
      'Numéro AMM': '9043121',
    },
    {
      Laboratoire: 'TERIAK',
      'Nom du médicament': 'BISOPROLOL TERIAK 5 mg',
      DCI: 'Bisoprolol',
      'Forme galénique': 'Comprimé pelliculé',
      Présentation: 'Boîte de 30 comprimés',
      'Numéro AMM': '9182104',
    },
    {
      Laboratoire: 'MEDIS',
      'Nom du médicament': 'AUGMENTIS 1g/125mg',
      DCI: 'Amoxicilline / Acide clavulanique',
      'Forme galénique': 'Sachet',
      Présentation: 'Boîte de 12 sachets',
      'Numéro AMM': '9210455',
    },
    {
      Laboratoire: 'ADWYA',
      'Nom du médicament': 'DOLVEN 400 mg',
      DCI: 'Ibuprofène',
      'Forme galénique': 'Comprimé',
      Présentation: 'Boîte de 20 comprimés',
      'Numéro AMM': '9011890',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 16 },
    { wch: 28 },
    { wch: 30 },
    { wch: 22 },
    { wch: 24 },
    { wch: 16 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Catalogue_Laboratoire');
  XLSX.writeFile(wb, 'Modele_Catalogue_MedPocket_Tunisie.xlsx');
}

export function downloadContactsTemplate(): void {
  const rows = [
    {
      Catégorie: 'Médecin',
      Statut: 'Libre pratique',
      Titre: 'Dr.',
      'Nom complet': 'Sami Ben Youssef',
      Spécialité: 'Cardiologie',
      Gouvernorat: 'Tunis',
      'Ville / Délégation': 'Les Berges du Lac',
      Adresse: 'Rue du Lac Constance, Immeuble Médical',
      Téléphone: '+216 71 860 120',
      'Code CNAM / Matricule': 'TN-MED-12045',
    },
    {
      Catégorie: 'Pharmacien',
      Statut: 'Officine',
      Titre: 'Ph.',
      'Nom complet': 'Ines Mansouri',
      Spécialité: 'Pharmacie d’Officine',
      Gouvernorat: 'Sfax',
      'Ville / Délégation': 'Sfax Ville',
      Adresse: 'Avenue Habib Bourguiba',
      Téléphone: '+216 74 221 900',
      'Code CNAM / Matricule': 'TN-PHA-06112',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 16 },
    { wch: 8 },
    { wch: 24 },
    { wch: 24 },
    { wch: 16 },
    { wch: 20 },
    { wch: 32 },
    { wch: 18 },
    { wch: 22 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Annuaire_Praticiens');
  XLSX.writeFile(wb, 'Modele_Contacts_MedPocket_Tunisie.xlsx');
}

export async function parseSpreadsheetFile(file: File): Promise<RawSpreadsheetData> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Le fichier ne contient aucune feuille exploitable.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const headerMatrix = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 });
  const rawHeaders = (headerMatrix[0] ?? []).map((h) => String(h ?? '').trim()).filter(Boolean);
  const headers =
    rawHeaders.length > 0
      ? rawHeaders
      : rows.length > 0
      ? Object.keys(rows[0])
      : [];

  return {
    headers,
    rows,
    fileName: file.name,
  };
}

export function autoMapCatalogColumns(headers: string[]): CatalogColumnMapping {
  const findMatch = (candidates: string[]): string => {
    for (const h of headers) {
      const norm = normalizeText(h);
      if (candidates.some((c) => norm === c || norm.includes(c))) {
        return h;
      }
    }
    return '';
  };

  return {
    laboratory: findMatch(['laboratoire', 'labo', 'fabricant', 'lab']),
    commercialName: findMatch(['nom du medicament', 'medicament', 'nom commercial', 'specialite', 'produit', 'nom']),
    dci: findMatch(['dci', 'denomination', 'principe actif', 'molecule']),
    form: findMatch(['forme galenique', 'forme', 'galenique']),
    presentation: findMatch(['presentation', 'conditionnement', 'boitage', 'dosage', 'format']),
    ammNumber: findMatch(['numero amm', 'amm', 'n amm', 'code amm']),
  };
}

export function validateCatalogRows(
  rawRows: Record<string, unknown>[],
  mapping: CatalogColumnMapping,
  defaultLaboratory: string,
  existingCatalog: CatalogProduct[]
): ParsedCatalogRow[] {
  const existingByAmm = new Map<string, CatalogProduct>();
  const existingByComposite = new Map<string, CatalogProduct>();

  for (const prod of existingCatalog) {
    if (prod.ammNumber?.trim()) {
      existingByAmm.set(normalizeText(prod.ammNumber), prod);
    }
    existingByComposite.set(
      buildProductCompositeKey(prod.laboratory, prod.commercialName, prod.form, prod.presentation),
      prod
    );
  }

  const seenInFileAmm = new Set<string>();
  const seenInFileComposite = new Set<string>();

  return rawRows.map((row, idx) => {
    const getVal = (col: string) => (col ? String(row[col] ?? '').trim() : '');

    const laboratory = getVal(mapping.laboratory) || defaultLaboratory.trim();
    const commercialName = getVal(mapping.commercialName);
    const dci = getVal(mapping.dci);
    const form = getVal(mapping.form);
    const presentation = getVal(mapping.presentation);
    const ammNumber = getVal(mapping.ammNumber);

    const errors: string[] = [];
    if (!laboratory) errors.push('Laboratoire manquant');
    if (!commercialName) errors.push('Nom du médicament obligatoire');
    if (!dci) errors.push('DCI obligatoire');
    if (!form) errors.push('Forme galénique obligatoire');
    if (!presentation) errors.push('Présentation obligatoire');

    let status: ParsedCatalogRow['status'] = errors.length > 0 ? 'error' : 'valid';
    let duplicateReason: string | undefined;
    let duplicateProductId: string | undefined;

    if (status === 'valid') {
      const normAmm = normalizeText(ammNumber);
      const compKey = buildProductCompositeKey(laboratory, commercialName, form, presentation);

      if (normAmm && existingByAmm.has(normAmm)) {
        const match = existingByAmm.get(normAmm)!;
        status = 'duplicate';
        duplicateProductId = match.id;
        duplicateReason = `AMM ${ammNumber} déjà présente (${match.commercialName})`;
      } else if (existingByComposite.has(compKey)) {
        const match = existingByComposite.get(compKey)!;
        status = 'duplicate';
        duplicateProductId = match.id;
        duplicateReason = `Doublon Labo + Nom + Forme + Présentation`;
      } else if (normAmm && seenInFileAmm.has(normAmm)) {
        status = 'duplicate';
        duplicateReason = `AMM ${ammNumber} en double dans le fichier`;
      } else if (seenInFileComposite.has(compKey)) {
        status = 'duplicate';
        duplicateReason = `Ligne en double dans ce fichier`;
      }

      if (normAmm) seenInFileAmm.add(normAmm);
      seenInFileComposite.add(compKey);
    }

    return {
      rowIndex: idx + 2,
      laboratory,
      commercialName,
      dci,
      form,
      presentation,
      ammNumber,
      status,
      errors,
      duplicateReason,
      duplicateProductId,
    };
  });
}

export function parseContactsSpreadsheet(rows: Record<string, unknown>[]): Array<{
  category: 'medecin' | 'pharmacien';
  subCategory: 'Libre pratique' | 'Hospitalier' | 'Officine';
  title: string;
  fullName: string;
  specialty: string;
  governorate: string;
  city: string;
  address: string;
  phone: string;
  cnamCode: string;
  valid: boolean;
}> {
  return rows.map((row) => {
    const entries = Object.entries(row);
    const pick = (keys: string[]) => {
      for (const [k, v] of entries) {
        const nk = normalizeText(k);
        if (keys.some((key) => nk.includes(key))) {
          return String(v ?? '').trim();
        }
      }
      return '';
    };

    const catRaw = normalizeText(pick(['categorie', 'type', 'profession']));
    const isPharm = catRaw.includes('pharm');
    const category: 'medecin' | 'pharmacien' = isPharm ? 'pharmacien' : 'medecin';

    const subRaw = normalizeText(pick(['statut', 'exercice', 'sous-categorie']));
    let subCategory: 'Libre pratique' | 'Hospitalier' | 'Officine' = isPharm
      ? 'Officine'
      : 'Libre pratique';
    if (subRaw.includes('hosp')) subCategory = 'Hospitalier';
    else if (subRaw.includes('offic')) subCategory = 'Officine';
    else if (subRaw.includes('libre')) subCategory = 'Libre pratique';

    const title = pick(['titre', 'civilite']) || (isPharm ? 'Ph.' : 'Dr.');
    const fullName = pick(['nom complet', 'nom', 'praticien', 'contact']);
    const specialty =
      pick(['specialite']) || (isPharm ? 'Pharmacie d’Officine' : 'Médecine Générale');
    const governorate = pick(['gouvernorat', 'region', 'wilaya']) || 'Tunis';
    const city = pick(['ville', 'delegation', 'localite']);
    const address = pick(['adresse', 'rue']);
    const phone = pick(['telephone', 'tel', 'gsm', 'mobile']);
    const cnamCode = pick(['cnam', 'matricule', 'code']);

    return {
      category,
      subCategory,
      title,
      fullName,
      specialty,
      governorate,
      city,
      address,
      phone,
      cnamCode,
      valid: Boolean(fullName),
    };
  });
}

export interface ProductStockSummaryRow {
  productId: string;
  laboratory: string;
  commercialName: string;
  dci: string;
  presentation: string;
  initialStock: number;
  entries: number;
  exits: number;
  scrapped: number;
  finalStock: number;
}

export function computeProductSummaries(
  catalog: CatalogProduct[],
  batches: StockBatch[],
  movements: StockMovement[],
  startDate?: string,
  endDate?: string,
  labFilter?: string
): ProductStockSummaryRow[] {
  const filteredProducts = catalog.filter(
    (p) => !labFilter || labFilter === 'ALL' || p.laboratory === labFilter
  );

  return filteredProducts.map((product) => {
    const productBatches = batches.filter((b) => b.productId === product.id);
    const finalStock = productBatches.reduce((sum, b) => sum + b.quantity, 0);

    const productMovements = movements.filter((m) => m.productId === product.id);
    const inPeriod = productMovements.filter((m) => {
      const d = m.movementDate.split('T')[0];
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
    });

    const entriesInPeriod = inPeriod
      .filter((m) => m.type === 'ENTREE')
      .reduce((s, m) => s + m.quantity, 0);
    const exitsInPeriod = inPeriod
      .filter((m) => m.type === 'SORTIE')
      .reduce((s, m) => s + m.quantity, 0);
    const scrappedInPeriod = inPeriod
      .filter((m) => m.type === 'REBUT')
      .reduce((s, m) => s + m.quantity, 0);

    // Mouvements après la date de fin (si période passée) pour retrouver le stock final exact de fin de période
    const afterPeriod = endDate
      ? productMovements.filter((m) => m.movementDate.split('T')[0] > endDate)
      : [];
    const deltaAfter = afterPeriod.reduce((s, m) => {
      if (m.type === 'ENTREE') return s + m.quantity;
      return s - m.quantity;
    }, 0);

    const stockAtPeriodEnd = Math.max(0, finalStock - deltaAfter);
    const initialStock = Math.max(
      0,
      stockAtPeriodEnd - entriesInPeriod + exitsInPeriod + scrappedInPeriod
    );

    return {
      productId: product.id,
      laboratory: product.laboratory,
      commercialName: product.commercialName,
      dci: product.dci,
      presentation: product.presentation,
      initialStock,
      entries: entriesInPeriod,
      exits: exitsInPeriod,
      scrapped: scrappedInPeriod,
      finalStock: stockAtPeriodEnd,
    };
  });
}

export function exportSupervisorExcelReport(params: {
  profile: DelegateProfile;
  catalog: CatalogProduct[];
  batches: StockBatch[];
  visits: VisitDelivery[];
  movements: StockMovement[];
  startDate?: string;
  endDate?: string;
  labFilter?: string;
}): void {
  const { profile, catalog, batches, visits, movements, startDate, endDate, labFilter } = params;
  const summaries = computeProductSummaries(
    catalog,
    batches,
    movements,
    startDate,
    endDate,
    labFilter
  );

  // Feuille 1 : État Récapitulatif Stock
  const sheet1Rows = summaries.map((s) => ({
    Laboratoire: s.laboratory,
    Médicament: s.commercialName,
    DCI: s.dci,
    Présentation: s.presentation,
    'Stock Initial': s.initialStock,
    'Entrées (Dotations)': s.entries,
    'Sorties (Remises)': s.exits,
    'Rebuts (Périmés)': s.scrapped,
    'Stock Final': s.finalStock,
  }));

  // Feuille 2 : Journal des Remises par Praticien
  const sheet2Rows: Record<string, unknown>[] = [];
  for (const v of visits) {
    const vDate = v.visitDate.split('T')[0];
    if (startDate && vDate < startDate) continue;
    if (endDate && vDate > endDate) continue;

    for (const item of v.items) {
      if (labFilter && labFilter !== 'ALL' && item.laboratorySnapshot !== labFilter) continue;
      sheet2Rows.push({
        'Date & Heure': formatDateTimeFr(v.visitDate),
        Praticien: v.contactNameSnapshot,
        Catégorie: v.contactCategorySnapshot === 'pharmacien' ? 'Pharmacien' : 'Médecin',
        Spécialité: v.contactSpecialtySnapshot,
        Gouvernorat: v.contactGovernorateSnapshot,
        Laboratoire: item.laboratorySnapshot,
        Médicament: item.productNameSnapshot,
        Lot: item.batchNumberSnapshot,
        Péremption: formatDateFr(item.expiryDateSnapshot),
        'Quantité remise': item.quantity,
        'Preuve Signature':
          v.signatureStatus === 'signed' ? 'Signée électroniquement' : 'Cachet / Différée',
        'GPS': v.gpsCoords
          ? `${v.gpsCoords.lat.toFixed(5)}, ${v.gpsCoords.lng.toFixed(5)}`
          : 'Non capturé',
        Notes: v.notes ?? '',
      });
    }
  }

  // Feuille 3 : Détail des Lots Actifs
  const productMap = new Map(catalog.map((p) => [p.id, p]));
  const sheet3Rows = batches
    .filter((b) => {
      const prod = productMap.get(b.productId);
      if (!prod) return false;
      if (labFilter && labFilter !== 'ALL' && prod.laboratory !== labFilter) return false;
      return b.quantity > 0;
    })
    .map((b) => {
      const prod = productMap.get(b.productId)!;
      const alert = getBatchAlertLevel(b);
      return {
        Laboratoire: prod.laboratory,
        Médicament: prod.commercialName,
        'Numéro de lot': b.batchNumber,
        'Date réception': formatDateFr(b.receivedDate),
        'Date péremption': formatDateFr(b.expiryDate),
        'Jours restants': getRemainingDays(b.expiryDate),
        Statut:
          alert === 'expired'
            ? 'PÉRIMÉ (Bloqué)'
            : alert === 'warning'
            ? 'Périme < 90j'
            : 'Valide',
        'Quantité restante': b.quantity,
      };
    });

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet(
    sheet1Rows.length > 0
      ? sheet1Rows
      : [{ Info: `Aucune donnée pour le délégué ${profile.delegateName}` }]
  );
  const ws2 = XLSX.utils.json_to_sheet(
    sheet2Rows.length > 0 ? sheet2Rows : [{ Info: 'Aucune remise enregistrée sur la période' }]
  );
  const ws3 = XLSX.utils.json_to_sheet(
    sheet3Rows.length > 0 ? sheet3Rows : [{ Info: 'Aucun lot actif en stock' }]
  );

  XLSX.utils.book_append_sheet(wb, ws1, 'Etat_Recap_Stock');
  XLSX.utils.book_append_sheet(wb, ws2, 'Journal_Remises');
  XLSX.utils.book_append_sheet(wb, ws3, 'Lots_Et_Alertes');

  const todayStr = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `MedPocket_Rapport_Superviseur_${todayStr}.xlsx`);
}
