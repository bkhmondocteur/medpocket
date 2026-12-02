import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  PackagePlus,
  Search,
  Trash2,
} from 'lucide-react';
import { AlertBadge } from '../components/AlertBadge';
import {
  getBatchAlertLevel,
  getDistributableStock,
  getProductOverallAlert,
  getRemainingDays,
  sortBatchesFefo,
  formatDateFr,
} from '../services/fefo';
import { CatalogProduct, DelegateProfile, StockBatch } from '../types';

interface StockViewProps {
  catalog: CatalogProduct[];
  batches: StockBatch[];
  profile: DelegateProfile;
  onAddBatch: (payload: {
    productId: string;
    batchNumber: string;
    expiryDate: string;
    quantity: number;
    receivedDate: string;
  }) => Promise<void>;
  onAddBoxesToBatch: (batchId: string, delta: number) => Promise<void>;
  onScrapExpiredBatch: (batchId: string) => Promise<void>;
  onGoToCatalog: () => void;
}

export const StockView: React.FC<StockViewProps> = ({
  catalog,
  batches,
  profile,
  onAddBatch,
  onAddBoxesToBatch,
  onScrapExpiredBatch,
  onGoToCatalog,
}) => {
  const [search, setSearch] = useState('');
  const [labFilter, setLabFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'warning' | 'expired' | 'low'>('ALL');
  const [expandedProductIds, setExpandedProductIds] = useState<Record<string, boolean>>({});

  // Modal d'entrée en stock
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [entryProductId, setEntryProductId] = useState('');
  const [entryBatchNumber, setEntryBatchNumber] = useState('');
  const [entryExpiryDate, setEntryExpiryDate] = useState('');
  const [entryQuantity, setEntryQuantity] = useState(10);
  const [entryReceivedDate, setEntryReceivedDate] = useState(
    new Date().toISOString().split('T')[0]
  );

  const laboratories = useMemo(
    () => Array.from(new Set(catalog.map((c) => c.laboratory))).sort(),
    [catalog]
  );

  const productRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog
      .map((product) => {
        const productBatches = sortBatchesFefo(
          batches.filter((b) => b.productId === product.id),
          true
        );
        const activeBatches = productBatches.filter((b) => b.quantity > 0);
        const distributable = getDistributableStock(activeBatches);
        const overallAlert = getProductOverallAlert(activeBatches);
        const isLow = distributable < profile.lowStockThreshold;
        return {
          product,
          batches: activeBatches,
          distributable,
          overallAlert,
          isLow,
        };
      })
      .filter(({ product, overallAlert, isLow, batches: pBatches }) => {
        if (labFilter !== 'ALL' && product.laboratory !== labFilter) return false;
        if (statusFilter === 'expired' && overallAlert !== 'expired') return false;
        if (
          statusFilter === 'warning' &&
          !pBatches.some((b) => getBatchAlertLevel(b) === 'warning')
        ) {
          return false;
        }
        if (statusFilter === 'low' && !isLow) return false;

        if (!q) return true;
        return (
          product.commercialName.toLowerCase().includes(q) ||
          product.dci.toLowerCase().includes(q) ||
          product.laboratory.toLowerCase().includes(q) ||
          pBatches.some((b) => b.batchNumber.toLowerCase().includes(q))
        );
      });
  }, [catalog, batches, labFilter, statusFilter, search, profile.lowStockThreshold]);

  const toggleExpand = (productId: string) => {
    setExpandedProductIds((prev) => ({ ...prev, [productId]: !prev[productId] }));
  };

  const handleOpenEntryModal = (preselectId?: string) => {
    setEntryProductId(preselectId ?? catalog[0]?.id ?? '');
    setEntryBatchNumber('');
    setEntryExpiryDate('');
    setEntryQuantity(10);
    setEntryReceivedDate(new Date().toISOString().split('T')[0]);
    setShowEntryModal(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryProductId || !entryBatchNumber.trim() || !entryExpiryDate || entryQuantity <= 0) {
      return;
    }
    await onAddBatch({
      productId: entryProductId,
      batchNumber: entryBatchNumber.trim().toUpperCase(),
      expiryDate: entryExpiryDate,
      quantity: entryQuantity,
      receivedDate: entryReceivedDate,
    });
    setExpandedProductIds((prev) => ({ ...prev, [entryProductId]: true }));
    setShowEntryModal(false);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Stock Physique & Lots (FEFO)</h2>
          <p className="page-subtitle">
            Réceptions de dotations, suivi des dates de péremption et blocage automatique des lots expirés
          </p>
        </div>
        <button
          type="button"
          className="btn btn-gold"
          onClick={() => handleOpenEntryModal()}
          disabled={catalog.length === 0}
        >
          <PackagePlus size={18} />
          Entrée en stock (Dotation)
        </button>
      </div>

      {catalog.length === 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="empty-state">
            <p>Votre catalogue produits est vide. Importez d’abord un catalogue Excel laboratoire.</p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 12 }}
              onClick={onGoToCatalog}
            >
              Aller au Catalogue Excel
            </button>
          </div>
        </div>
      )}

      {/* Filtres */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="filter-row">
          <div className="search-bar">
            <Search size={16} />
            <input
              className="input"
              placeholder="Rechercher médicament, DCI, numéro de lot..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select"
            style={{ width: 'auto', minWidth: 170 }}
            value={labFilter}
            onChange={(e) => setLabFilter(e.target.value)}
          >
            <option value="ALL">Tous laboratoires</option>
            {laboratories.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        <div className="chip-row">
          <button
            type="button"
            className={`chip ${statusFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setStatusFilter('ALL')}
          >
            Tous ({catalog.length})
          </button>
          <button
            type="button"
            className={`chip ${statusFilter === 'warning' ? 'active' : ''}`}
            onClick={() => setStatusFilter('warning')}
          >
            Expire &lt; 90 jours
          </button>
          <button
            type="button"
            className={`chip ${statusFilter === 'expired' ? 'active' : ''}`}
            onClick={() => setStatusFilter('expired')}
          >
            Lots périmés
          </button>
          <button
            type="button"
            className={`chip ${statusFilter === 'low' ? 'active' : ''}`}
            onClick={() => setStatusFilter('low')}
          >
            Stock critique (&lt; {profile.lowStockThreshold})
          </button>
        </div>
      </div>

      {/* Liste produits & lots FEFO */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {productRows.map(({ product, batches: activeBatches, distributable, overallAlert, isLow }) => {
          const isExpanded = Boolean(expandedProductIds[product.id]);
          return (
            <div key={product.id} className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div
                onClick={() => toggleExpand(product.id)}
                style={{
                  padding: '14px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  cursor: 'pointer',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="badge badge-navy">{product.laboratory}</span>
                      <span style={{ fontWeight: 800, fontSize: '0.98rem', color: 'var(--navy)' }}>
                        {product.commercialName}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      {product.dci} • {product.form} • {product.presentation}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {isLow && (
                    <span className="badge badge-expired">
                      Stock critique ({distributable})
                    </span>
                  )}
                  {activeBatches.length > 0 && <AlertBadge level={overallAlert} compact />}
                  <span
                    className="badge"
                    style={{
                      background: distributable > 0 ? '#EEF2F9' : '#F1F5F9',
                      color: 'var(--navy)',
                      fontSize: '0.82rem',
                    }}
                  >
                    {distributable} disp. ({activeBatches.length} lot{activeBatches.length > 1 ? 's' : ''})
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenEntryModal(product.id);
                    }}
                  >
                    + Lot
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div style={{ borderTop: '1px solid var(--border)', background: '#FAFBFC', padding: 14 }}>
                  {activeBatches.length === 0 ? (
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      Aucun lot physique en stock pour cette référence.
                    </div>
                  ) : (
                    <div className="table-wrap" style={{ background: '#fff' }}>
                      <table>
                        <thead>
                          <tr>
                            <th>Priorité FEFO</th>
                            <th>Numéro de lot</th>
                            <th>Réception</th>
                            <th>Péremption</th>
                            <th>Statut</th>
                            <th>Quantité</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeBatches.map((b, idx) => {
                            const alert = getBatchAlertLevel(b);
                            const days = getRemainingDays(b.expiryDate);
                            return (
                              <tr key={b.id}>
                                <td>
                                  {alert === 'expired' ? (
                                    <span className="badge badge-expired">Bloqué</span>
                                  ) : (
                                    <span className="badge badge-gold">#{idx + 1} FEFO</span>
                                  )}
                                </td>
                                <td style={{ fontWeight: 700 }}>{b.batchNumber}</td>
                                <td>{formatDateFr(b.receivedDate)}</td>
                                <td style={{ fontWeight: 600 }}>{formatDateFr(b.expiryDate)}</td>
                                <td>
                                  <AlertBadge level={alert} remainingDays={days} />
                                </td>
                                <td style={{ fontWeight: 800, color: 'var(--navy)' }}>
                                  {b.quantity}{' '}
                                  <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                                    / {b.initialQuantity}
                                  </span>
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: 6 }}>
                                    {alert === 'expired' ? (
                                      <button
                                        type="button"
                                        className="btn btn-coral btn-sm"
                                        onClick={() => onScrapExpiredBatch(b.id)}
                                      >
                                        <Trash2 size={13} /> Mise au rebut
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        onClick={() => onAddBoxesToBatch(b.id, 1)}
                                        title="Ajouter 1 boîte à ce lot"
                                      >
                                        +1 boîte
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal Entrée en Stock */}
      {showEntryModal && (
        <div className="modal-backdrop" onClick={() => setShowEntryModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Nouvelle Entrée en Stock (Dotation)</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: '#fff' }}
                onClick={() => setShowEntryModal(false)}
              >
                Fermer
              </button>
            </div>
            <form onSubmit={handleSaveEntry}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Médicament du catalogue *</label>
                  <select
                    className="select"
                    value={entryProductId}
                    onChange={(e) => setEntryProductId(e.target.value)}
                    required
                  >
                    {catalog.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.laboratory}] {p.commercialName} — {p.presentation}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Numéro de lot *</label>
                    <input
                      className="input"
                      placeholder="Ex: SA26-410"
                      value={entryBatchNumber}
                      onChange={(e) => setEntryBatchNumber(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Quantité reçue *</label>
                    <input
                      type="number"
                      min={1}
                      className="input"
                      value={entryQuantity}
                      onChange={(e) => setEntryQuantity(Math.max(1, Number(e.target.value) || 1))}
                      required
                    />
                  </div>
                </div>
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Date de péremption *</label>
                    <input
                      type="date"
                      className="input"
                      value={entryExpiryDate}
                      onChange={(e) => setEntryExpiryDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Date de réception *</label>
                    <input
                      type="date"
                      className="input"
                      value={entryReceivedDate}
                      onChange={(e) => setEntryReceivedDate(e.target.value)}
                      required
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowEntryModal(false)}
                >
                  Annuler
                </button>
                <button type="submit" className="btn btn-primary">
                  Enregistrer le lot
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
