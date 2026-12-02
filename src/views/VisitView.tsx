import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AlertBadge } from '../components/AlertBadge';
import { SignaturePad } from '../components/SignaturePad';
import { MEDICAL_SPECIALTIES, TUNISIA_GOVERNORATES } from '../constants/tunisia';
import {
  allocateFefo,
  formatDateFr,
  getBatchAlertLevel,
  getDistributableBatchesFefo,
  getDistributableStock,
  getRemainingDays,
} from '../services/fefo';
import {
  CatalogProduct,
  Contact,
  ContactCategory,
  ContactSubCategory,
  GpsCoordinates,
  StockBatch,
  VisitItem,
} from '../types';

interface VisitViewProps {
  catalog: CatalogProduct[];
  batches: StockBatch[];
  contacts: Contact[];
  preselectedContactId?: string | null;
  onQuickCreateContact: (data: Omit<Contact, 'id' | 'createdAt'>) => Promise<Contact>;
  onSubmitVisit: (payload: {
    contact: Contact;
    items: VisitItem[];
    signatureStatus: 'signed' | 'deferred';
    signatureDataUrl?: string;
    gpsCoords?: GpsCoordinates;
    notes?: string;
  }) => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface DraftCartLine {
  key: string;
  productId: string;
  batchId: string | 'AUTO_FEFO';
  quantity: number;
}

export const VisitView: React.FC<VisitViewProps> = ({
  catalog,
  batches,
  contacts,
  preselectedContactId,
  onQuickCreateContact,
  onSubmitVisit,
  onNotify,
}) => {
  const [contactSearch, setContactSearch] = useState('');
  const [selectedContactId, setSelectedContactId] = useState<string>(preselectedContactId ?? '');
  const [showQuickContact, setShowQuickContact] = useState(false);

  // Formulaire contact rapide
  const [qcCategory, setQcCategory] = useState<ContactCategory>('medecin');
  const [qcSubCategory, setQcSubCategory] = useState<ContactSubCategory>('Libre pratique');
  const [qcFullName, setQcFullName] = useState('');
  const [qcSpecialty, setQcSpecialty] = useState<string>('Médecine Générale');
  const [qcGovernorate, setQcGovernorate] = useState<string>('Tunis');
  const [qcCity, setQcCity] = useState('');
  const [qcPhone, setQcPhone] = useState('');

  // Sélection produit + lot FEFO
  const [productSearch, setProductSearch] = useState('');
  const [labFilter, setLabFilter] = useState('ALL');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState<string>('AUTO_FEFO');
  const [qtyInput, setQtyInput] = useState<number>(1);
  const [cartLines, setCartLines] = useState<DraftCartLine[]>([]);

  // Preuve de remise
  const [signatureDeferred, setSignatureDeferred] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | undefined>(undefined);
  const [gpsCoords, setGpsCoords] = useState<GpsCoordinates | undefined>(undefined);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) ?? null,
    [contacts, selectedContactId]
  );

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return contacts.slice(0, 8);
    return contacts
      .filter(
        (c) =>
          c.fullName.toLowerCase().includes(q) ||
          c.specialty.toLowerCase().includes(q) ||
          c.governorate.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [contacts, contactSearch]);

  const laboratories = useMemo(
    () => Array.from(new Set(catalog.map((p) => p.laboratory))).sort(),
    [catalog]
  );

  // Quantité déjà réservée dans le panier en cours
  const reservedByBatch = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cartLines) {
      if (line.batchId !== 'AUTO_FEFO') {
        map.set(line.batchId, (map.get(line.batchId) ?? 0) + line.quantity);
      } else {
        const prodBatches = batches
          .filter((b) => b.productId === line.productId)
          .map((b) => ({ ...b, quantity: Math.max(0, b.quantity - (map.get(b.id) ?? 0)) }));
        try {
          const allocs = allocateFefo(prodBatches, line.quantity);
          for (const a of allocs) {
            map.set(a.batch.id, (map.get(a.batch.id) ?? 0) + a.quantity);
          }
        } catch {
          // ignore
        }
      }
    }
    return map;
  }, [cartLines, batches]);

  const effectiveBatches = useMemo(
    () =>
      batches.map((b) => ({
        ...b,
        quantity: Math.max(0, b.quantity - (reservedByBatch.get(b.id) ?? 0)),
      })),
    [batches, reservedByBatch]
  );

  const availableProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return catalog
      .map((p) => {
        const pBatches = effectiveBatches.filter((b) => b.productId === p.id);
        const distributable = getDistributableStock(pBatches);
        const fefoBatches = getDistributableBatchesFefo(pBatches);
        return { product: p, distributable, fefoBatches };
      })
      .filter(({ product, distributable }) => {
        if (distributable <= 0) return false;
        if (labFilter !== 'ALL' && product.laboratory !== labFilter) return false;
        if (!q) return true;
        return (
          product.commercialName.toLowerCase().includes(q) ||
          product.dci.toLowerCase().includes(q) ||
          product.laboratory.toLowerCase().includes(q)
        );
      });
  }, [catalog, effectiveBatches, labFilter, productSearch]);

  const activeProductInfo = useMemo(
    () => availableProducts.find((item) => item.product.id === selectedProductId) ?? null,
    [availableProducts, selectedProductId]
  );

  const maxAllowedQty = useMemo(() => {
    if (!activeProductInfo) return 0;
    if (selectedBatchId === 'AUTO_FEFO') return activeProductInfo.distributable;
    const b = activeProductInfo.fefoBatches.find((x) => x.id === selectedBatchId);
    return b ? b.quantity : 0;
  }, [activeProductInfo, selectedBatchId]);

  const handleSaveQuickContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qcFullName.trim()) {
      onNotify('Veuillez saisir le nom du praticien ou pharmacien.', 'error');
      return;
    }
    const created = await onQuickCreateContact({
      category: qcCategory,
      subCategory: qcSubCategory,
      title: qcCategory === 'pharmacien' ? 'Ph.' : 'Dr.',
      fullName: qcFullName.trim(),
      specialty: qcSpecialty,
      governorate: qcGovernorate,
      city: qcCity.trim(),
      address: '',
      phone: qcPhone.trim(),
    });
    setSelectedContactId(created.id);
    setShowQuickContact(false);
    setQcFullName('');
    setQcCity('');
    setQcPhone('');
    onNotify(`${created.title} ${created.fullName} ajouté(e) et sélectionné(e).`, 'success');
  };

  const handleAddProductToCart = () => {
    if (!activeProductInfo) {
      onNotify('Sélectionnez d’abord un produit en stock.', 'error');
      return;
    }
    if (qtyInput <= 0 || qtyInput > maxAllowedQty) {
      onNotify(`Quantité invalide (max disponible : ${maxAllowedQty}).`, 'error');
      return;
    }
    setCartLines((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${Math.random()}`,
        productId: activeProductInfo.product.id,
        batchId: selectedBatchId,
        quantity: qtyInput,
      },
    ]);
    setSelectedProductId('');
    setSelectedBatchId('AUTO_FEFO');
    setQtyInput(1);
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      onNotify('Géolocalisation non supportée par ce navigateur.', 'error');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        setGpsLoading(false);
        onNotify('Position GPS capturée.', 'success');
      },
      () => {
        setGpsLoading(false);
        onNotify('Impossible d’obtenir la position GPS (permission ou signal).', 'error');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Résoudre les lignes du panier vers les vrais lots FEFO pour l'aperçu & validation
  const resolvedItems = useMemo(() => {
    const workingBatches = batches.map((b) => ({ ...b }));
    const items: VisitItem[] = [];
    const prodMap = new Map(catalog.map((p) => [p.id, p]));

    for (const line of cartLines) {
      const prod = prodMap.get(line.productId);
      if (!prod) continue;
      if (line.batchId === 'AUTO_FEFO') {
        const prodBatches = workingBatches.filter((b) => b.productId === prod.id);
        const allocs = allocateFefo(prodBatches, line.quantity);
        for (const a of allocs) {
          a.batch.quantity -= a.quantity;
          items.push({
            productId: prod.id,
            productNameSnapshot: prod.commercialName,
            laboratorySnapshot: prod.laboratory,
            dciSnapshot: prod.dci,
            presentationSnapshot: prod.presentation,
            batchId: a.batch.id,
            batchNumberSnapshot: a.batch.batchNumber,
            expiryDateSnapshot: a.batch.expiryDate,
            quantity: a.quantity,
          });
        }
      } else {
        const batch = workingBatches.find((b) => b.id === line.batchId);
        if (batch && batch.quantity >= line.quantity && getBatchAlertLevel(batch) !== 'expired') {
          batch.quantity -= line.quantity;
          items.push({
            productId: prod.id,
            productNameSnapshot: prod.commercialName,
            laboratorySnapshot: prod.laboratory,
            dciSnapshot: prod.dci,
            presentationSnapshot: prod.presentation,
            batchId: batch.id,
            batchNumberSnapshot: batch.batchNumber,
            expiryDateSnapshot: batch.expiryDate,
            quantity: line.quantity,
          });
        }
      }
    }
    return items;
  }, [cartLines, batches, catalog]);

  const handleValidateVisit = async () => {
    if (!selectedContact) {
      onNotify('Veuillez sélectionner un médecin ou pharmacien.', 'error');
      return;
    }
    if (resolvedItems.length === 0) {
      onNotify('Ajoutez au moins un échantillon à remettre.', 'error');
      return;
    }
    if (!signatureDeferred && !signatureDataUrl) {
      onNotify(
        'Veuillez recueillir la signature ou cocher "Cachet / Signature différée".',
        'error'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitVisit({
        contact: selectedContact,
        items: resolvedItems,
        signatureStatus: signatureDeferred ? 'deferred' : 'signed',
        signatureDataUrl: signatureDeferred ? undefined : signatureDataUrl,
        gpsCoords,
        notes: notes.trim() || undefined,
      });

      setCartLines([]);
      setSignatureDataUrl(undefined);
      setSignatureDeferred(false);
      setGpsCoords(undefined);
      setNotes('');
      setSelectedContactId('');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Nouvelle Visite & Remise (&lt; 30 sec)</h2>
          <p className="page-subtitle">
            Sélection FEFO automatique, contrôle strict du stock et preuve électronique tactile
          </p>
        </div>
      </div>

      <div className="grid-2">
        {/* Colonne gauche : Étape 1 (Praticien) & Étape 2 (Produits FEFO) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* ÉTAPE 1 : CONTACT */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <Users size={18} color="var(--navy)" />
                1. Praticien ou Pharmacien visité
              </h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowQuickContact((v) => !v)}
              >
                <UserPlus size={14} />
                {showQuickContact ? 'Fermer' : 'Nouveau rapide'}
              </button>
            </div>

            {showQuickContact && (
              <form
                onSubmit={handleSaveQuickContact}
                style={{
                  background: '#F8FAFC',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 12,
                  marginBottom: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div className="grid-2" style={{ gap: 8 }}>
                  <div className="form-group">
                    <label className="form-label">Catégorie</label>
                    <select
                      className="select"
                      value={qcCategory}
                      onChange={(e) => {
                        const cat = e.target.value as ContactCategory;
                        setQcCategory(cat);
                        setQcSubCategory(cat === 'pharmacien' ? 'Officine' : 'Libre pratique');
                        if (cat === 'pharmacien') setQcSpecialty('Pharmacie d’Officine');
                      }}
                    >
                      <option value="medecin">Médecin</option>
                      <option value="pharmacien">Pharmacien</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Exercice</label>
                    <select
                      className="select"
                      value={qcSubCategory}
                      onChange={(e) => setQcSubCategory(e.target.value as ContactSubCategory)}
                    >
                      {qcCategory === 'medecin' ? (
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
                <div className="form-group">
                  <label className="form-label">Nom complet *</label>
                  <input
                    className="input"
                    placeholder="Ex: Mouna Ben Amor"
                    value={qcFullName}
                    onChange={(e) => setQcFullName(e.target.value)}
                    required
                  />
                </div>
                <div className="grid-2" style={{ gap: 8 }}>
                  <div className="form-group">
                    <label className="form-label">Spécialité</label>
                    <select
                      className="select"
                      value={qcSpecialty}
                      onChange={(e) => setQcSpecialty(e.target.value)}
                    >
                      {MEDICAL_SPECIALTIES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Gouvernorat</label>
                    <select
                      className="select"
                      value={qcGovernorate}
                      onChange={(e) => setQcGovernorate(e.target.value)}
                    >
                      {TUNISIA_GOVERNORATES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid-2" style={{ gap: 8 }}>
                  <input
                    className="input"
                    placeholder="Ville / Délégation"
                    value={qcCity}
                    onChange={(e) => setQcCity(e.target.value)}
                  />
                  <input
                    className="input"
                    placeholder="Téléphone"
                    value={qcPhone}
                    onChange={(e) => setQcPhone(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-sm">
                  Créer et sélectionner
                </button>
              </form>
            )}

            {selectedContact ? (
              <div
                style={{
                  background: 'var(--gold-soft)',
                  border: '1.5px solid var(--gold)',
                  borderRadius: 10,
                  padding: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, color: 'var(--navy)' }}>
                    {selectedContact.title} {selectedContact.fullName}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {selectedContact.category === 'pharmacien' ? 'Pharmacien' : 'Médecin'} (
                    {selectedContact.subCategory}) • {selectedContact.specialty}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--navy)' }}>
                    {selectedContact.governorate}
                    {selectedContact.city ? ` — ${selectedContact.city}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setSelectedContactId('')}
                >
                  Changer
                </button>
              </div>
            ) : (
              <div>
                <div className="search-bar" style={{ marginBottom: 10 }}>
                  <Search size={16} />
                  <input
                    className="input"
                    placeholder="Rechercher médecin, pharmacien, gouvernorat..."
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                  {filteredContacts.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedContactId(c.id)}
                      style={{
                        textAlign: 'left',
                        padding: '9px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: '#fff',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--navy)' }}>
                          {c.title} {c.fullName}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {c.specialty} • {c.governorate}
                        </div>
                      </div>
                      <span className={`badge ${c.category === 'pharmacien' ? 'badge-gold' : 'badge-navy'}`}>
                        {c.category === 'pharmacien' ? 'Pharmacien' : 'Médecin'}
                      </span>
                    </button>
                  ))}
                  {filteredContacts.length === 0 && (
                    <div className="empty-state" style={{ padding: 12 }}>
                      <p>Aucun contact trouvé. Utilisez "Nouveau rapide".</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ÉTAPE 2 : ÉCHANTILLONS FEFO */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">2. Échantillons à remettre (FEFO)</h3>
              <select
                className="select"
                style={{ width: 'auto', minWidth: 140 }}
                value={labFilter}
                onChange={(e) => setLabFilter(e.target.value)}
              >
                <option value="ALL">Tous labos</option>
                {laboratories.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div className="search-bar" style={{ marginBottom: 10 }}>
              <Search size={16} />
              <input
                className="input"
                placeholder="Filtrer médicament, DCI..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 10 }}>
              <label className="form-label">Produit disponible en stock</label>
              <select
                className="select"
                value={selectedProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  setSelectedBatchId('AUTO_FEFO');
                  setQtyInput(1);
                }}
              >
                <option value="">-- Sélectionner un échantillon --</option>
                {availableProducts.map(({ product, distributable, fefoBatches }) => {
                  const firstBatch = fefoBatches[0];
                  return (
                    <option key={product.id} value={product.id}>
                      [{product.laboratory}] {product.commercialName} ({product.dci}) — {distributable} disp.
                      {firstBatch ? ` • FEFO: ${formatDateFr(firstBatch.expiryDate)}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            {activeProductInfo && (
              <div
                style={{
                  background: '#F8FAFC',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 12,
                  marginBottom: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div className="form-group">
                  <label className="form-label">Lot (FEFO prioritaire par défaut)</label>
                  <select
                    className="select"
                    value={selectedBatchId}
                    onChange={(e) => {
                      setSelectedBatchId(e.target.value);
                      setQtyInput(1);
                    }}
                  >
                    <option value="AUTO_FEFO">
                      Auto FEFO — Lot le plus proche ({activeProductInfo.fefoBatches[0]?.batchNumber}, exp{' '}
                      {formatDateFr(activeProductInfo.fefoBatches[0]?.expiryDate)})
                    </option>
                    {activeProductInfo.fefoBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        Lot {b.batchNumber} • Exp {formatDateFr(b.expiryDate)} • {b.quantity} en stock
                      </option>
                    ))}
                  </select>
                </div>

                {activeProductInfo.fefoBatches[0] && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <AlertBadge
                      level={getBatchAlertLevel(activeProductInfo.fefoBatches[0])}
                      remainingDays={getRemainingDays(activeProductInfo.fefoBatches[0].expiryDate)}
                    />
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      Max distribuable : <strong>{maxAllowedQty}</strong> boîte(s)
                    </span>
                  </div>
                )}

                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                  <div className="form-group" style={{ width: 120 }}>
                    <label className="form-label">Quantité</label>
                    <input
                      type="number"
                      min={1}
                      max={maxAllowedQty}
                      className="input"
                      value={qtyInput}
                      onChange={(e) =>
                        setQtyInput(Math.max(1, Math.min(maxAllowedQty, Number(e.target.value) || 1)))
                      }
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    onClick={handleAddProductToCart}
                  >
                    <Plus size={16} /> Ajouter à la remise
                  </button>
                </div>
              </div>
            )}

            {/* Panier des remises */}
            {resolvedItems.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy)' }}>
                  Échantillons prêts à remettre ({resolvedItems.reduce((s, i) => s + i.quantity, 0)}{' '}
                  unités) :
                </div>
                {cartLines.map((line) => {
                  const prod = catalog.find((p) => p.id === line.productId);
                  return (
                    <div
                      key={line.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: '#fff',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--navy)' }}>
                          {prod?.commercialName} × {line.quantity}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {prod?.laboratory} •{' '}
                          {line.batchId === 'AUTO_FEFO'
                            ? 'Allocation FEFO automatique'
                            : `Lot ${batches.find((b) => b.id === line.batchId)?.batchNumber}`}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          setCartLines((prev) => prev.filter((item) => item.key !== line.key))
                        }
                        title="Retirer"
                      >
                        <Trash2 size={15} color="var(--coral)" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Colonne droite : Étape 3 (Preuve électronique, GPS, Notes & Validation) */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card-header" style={{ marginBottom: 4 }}>
            <h3 className="card-title">3. Preuve de remise & Validation</h3>
            <span className="badge badge-gold">Horodatage auto</span>
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '9px 12px',
              borderRadius: 8,
              background: '#F8FAFC',
              border: '1px solid var(--border)',
              cursor: 'pointer',
              fontSize: '0.86rem',
              fontWeight: 600,
              color: 'var(--navy)',
            }}
          >
            <input
              type="checkbox"
              checked={signatureDeferred}
              onChange={(e) => setSignatureDeferred(e.target.checked)}
            />
            Cachet / Signature différée (praticien indisponible)
          </label>

          <SignaturePad
            value={signatureDataUrl}
            disabled={signatureDeferred}
            onChange={setSignatureDataUrl}
          />

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 8,
              background: '#F8FAFC',
              border: '1px solid var(--border)',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              <strong style={{ color: 'var(--navy)' }}>Géolocalisation (optionnelle) :</strong>{' '}
              {gpsCoords
                ? `${gpsCoords.lat.toFixed(5)}, ${gpsCoords.lng.toFixed(5)} (±${gpsCoords.accuracy}m)`
                : 'Non capturée'}
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleCaptureGps}
              disabled={gpsLoading}
            >
              <MapPin size={14} />
              {gpsLoading ? 'Localisation...' : gpsCoords ? 'Actualiser GPS' : 'Capturer GPS'}
            </button>
          </div>

          <div className="form-group">
            <label className="form-label">Notes de visite / Feedback praticien</label>
            <textarea
              className="textarea"
              rows={3}
              placeholder="Ex: Demande fiches posologiques, bon accueil sur la gamme cardiologie..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <button
            type="button"
            className="btn btn-emerald btn-lg"
            style={{ marginTop: 'auto' }}
            disabled={isSubmitting || !selectedContact || resolvedItems.length === 0}
            onClick={handleValidateVisit}
          >
            <CheckCircle2 size={20} />
            {isSubmitting ? 'Enregistrement...' : 'Valider la remise & Décrémenter le stock'}
          </button>
        </div>
      </div>
    </div>
  );
};
