import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { GALENIC_FORMS } from '../constants/tunisia';
import {
  autoMapCatalogColumns,
  CatalogColumnMapping,
  downloadCatalogTemplate,
  ParsedCatalogRow,
  parseSpreadsheetFile,
  RawSpreadsheetData,
  validateCatalogRows,
} from '../services/excelService';
import { CatalogProduct } from '../types';

interface CatalogViewProps {
  catalog: CatalogProduct[];
  onImportProducts: (
    rows: ParsedCatalogRow[],
    duplicateStrategy: 'skip' | 'update'
  ) => Promise<void>;
  onAddSingleProduct: (
    data: Omit<CatalogProduct, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  catalog,
  onImportProducts,
  onAddSingleProduct,
  onDeleteProduct,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [labFilter, setLabFilter] = useState('ALL');

  // État d'importation Excel
  const [rawImport, setRawImport] = useState<RawSpreadsheetData | null>(null);
  const [mapping, setMapping] = useState<CatalogColumnMapping>({
    laboratory: '',
    commercialName: '',
    dci: '',
    form: '',
    presentation: '',
    ammNumber: '',
  });
  const [defaultLab, setDefaultLab] = useState('');
  const [duplicateStrategy, setDuplicateStrategy] = useState<'skip' | 'update'>('skip');

  // Modal ajout manuel
  const [showAddModal, setShowAddModal] = useState(false);
  const [manualLab, setManualLab] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualDci, setManualDci] = useState('');
  const [manualForm, setManualForm] = useState<string>(GALENIC_FORMS[0]);
  const [manualPresentation, setManualPresentation] = useState('');
  const [manualAmm, setManualAmm] = useState('');

