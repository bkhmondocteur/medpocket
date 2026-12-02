import React, { useMemo, useState } from 'react';
import {
  Eye,
  FileDown,
  FileSpreadsheet,
  Filter,
  MapPin,
  PenTool,
} from 'lucide-react';
import { SignaturePad } from '../components/SignaturePad';
import { TUNISIA_GOVERNORATES } from '../constants/tunisia';
import {
  computeProductSummaries,
  exportSupervisorExcelReport,
} from '../services/excelService';
import { formatDateFr, formatDateTimeFr } from '../services/fefo';
import { exportSupervisorPdfReport } from '../services/pdfService';
import {
  CatalogProduct,
  DelegateProfile,
  StockBatch,
  StockMovement,
  VisitDelivery,
} from '../types';

interface ReportsViewProps {
  profile: DelegateProfile;
  catalog: CatalogProduct[];
  batches: StockBatch[];
  visits: VisitDelivery[];
  movements: StockMovement[];
  onCompleteDeferredSignature: (visitId: string, signatureDataUrl: string) => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  profile,
  catalog,
  batches,
  visits,
  movements,
  onCompleteDeferredSignature,
  onNotify,
}) => {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [labFilter, setLabFilter] = useState('ALL');
  const [productFilter, setProductFilter] = useState('ALL');
  const [govFilter, setGovFilter] = useState('ALL');
  const [practitionerSearch, setPractitionerSearch] = useState('');

  const [selectedVisit, setSelectedVisit] = useState<VisitDelivery | null>(null);
  const [deferredSigDraft, setDeferredSigDraft] = useState<string | undefined>(undefined);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const laboratories = useMemo(
    () => Array.from(new Set(catalog.map((c) => c.laboratory))).sort(),
    [catalog]
  );

  const filteredVisits = useMemo(() => {
    const q = practitionerSearch.trim().toLowerCase();
    return [...visits]
      .filter((v) => {
        const d = v.visitDate.split('T')[0];
        if (startDate && d < startDate) return false;
        if (endDate && d > endDate) return false;
        if (govFilter !== 'ALL' && v.contactGovernorateSnapshot !== govFilter) return false;
        if (labFilter !== 'ALL' && !v.items.some((i) => i.laboratorySnapshot === labFilter)) {
          return false;
        }
        if (productFilter !== 'ALL' && !v.items.some((i) => i.productId === productFilter)) {
          return false;
        }
        if (q && !v.contactNameSnapshot.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  }, [visits, startDate, endDate, govFilter, labFilter, productFilter, practitionerSearch]);

  const stockSummaries = useMemo(
    () =>
      computeProductSummaries(
        catalog,
        batches,
        movements,
        startDate || undefined,
        endDate || undefined,
        labFilter
      ).filter((s) => productFilter === 'ALL' || s.productId === productFilter),
    [catalog, batches, movements, startDate, endDate, labFilter, productFilter]
  );

  const handleExportExcel = () => {
    exportSupervisorExcelReport({
      profile,
      catalog,
      batches,
      visits,
      movements,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      labFilter,
    });
    onNotify('Rapport Excel Superviseur généré avec succès.', 'success');
  };

  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    try {
      await exportSupervisorPdfReport({
        profile,
        catalog,
        batches,
        visits,
        movements,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        labFilter,
      });
      onNotify('Rapport PDF Superviseur téléchargé.', 'success');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleSaveDeferredSignature = async () => {
    if (!selectedVisit || !deferredSigDraft) return;
    await onCompleteDeferredSignature(selectedVisit.id, deferredSigDraft);
    setSelectedVisit({
      ...selectedVisit,
      signatureStatus: 'signed',
      signatureDataUrl: deferredSigDraft,
    });
    setDeferredSigDraft(undefined);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Rapports Superviseur & Audit</h2>
          <p className="page-subtitle">
            Traçabilité des remises avec signatures, synthèse Stock Initial / Entrées / Sorties / Final
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-emerald" onClick={handleExportExcel}>
            <FileSpreadsheet size={16} /> Export Excel Superviseur
          </button>
          <button
            type="button"
            className="btn btn-gold"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
          >
            <FileDown size={16} /> {isExportingPdf ? 'Génération...' : 'Export PDF (avec signatures)'}
          </button>
        </div>
      </div>

      {/* Filtres d'audit */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header" style={{ marginBottom: 10 }}>
          <h3 className="card-title">
            <Filter size={16} /> Filtres d’audit & période
          </h3>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setStartDate('');
              setEndDate('');
              setLabFilter('ALL');
              setProductFilter('ALL');
              setGovFilter('ALL');
              setPractitionerSearch('');
            }}
          >
            Réinitialiser filtres
          </button>
        </div>

        <div className="grid-3">
          <div className="form-group">
            <label className="form-label">Du</label>
            <input
              type="date"
              className="input"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Au</label>
            <input
              type="date"
              className="input"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Laboratoire</label>
            <select
              className="select"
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
          <div className="form-group">
            <label className="form-label">Produit</label>
            <select
              className="select"
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
            >
              <option value="ALL">Tous produits</option>
              {catalog.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.commercialName} ({p.laboratory})
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Gouvernorat</label>
            <select
              className="select"
              value={govFilter}
              onChange={(e) => setGovFilter(e.target.value)}
            >
              <option value="ALL">Tous gouvernorats</option>
              {TUNISIA_GOVERNORATES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Praticien / Pharmacien</label>
            <input
              className="input"
              placeholder="Nom du praticien..."
              value={practitionerSearch}
              onChange={(e) => setPractitionerSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Synthèse Stock Initial / Entrées / Sorties / Stock Final */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <h3 className="card-title">État Récapitulatif des Échantillons & Stock</h3>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Laboratoire</th>
                <th>Médicament</th>
                <th>Stock Initial</th>
                <th>Entrées</th>
                <th>Sorties</th>
                <th>Rebuts</th>
                <th>Stock Final</th>
              </tr>
            </thead>
            <tbody>
              {stockSummaries.map((row) => (
                <tr key={row.productId}>
                  <td>
                    <span className="badge badge-navy">{row.laboratory}</span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--navy)' }}>{row.commercialName}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {row.dci} • {row.presentation}
                    </div>
                  </td>
                  <td>{row.initialStock}</td>
                  <td style={{ color: 'var(--emerald)', fontWeight: 700 }}>+{row.entries}</td>
                  <td style={{ color: 'var(--navy)', fontWeight: 700 }}>-{row.exits}</td>
                  <td style={{ color: 'var(--coral)' }}>{row.scrapped}</td>
                  <td style={{ fontWeight: 800, color: 'var(--navy)' }}>{row.finalStock}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Journal des visites & signatures */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            Journal d’Audit des Visites & Remises ({filteredVisits.length})
          </h3>
        </div>
        {filteredVisits.length === 0 ? (
          <div className="empty-state">
            <p>Aucune visite enregistrée pour les filtres sélectionnés.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date & Heure</th>
                  <th>Praticien / Pharmacien</th>
                  <th>Gouvernorat</th>
                  <th>Échantillons & Lots</th>
                  <th>Preuve</th>
                  <th>Détail</th>
                </tr>
              </thead>
              <tbody>
                {filteredVisits.map((v) => (
                  <tr key={v.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDateTimeFr(v.visitDate)}</td>
                    <td>
                      <div style={{ fontWeight: 700, color: 'var(--navy)' }}>
                        {v.contactNameSnapshot}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {v.contactSpecialtySnapshot}
                      </div>
                    </td>
                    <td>{v.contactGovernorateSnapshot}</td>
                    <td>
                      {v.items.map((it, i) => (
                        <div key={`${v.id}-${i}`} style={{ fontSize: '0.82rem' }}>
                          <strong>{it.productNameSnapshot}</strong> × {it.quantity}{' '}
                          <span style={{ color: 'var(--text-muted)' }}>
                            (Lot {it.batchNumberSnapshot})
                          </span>
                        </div>
                      ))}
                    </td>
                    <td>
                      {v.signatureStatus === 'signed' ? (
                        <span className="badge badge-valid">Signée</span>
                      ) : (
                        <span className="badge badge-warning">Cachet / Différée</span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setSelectedVisit(v);
                          setDeferredSigDraft(undefined);
                        }}
                      >
                        <Eye size={14} /> Voir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal détail visite & visualisation signature */}
      {selectedVisit && (
        <div className="modal-backdrop" onClick={() => setSelectedVisit(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Preuve de Remise — {selectedVisit.contactNameSnapshot}</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: '#fff' }}
                onClick={() => setSelectedVisit(null)}
              >
                Fermer
              </button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700, color: 'var(--navy)' }}>
                    {selectedVisit.contactSpecialtySnapshot} • {selectedVisit.contactGovernorateSnapshot}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Horodatage : {formatDateTimeFr(selectedVisit.visitDate)}
                  </div>
                </div>
                {selectedVisit.gpsCoords && (
                  <span className="badge badge-navy">
                    <MapPin size={12} /> {selectedVisit.gpsCoords.lat.toFixed(5)},{' '}
                    {selectedVisit.gpsCoords.lng.toFixed(5)}
                  </span>
                )}
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Laboratoire</th>
                      <th>Médicament</th>
                      <th>Lot</th>
                      <th>Péremption</th>
                      <th>Qté</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedVisit.items.map((it, idx) => (
                      <tr key={idx}>
                        <td>{it.laboratorySnapshot}</td>
                        <td style={{ fontWeight: 700 }}>{it.productNameSnapshot}</td>
                        <td>{it.batchNumberSnapshot}</td>
                        <td>{formatDateFr(it.expiryDateSnapshot)}</td>
                        <td style={{ fontWeight: 800 }}>{it.quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedVisit.notes && (
                <div
                  style={{
                    background: '#F8FAFC',
                    padding: 10,
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    fontSize: '0.85rem',
                  }}
                >
                  <strong>Notes de visite :</strong> {selectedVisit.notes}
                </div>
              )}

              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--navy)', marginBottom: 6 }}>
                  Signature électronique enregistrée :
                </div>
                {selectedVisit.signatureStatus === 'signed' && selectedVisit.signatureDataUrl ? (
                  <div
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 10,
                      padding: 10,
                      background: '#fff',
                      textAlign: 'center',
                    }}
                  >
                    <img
                      src={selectedVisit.signatureDataUrl}
                      alt="Signature du praticien"
                      style={{ maxWidth: '100%', maxHeight: 160, objectFit: 'contain' }}
                    />
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <span className="badge badge-warning" style={{ alignSelf: 'flex-start' }}>
                      <PenTool size={12} /> Cachet / Signature différée — Compléter maintenant :
                    </span>
                    <SignaturePad value={deferredSigDraft} onChange={setDeferredSigDraft} />
                    <button
                      type="button"
                      className="btn btn-emerald btn-sm"
                      disabled={!deferredSigDraft}
                      onClick={handleSaveDeferredSignature}
                    >
                      Enregistrer la signature différée
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setSelectedVisit(null)}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
