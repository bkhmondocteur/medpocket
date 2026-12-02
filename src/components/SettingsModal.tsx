import React, { useRef, useState } from 'react';
import { Download, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import { AppStateData } from '../services/db';
import { DelegateProfile } from '../types';

interface SettingsModalProps {
  profile: DelegateProfile;
  fullData: AppStateData;
  onClose: () => void;
  onSaveProfile: (profile: DelegateProfile) => Promise<void>;
  onResetDemo: () => Promise<void>;
  onClearAll: () => Promise<void>;
  onRestoreBackup: (data: AppStateData) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  profile,
  fullData,
  onClose,
  onSaveProfile,
  onResetDemo,
  onClearAll,
  onRestoreBackup,
}) => {
  const backupFileRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState<DelegateProfile>({ ...profile });
  const [confirmMode, setConfirmMode] = useState<'none' | 'demo' | 'clear'>('none');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveProfile(form);
    onClose();
  };

  const handleDownloadJsonBackup = () => {
    const blob = new Blob([JSON.stringify(fullData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MedPocket_Sauvegarde_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreJsonBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AppStateData;
      if (!Array.isArray(parsed.catalog) || !Array.isArray(parsed.batches)) {
        throw new Error('Format de sauvegarde invalide.');
      }
      await onRestoreBackup(parsed);
      onClose();
    } catch {
      alert('Impossible de restaurer ce fichier de sauvegarde JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Paramètres & Données MedPocket</h3>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ color: '#fff' }}
            onClick={onClose}
          >
            Fermer
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div className="modal-body">
            <div style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '0.92rem' }}>
              Profil du délégué médical (affiché dans les rapports PDF)
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Nom complet du délégué</label>
                <input
                  className="input"
                  value={form.delegateName}
                  onChange={(e) => setForm({ ...form, delegateName: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Secteur / Zone Tunisie</label>
                <input
                  className="input"
                  value={form.sector}
                  onChange={(e) => setForm({ ...form, sector: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Téléphone</label>
                <input
                  className="input"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Seuil alerte stock critique (boîtes)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  className="input"
                  value={form.lowStockThreshold}
                  onChange={(e) =>
                    setForm({ ...form, lowStockThreshold: Math.max(1, Number(e.target.value) || 5) })
                  }
                />
              </div>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '4px 0' }} />

            <div style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '0.92rem' }}>
              Sauvegarde locale hors-ligne (JSON)
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleDownloadJsonBackup}
              >
                <Download size={14} /> Exporter sauvegarde JSON
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => backupFileRef.current?.click()}
              >
                <Upload size={14} /> Restaurer une sauvegarde
              </button>
              <input
                ref={backupFileRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={handleRestoreJsonBackup}
              />
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '4px 0' }} />

            <div style={{ fontWeight: 700, color: 'var(--coral)', fontSize: '0.92rem' }}>
              Données de démonstration & Réinitialisation
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setConfirmMode('demo')}
              >
                <RotateCcw size={14} /> Réinitialiser les données de démo
              </button>
              <button
                type="button"
                className="btn btn-coral btn-sm"
                onClick={() => setConfirmMode('clear')}
              >
                <Trash2 size={14} /> Vider les données de démo
              </button>
            </div>

            {confirmMode !== 'none' && (
              <div
                style={{
                  background: 'var(--coral-bg)',
                  border: '1px solid #FECDD3',
                  borderRadius: 10,
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--coral)' }}>
                  {confirmMode === 'demo'
                    ? 'Confirmer la restauration du jeu de données de démonstration tunisien ?'
                    : 'Confirmer la suppression complète du catalogue, des lots, des contacts et des visites ?'}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-coral btn-sm"
                    onClick={async () => {
                      if (confirmMode === 'demo') await onResetDemo();
                      else await onClearAll();
                      setConfirmMode('none');
                      onClose();
                    }}
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setConfirmMode('none')}
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Fermer
            </button>
            <button type="submit" className="btn btn-primary">
              <Save size={15} /> Enregistrer le profil
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
