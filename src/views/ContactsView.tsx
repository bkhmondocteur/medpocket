import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  MapPin,
  Phone,
  Plus,
  Search,
  Stethoscope,
  Trash2,
  Upload,
} from 'lucide-react';
import { MEDICAL_SPECIALTIES, TUNISIA_GOVERNORATES } from '../constants/tunisia';
import {
  downloadContactsTemplate,
  parseContactsSpreadsheet,
  parseSpreadsheetFile,
} from '../services/excelService';
import { Contact, ContactCategory, ContactSubCategory } from '../types';

interface ContactsViewProps {
  contacts: Contact[];
  onAddContact: (data: Omit<Contact, 'id' | 'createdAt'>) => Promise<Contact>;
  onBulkAddContacts: (items: Array<Omit<Contact, 'id' | 'createdAt'>>) => Promise<number>;
  onDeleteContact: (id: string) => Promise<void>;
  onStartVisitForContact: (contactId: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  contacts,
  onAddContact,
  onBulkAddContacts,
  onDeleteContact,
  onStartVisitForContact,
  onNotify,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ContactCategory>('ALL');
  const [govFilter, setGovFilter] = useState('ALL');

  const [showModal, setShowModal] = useState(false);
  const [category, setCategory] = useState<ContactCategory>('medecin');
  const [subCategory, setSubCategory] = useState<ContactSubCategory>('Libre pratique');
  const [fullName, setFullName] = useState('');
  const [specialty, setSpecialty] = useState<string>('Médecine Générale');
  const [governorate, setGovernorate] = useState<string>('Tunis');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [cnamCode, setCnamCode] = useState('');

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false;
      if (govFilter !== 'ALL' && c.governorate !== govFilter) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.specialty.toLowerCase().includes(q) ||
        c.governorate.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        (c.cnamCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [contacts, categoryFilter, govFilter, search]);

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    await onAddContact({
      category,
      subCategory,
      title: category === 'pharmacien' ? 'Ph.' : 'Dr.',
      fullName: fullName.trim(),
      specialty,
      governorate,
      city: city.trim(),
      address: address.trim(),
      phone: phone.trim(),
      cnamCode: cnamCode.trim() || undefined,
    });
    setFullName('');
    setCity('');
    setAddress('');
    setPhone('');
    setCnamCode('');
    setShowModal(false);
  };

