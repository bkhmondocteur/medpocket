import { EXPIRY_WARNING_DAYS } from '../constants/tunisia';
import { StockAlertLevel, StockBatch } from '../types';

/**
 * Calcule le nombre de jours restants avant la date de péremption (négatif si périmé).
 */
export function getRemainingDays(expiryDateStr: string): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const parts = expiryDateStr.split('T')[0].split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  const expiry = new Date(parts[0], parts[1] - 1, parts[2]);
  return Math.round((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Retourne le niveau d'alerte sémantique d'un lot (valid | warning <= 90j | expired).
 * Inspiré directement de StockAlertLevel / MedicineBatch de DocPocket Medocs.
 */
export function getBatchAlertLevel(batch: Pick<StockBatch, 'expiryDate'>): StockAlertLevel {
  const days = getRemainingDays(batch.expiryDate);
  if (days <= 0) return 'expired';
  if (days <= EXPIRY_WARNING_DAYS) return 'warning';
  return 'valid';
}

/**
 * Trie les lots actifs selon la logique FEFO (First Expired, First Out).
 * Exclut par défaut les lots épuisés (quantity <= 0).
 */
export function sortBatchesFefo(batches: StockBatch[], includeEmpty = false): StockBatch[] {
  return [...batches]
    .filter((b) => (includeEmpty ? true : b.quantity > 0))
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
}

/**
 * Retourne uniquement les lots distribuables (quantité > 0 et non périmés), triés FEFO.
 */
export function getDistributableBatchesFefo(batches: StockBatch[]): StockBatch[] {
  return sortBatchesFefo(batches, false).filter(
    (b) => getBatchAlertLevel(b) !== 'expired'
  );
}

/**
 * Calcule le stock total distribuable (non périmé) d'un produit.
 */
export function getDistributableStock(batches: StockBatch[]): number {
  return getDistributableBatchesFefo(batches).reduce((sum, b) => sum + b.quantity, 0);
}

/**
 * Calcule le stock physique total (y compris lots périmés non encore mis au rebut).
 */
export function getTotalPhysicalStock(batches: StockBatch[]): number {
  return batches.reduce((sum, b) => sum + b.quantity, 0);
}

/**
 * Retourne le niveau d'alerte global le plus critique parmi les lots en stock d'un produit.
 */
export function getProductOverallAlert(batches: StockBatch[]): StockAlertLevel {
  const active = batches.filter((b) => b.quantity > 0);
  if (active.length === 0) return 'valid';
  if (active.some((b) => getBatchAlertLevel(b) === 'expired')) return 'expired';
  if (active.some((b) => getBatchAlertLevel(b) === 'warning')) return 'warning';
  return 'valid';
}

/**
 * Répartit automatiquement une quantité demandée sur les lots valides selon FEFO.
 */
export function allocateFefo(
  batches: StockBatch[],
  quantityToDeduct: number
): Array<{ batch: StockBatch; quantity: number }> {
  if (quantityToDeduct <= 0) return [];
  const validBatches = getDistributableBatchesFefo(batches);
  const totalAvailable = validBatches.reduce((sum, b) => sum + b.quantity, 0);
  if (totalAvailable < quantityToDeduct) {
    throw new Error(
      `Stock distribuable insuffisant (${totalAvailable} disponible(s), ${quantityToDeduct} demandée(s))`
    );
  }

  const allocations: Array<{ batch: StockBatch; quantity: number }> = [];
  let remaining = quantityToDeduct;

  for (const batch of validBatches) {
    if (remaining === 0) break;
    const take = Math.min(batch.quantity, remaining);
    allocations.push({ batch, quantity: take });
    remaining -= take;
  }

  return allocations;
}

export function formatDateFr(isoDate: string): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('fr-TN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTimeFr(isoDate: string): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('fr-TN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