  const laboratories = useMemo(
    () => Array.from(new Set(catalog.map((p) => p.laboratory))).sort(),
    [catalog]
  );

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((p) => {
      if (labFilter !== 'ALL' && p.laboratory !== labFilter) return false;
      if (!q) return true;
      return (
        p.commercialName.toLowerCase().includes(q) ||
        p.dci.toLowerCase().includes(q) ||
        p.laboratory.toLowerCase().includes(q) ||
        (p.ammNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [catalog, labFilter, search]);

  const parsedPreview = useMemo(() => {
    if (!rawImport) return [];
    return validateCatalogRows(rawImport.rows, mapping, defaultLab, catalog);
  }, [rawImport, mapping, defaultLab, catalog]);

  const previewStats = useMemo(() => {
    let valid = 0;
    let duplicate = 0;
    let error = 0;
    for (const r of parsedPreview) {
      if (r.status === 'valid') valid++;
      else if (r.status === 'duplicate') duplicate++;
      else error++;
    }
    return { valid, duplicate, error };
  }, [parsedPreview]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await parseSpreadsheetFile(file);
      if (data.rows.length === 0) {
        onNotify('Le fichier sélectionné est vide.', 'error');
        return;
      }
      setRawImport(data);
      setMapping(autoMapCatalogColumns(data.headers));
      onNotify(`Fichier "${file.name}" chargé (${data.rows.length} ligne(s)).`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur lecture Excel.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    const toProcess = parsedPreview.filter(
      (r) => r.status === 'valid' || (duplicateStrategy === 'update' && r.status === 'duplicate')
    );
    if (toProcess.length === 0) {
      onNotify('Aucune ligne valide à importer.', 'error');
      return;
    }
    await onImportProducts(parsedPreview, duplicateStrategy);
    setRawImport(null);
    setDefaultLab('');
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualLab.trim() || !manualName.trim() || !manualDci.trim() || !manualPresentation.trim()) {
      return;
    }
    await onAddSingleProduct({
      laboratory: manualLab.trim().toUpperCase(),
      commercialName: manualName.trim(),
      dci: manualDci.trim(),
      form: manualForm,
      presentation: manualPresentation.trim(),
      ammNumber: manualAmm.trim() || undefined,
    });
    setManualLab('');
    setManualName('');
    setManualDci('');
    setManualPresentation('');
    setManualAmm('');
    setShowAddModal(false);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Catalogues Laboratoires (Excel)</h2>
          <p className="page-subtitle">
            Import multi-laboratoires (.xlsx / .csv), mappage intelligent & détection anti-doublons AMM
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={downloadCatalogTemplate}>
            <Download size={16} /> Télécharger le modèle Excel
          </button>
          <button
            type="button"
            className="btn btn-gold"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={16} /> Importer Excel / CSV
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowAddModal(true)}
          >
            <Plus size={16} /> Ajouter un produit
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
        </div>
      </div>

      {/* Assistant d'aperçu & validation avant enregistrement */}
      {rawImport && (
        <div className="card" style={{ marginBottom: 18, border: '2px solid var(--gold)' }}>
          <div className="card-header">
            <h3 className="card-title">
              <FileSpreadsheet size={18} color="var(--gold-dark)" />
              Aperçu & Validation d’import : {rawImport.fileName}
            </h3>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setRawImport(null)}
            >
              Annuler l’import
            </button>
          </div>

          <div className="grid-3" style={{ marginBottom: 14 }}>
            <div className="form-group">
              <label className="form-label">Laboratoire par défaut (si colonne absente)</label>
              <input
                className="input"
                placeholder="Ex: SAIPH, TERIAK, MEDIS..."
                value={defaultLab}
                onChange={(e) => setDefaultLab(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Gestion des doublons</label>
              <select
                className="select"
                value={duplicateStrategy}
                onChange={(e) => setDuplicateStrategy(e.target.value as 'skip' | 'update')}
              >
                <option value="skip">Ignorer les doublons existants</option>
                <option value="update">Mettre à jour les fiches existantes</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Résumé de détection</label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 6 }}>
                <span className="badge badge-valid">{previewStats.valid} Valide(s)</span>
                <span className="badge badge-warning">{previewStats.duplicate} Doublon(s)</span>
                <span className="badge badge-expired">{previewStats.error} Anomalie(s)</span>
              </div>
            </div>
          </div>

          {/* Mappage des colonnes */}
          <div
            style={{
              background: '#F8FAFC',
              padding: 12,
              borderRadius: 10,
              border: '1px solid var(--border)',
              marginBottom: 14,
            }}
          >
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--navy)', marginBottom: 8 }}>
              Mappage automatique des colonnes (ajustable) :
            </div>
            <div className="grid-3">
              {(
                [
                  ['laboratory', 'Laboratoire'],
                  ['commercialName', 'Nom du médicament *'],
                  ['dci', 'DCI *'],
                  ['form', 'Forme galénique *'],
                  ['presentation', 'Présentation *'],
                  ['ammNumber', 'Numéro AMM'],
                ] as const
              ).map(([field, label]) => (
                <div key={field} className="form-group">
                  <label className="form-label" style={{ fontSize: '0.74rem' }}>
                    {label}
                  </label>
                  <select
                    className="select"
                    value={mapping[field]}
                    onChange={(e) =>
                      setMapping((prev) => ({ ...prev, [field]: e.target.value }))
                    }
                  >
                    <option value="">-- Non mappée --</option>
                    {rawImport.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          {/* Tableau aperçu */}
          <div className="table-wrap" style={{ maxHeight: 320, overflowY: 'auto', marginBottom: 14 }}>
            <table>
              <thead>
                <tr>
                  <th>Ligne</th>
                  <th>Statut</th>
                  <th>Laboratoire</th>
                  <th>Nom du médicament</th>
                  <th>DCI</th>
                  <th>Forme</th>
                  <th>Présentation</th>
                  <th>AMM</th>
                </tr>
              </thead>
              <tbody>
                {parsedPreview.map((row) => (
                  <tr key={row.rowIndex}>
                    <td>{row.rowIndex}</td>
                    <td>
                      {row.status === 'valid' && (
                        <span className="badge badge-valid">
                          <CheckCircle2 size={12} /> Valide
                        </span>
                      )}
                      {row.status === 'duplicate' && (
                        <span className="badge badge-warning" title={row.duplicateReason}>
                          Doublon
                        </span>
                      )}
                      {row.status === 'error' && (
                        <span className="badge badge-expired" title={row.errors.join(', ')}>
                          <AlertCircle size={12} /> {row.errors[0]}
                        </span>
                      )}
                    </td>
                    <td>{row.laboratory || '—'}</td>
                    <td style={{ fontWeight: 700 }}>{row.commercialName || '—'}</td>
                    <td>{row.dci || '—'}</td>
                    <td>{row.form || '—'}</td>
                    <td>{row.presentation || '—'}</td>
                    <td>{row.ammNumber || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setRawImport(null)}
            >
              Annuler
            </button>
            <button
              type="button"
              className="btn btn-emerald"
              onClick={handleConfirmImport}
              disabled={
                previewStats.valid === 0 &&
                !(duplicateStrategy === 'update' && previewStats.duplicate > 0)
              }
            >
              Enregistrer {previewStats.valid + (duplicateStrategy === 'update' ? previewStats.duplicate : 0)}{' '}
              référence(s)
            </button>
          </div>
        </div>
      )}

      {/* Liste du catalogue */}
      <div className="card">
        <div className="filter-row">
          <div className="search-bar">
            <Search size={16} />
            <input
              className="input"
              placeholder="Rechercher nom commercial, DCI, laboratoire, N° AMM..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select"
            style={{ width: 'auto', minWidth: 180 }}
            value={labFilter}
            onChange={(e) => setLabFilter(e.target.value)}
          >
            <option value="ALL">Tous laboratoires ({laboratories.length})</option>
            {laboratories.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        {filteredCatalog.length === 0 ? (
          <div className="empty-state">
            <p>Aucun médicament dans le catalogue pour ce filtre.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Laboratoire</th>
                  <th>Nom du médicament</th>
                  <th>DCI</th>
                  <th>Forme galénique</th>
                  <th>Présentation</th>
                  <th>N° AMM</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredCatalog.map((prod) => (
                  <tr key={prod.id}>
                    <td>
                      <span className="badge badge-navy">{prod.laboratory}</span>
                    </td>
                    <td style={{ fontWeight: 700, color: 'var(--navy)' }}>{prod.commercialName}</td>
                    <td>{prod.dci}</td>
                    <td>{prod.form}</td>
                    <td>{prod.presentation}</td>
                    <td>{prod.ammNumber || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => onDeleteProduct(prod.id)}
                        title="Supprimer du catalogue"
                      >
                        <Trash2 size={14} color="var(--coral)" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal ajout manuel produit */}
      {showAddModal && (
        <div className="modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Ajouter une référence au catalogue</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: '#fff' }}
                onClick={() => setShowAddModal(false)}
              >
                Fermer
              </button>
            </div>
            <form onSubmit={handleCreateManual}>
              <div className="modal-body">
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Laboratoire *</label>
                    <input
                      className="input"
                      placeholder="Ex: SAIPH"
                      value={manualLab}
                      onChange={(e) => setManualLab(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Numéro AMM (optionnel)</label>
                    <input
                      className="input"
                      placeholder="Ex: 9043121"
                      value={manualAmm}
                      onChange={(e) => setManualAmm(e.target.value)}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Nom du médicament *</label>
                  <input
                    className="input"
                    placeholder="Ex: SAIPHOXIL 1g"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">DCI *</label>
                  <input
                    className="input"
                    placeholder="Ex: Amoxicilline"
                    value={manualDci}
                    onChange={(e) => setManualDci(e.target.value)}
                    required
                  />
                </div>
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Forme galénique *</label>
                    <select
                      className="select"
                      value={manualForm}
                      onChange={(e) => setManualForm(e.target.value)}
                    >
                      {GALENIC_FORMS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Présentation *</label>
                    <input
                      className="input"
                      placeholder="Ex: Boîte de 14 comprimés"
                      value={manualPresentation}
                      onChange={(e) => setManualPresentation(e.target.value)}
                      required
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowAddModal(false)}
                >
                  Annuler
                </button>
                <button type="submit" className="btn btn-primary">
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