  const handleImportContactsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseSpreadsheetFile(file);
      const mapped = parseContactsSpreadsheet(parsed.rows).filter((r) => r.valid);
      if (mapped.length === 0) {
        onNotify('Aucun contact valide trouvé dans le fichier.', 'error');
        return;
      }
      const added = await onBulkAddContacts(
        mapped.map(({ valid: _v, ...rest }) => rest)
      );
      onNotify(`${added} contact(s) importé(s) avec succès.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur import contacts.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Annuaire Praticiens & Pharmaciens</h2>
          <p className="page-subtitle">
            Base terrain Tunisie (24 gouvernorats) • Médecins Libre pratique / Hospitaliers & Pharmaciens
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={downloadContactsTemplate}>
            <Download size={16} /> Modèle Excel
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={16} /> Importer Excel
          </button>
          <button type="button" className="btn btn-gold" onClick={() => setShowModal(true)}>
            <Plus size={16} /> Nouveau contact
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            style={{ display: 'none' }}
            onChange={handleImportContactsFile}
          />
        </div>
      </div>

      {/* Filtres */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="filter-row">
          <div className="search-bar">
            <Search size={16} />
            <input
              className="input"
              placeholder="Rechercher nom, spécialité, ville, code CNAM..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select"
            style={{ width: 'auto', minWidth: 180 }}
            value={govFilter}
            onChange={(e) => setGovFilter(e.target.value)}
          >
            <option value="ALL">Tous les 24 gouvernorats</option>
            {TUNISIA_GOVERNORATES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div className="chip-row">
          <button
            type="button"
            className={`chip ${categoryFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setCategoryFilter('ALL')}
          >
            Tous ({contacts.length})
          </button>
          <button
            type="button"
            className={`chip ${categoryFilter === 'medecin' ? 'active' : ''}`}
            onClick={() => setCategoryFilter('medecin')}
          >
            Médecins ({contacts.filter((c) => c.category === 'medecin').length})
          </button>
          <button
            type="button"
            className={`chip ${categoryFilter === 'pharmacien' ? 'active' : ''}`}
            onClick={() => setCategoryFilter('pharmacien')}
          >
            Pharmaciens ({contacts.filter((c) => c.category === 'pharmacien').length})
          </button>
        </div>
      </div>

      {/* Cartes contacts */}
      {filteredContacts.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <p>Aucun praticien ou pharmacien ne correspond à votre recherche.</p>
          </div>
        </div>
      ) : (
        <div className="grid-2">
          {filteredContacts.map((c) => (
            <div key={c.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--navy)' }}>
                    {c.title} {c.fullName}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
                    <Stethoscope size={13} />
                    {c.specialty} • {c.subCategory}
                  </div>
                </div>
                <span className={`badge ${c.category === 'pharmacien' ? 'badge-gold' : 'badge-navy'}`}>
                  {c.category === 'pharmacien' ? 'Pharmacien' : 'Médecin'}
                </span>
              </div>

              <div style={{ fontSize: '0.82rem', color: 'var(--text)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={13} color="var(--gold-dark)" />
                  <strong>{c.governorate}</strong>
                  {c.city ? ` — ${c.city}` : ''}
                  {c.address ? ` (${c.address})` : ''}
                </span>
                {c.phone && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Phone size={13} color="var(--navy)" /> {c.phone}
                  </span>
                )}
                {c.cnamCode && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    CNAM / Matricule : <strong>{c.cnamCode}</strong>
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onStartVisitForContact(c.id)}
                >
                  Enregistrer une visite
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onDeleteContact(c.id)}
                  title="Supprimer"
                >
                  <Trash2 size={14} color="var(--coral)" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal ajout contact */}
      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Nouveau Praticien / Pharmacien</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: '#fff' }}
                onClick={() => setShowModal(false)}
              >
                Fermer
              </button>
            </div>
            <form onSubmit={handleSaveContact}>
              <div className="modal-body">
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Catégorie *</label>
                    <select
                      className="select"
                      value={category}
                      onChange={(e) => {
                        const cat = e.target.value as ContactCategory;
                        setCategory(cat);
                        setSubCategory(cat === 'pharmacien' ? 'Officine' : 'Libre pratique');
                        if (cat === 'pharmacien') setSpecialty('Pharmacie d’Officine');
                      }}
                    >
                      <option value="medecin">Médecin</option>
                      <option value="pharmacien">Pharmacien</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Type d’exercice *</label>
                    <select
                      className="select"
                      value={subCategory}
                      onChange={(e) => setSubCategory(e.target.value as ContactSubCategory)}
                    >
                      {category === 'medecin' ? (
                        <>
                          <option value="Libre pratique">Libre pratique</option>
                          <option value="Hospitalier">Hospitalier</option>
                        </>
                      ) : (
                        <>
                          <option value="Officine">Officine</option>
                          <option value="Hospitalier">Hospitalier</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>

                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Nom complet *</label>
                    <input
                      className="input"
                      placeholder="Ex: Nadia Bouazizi"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Spécialité *</label>
                    <select
                      className="select"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                    >
                      {MEDICAL_SPECIALTIES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Gouvernorat *</label>
                    <select
                      className="select"
                      value={governorate}
                      onChange={(e) => setGovernorate(e.target.value)}
                    >
                      {TUNISIA_GOVERNORATES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Ville / Délégation</label>
                    <input
                      className="input"
                      placeholder="Ex: La Marsa"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Adresse</label>
                  <input
                    className="input"
                    placeholder="Rue, avenue, immeuble médical..."
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>

                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Téléphone</label>
                    <input
                      className="input"
                      placeholder="+216 ..."
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Code CNAM / Matricule (optionnel)</label>
                    <input
                      className="input"
                      placeholder="Ex: TN-MED-..."
                      value={cnamCode}
                      onChange={(e) => setCnamCode(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowModal(false)}
                >
                  Annuler
                </button>
                <button type="submit" className="btn btn-primary">
                  Enregistrer le contact
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
