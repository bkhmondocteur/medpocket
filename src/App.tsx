import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ClipboardPlus,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  Package,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { SettingsModal } from './components/SettingsModal';
import { DEFAULT_DELEGATE_PROFILE } from './data/demoData';
import {
  AppStateData,
  clearAllData,
  generateId,
  loadAppData,
  persistAppData,
  resetToDemoData,
} from './services/db';
import { ParsedCatalogRow } from './services/excelService';
import { getBatchAlertLevel } from './services/fefo';
import {
  ActiveTab,
  CatalogProduct,
  Contact,
  DelegateProfile,
  GpsCoordinates,
  StockBatch,
  StockMovement,
  VisitDelivery,
  VisitItem,
} from './types';
import { CatalogView } from './views/CatalogView';
import { ContactsView } from './views/ContactsView';
import { DashboardView } from './views/DashboardView';
import { ReportsView } from './views/ReportsView';
import { StockView } from './views/StockView';
import { VisitView } from './views/VisitView';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export function App() {
  const [data, setData] = useState<AppStateData>({
    catalog: [],
    batches: [],
    contacts: [],
    visits: [],
    movements: [],
    profile: DEFAULT_DELEGATE_PROFILE,
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [preselectedContactId, setPreselectedContactId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  // PWA & Réseau
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  useEffect(() => {
    loadAppData()
      .then((loaded) => {
        setData(loaded);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      notify('Connexion rétablie (En ligne).', 'success');
    };
    const onOffline = () => {
      setIsOnline(false);
      notify('Mode hors-ligne actif — toutes vos données restent sauvegardées localement.', 'info');
    };
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
      notify('MedPocket installé sur votre appareil.', 'success');
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [notify]);

  const updateAndPersist = useCallback(
    async (updater: (prev: AppStateData) => AppStateData) => {
      let nextSnapshot: AppStateData | null = null;
      setData((prev) => {
        nextSnapshot = updater(prev);
        return nextSnapshot;
      });
      if (nextSnapshot) {
        await persistAppData(nextSnapshot);
      }
    },
    []
  );

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  // Compteur d'alertes pour badge navigation Stock
  const alertCount = useMemo(
    () =>
      data.batches.filter(
        (b) => b.quantity > 0 && getBatchAlertLevel(b) !== 'valid'
      ).length,
    [data.batches]
  );

  // Actions métier
  const handleQuickCreateContact = async (
    contactData: Omit<Contact, 'id' | 'createdAt'>
  ): Promise<Contact> => {
    const created: Contact = {
      ...contactData,
      id: generateId('cnt'),
      createdAt: new Date().toISOString(),
    };
    await updateAndPersist((prev) => ({
      ...prev,
      contacts: [created, ...prev.contacts],
    }));
    return created;
  };

  const handleBulkAddContacts = async (
    items: Array<Omit<Contact, 'id' | 'createdAt'>>
  ): Promise<number> => {
    const now = new Date().toISOString();
    const newContacts: Contact[] = items.map((it) => ({
      ...it,
      id: generateId('cnt'),
      createdAt: now,
    }));
    await updateAndPersist((prev) => ({
      ...prev,
      contacts: [...newContacts, ...prev.contacts],
    }));
    return newContacts.length;
  };

  const handleDeleteContact = async (id: string) => {
    await updateAndPersist((prev) => ({
      ...prev,
      contacts: prev.contacts.filter((c) => c.id !== id),
    }));
    notify('Contact supprimé.', 'info');
  };

  const handleImportProducts = async (
    rows: ParsedCatalogRow[],
    duplicateStrategy: 'skip' | 'update'
  ) => {
    const now = new Date().toISOString();
    let addedCount = 0;
    let updatedCount = 0;

    await updateAndPersist((prev) => {
      const nextCatalog = [...prev.catalog];
      for (const row of rows) {
        if (row.status === 'error') continue;
        if (row.status === 'duplicate') {
          if (duplicateStrategy === 'update' && row.duplicateProductId) {
            const idx = nextCatalog.findIndex((p) => p.id === row.duplicateProductId);
            if (idx >= 0) {
              nextCatalog[idx] = {
                ...nextCatalog[idx],
                laboratory: row.laboratory,
                commercialName: row.commercialName,
                dci: row.dci,
                form: row.form,
                presentation: row.presentation,
                ammNumber: row.ammNumber || nextCatalog[idx].ammNumber,
                updatedAt: now,
              };
              updatedCount++;
            }
          }
          continue;
        }
        nextCatalog.unshift({
          id: generateId('prod'),
          laboratory: row.laboratory,
          commercialName: row.commercialName,
          dci: row.dci,
          form: row.form,
          presentation: row.presentation,
          ammNumber: row.ammNumber || undefined,
          createdAt: now,
          updatedAt: now,
        });
        addedCount++;
      }
      return { ...prev, catalog: nextCatalog };
    });

    notify(
      `Import terminé : ${addedCount} ajouté(s)${updatedCount > 0 ? `, ${updatedCount} mis à jour` : ''}.`,
      'success'
    );
  };

  const handleAddSingleProduct = async (
    prodData: Omit<CatalogProduct, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = new Date().toISOString();
    const created: CatalogProduct = {
      ...prodData,
      id: generateId('prod'),
      createdAt: now,
      updatedAt: now,
    };
    await updateAndPersist((prev) => ({
      ...prev,
      catalog: [created, ...prev.catalog],
    }));
    notify(`${created.commercialName} ajouté au catalogue.`, 'success');
  };

  const handleDeleteProduct = async (productId: string) => {
    await updateAndPersist((prev) => ({
      ...prev,
      catalog: prev.catalog.filter((p) => p.id !== productId),
      batches: prev.batches.filter((b) => b.productId !== productId),
    }));
    notify('Produit supprimé du catalogue.', 'info');
  };

  const handleAddBatch = async (payload: {
    productId: string;
    batchNumber: string;
    expiryDate: string;
    quantity: number;
    receivedDate: string;
  }) => {
    const prod = data.catalog.find((p) => p.id === payload.productId);
    if (!prod) return;
    const now = new Date().toISOString();
    const batch: StockBatch = {
      id: generateId('batch'),
      productId: payload.productId,
      batchNumber: payload.batchNumber,
      expiryDate: payload.expiryDate,
      quantity: payload.quantity,
      initialQuantity: payload.quantity,
      receivedDate: payload.receivedDate,
      createdAt: now,
    };
    const movement: StockMovement = {
      id: generateId('mov'),
      productId: prod.id,
      batchId: batch.id,
      type: 'ENTREE',
      quantity: payload.quantity,
      movementDate: `${payload.receivedDate}T09:00:00.000Z`,
      productNameSnapshot: prod.commercialName,
      laboratorySnapshot: prod.laboratory,
      batchNumberSnapshot: batch.batchNumber,
      note: `Réception dotation ${prod.laboratory}`,
    };

    await updateAndPersist((prev) => ({
      ...prev,
      batches: [...prev.batches, batch],
      movements: [movement, ...prev.movements],
    }));
    notify(`Lot ${batch.batchNumber} (+${batch.quantity}) enregistré.`, 'success');
  };

  const handleAddBoxesToBatch = async (batchId: string, delta: number) => {
    const batch = data.batches.find((b) => b.id === batchId);
    const prod = batch ? data.catalog.find((p) => p.id === batch.productId) : null;
    if (!batch || !prod) return;

    const movement: StockMovement = {
      id: generateId('mov'),
      productId: prod.id,
      batchId: batch.id,
      type: 'ENTREE',
      quantity: delta,
      movementDate: new Date().toISOString(),
      productNameSnapshot: prod.commercialName,
      laboratorySnapshot: prod.laboratory,
      batchNumberSnapshot: batch.batchNumber,
      note: 'Ajustement réception rapide',
    };

    await updateAndPersist((prev) => ({
      ...prev,
      batches: prev.batches.map((b) =>
        b.id === batchId
          ? { ...b, quantity: b.quantity + delta, initialQuantity: b.initialQuantity + delta }
          : b
      ),
      movements: [movement, ...prev.movements],
    }));
    notify(`+${delta} boîte(s) ajoutée(s) au lot ${batch.batchNumber}.`, 'success');
  };

  const handleScrapExpiredBatch = async (batchId: string) => {
    const batch = data.batches.find((b) => b.id === batchId);
    const prod = batch ? data.catalog.find((p) => p.id === batch.productId) : null;
    if (!batch || !prod || batch.quantity <= 0) return;

    const movement: StockMovement = {
      id: generateId('mov'),
      productId: prod.id,
      batchId: batch.id,
      type: 'REBUT',
      quantity: batch.quantity,
      movementDate: new Date().toISOString(),
      productNameSnapshot: prod.commercialName,
      laboratorySnapshot: prod.laboratory,
      batchNumberSnapshot: batch.batchNumber,
      note: 'Mise au rebut (Lot périmé)',
    };

    await updateAndPersist((prev) => ({
      ...prev,
      batches: prev.batches.map((b) => (b.id === batchId ? { ...b, quantity: 0 } : b)),
      movements: [movement, ...prev.movements],
    }));
    notify(`Lot périmé ${batch.batchNumber} mis au rebut.`, 'info');
  };

  const handleSubmitVisit = async (payload: {
    contact: Contact;
    items: VisitItem[];
    signatureStatus: 'signed' | 'deferred';
    signatureDataUrl?: string;
    gpsCoords?: GpsCoordinates;
    notes?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const visitId = generateId('vis');

    // Vérification atomique et décrémentation stricte du stock
    const deductionByBatch = new Map<string, number>();
    for (const item of payload.items) {
      deductionByBatch.set(
        item.batchId,
        (deductionByBatch.get(item.batchId) ?? 0) + item.quantity
      );
    }

    for (const [bId, qty] of deductionByBatch.entries()) {
      const batch = data.batches.find((b) => b.id === bId);
      if (!batch || batch.quantity < qty || getBatchAlertLevel(batch) === 'expired') {
        notify('Stock insuffisant ou lot périmé détecté. Vérifiez les lots.', 'error');
        return;
      }
    }

    const visit: VisitDelivery = {
      id: visitId,
      visitDate: nowIso,
      contactId: payload.contact.id,
      contactNameSnapshot: `${payload.contact.title} ${payload.contact.fullName}`,
      contactCategorySnapshot: payload.contact.category,
      contactSpecialtySnapshot: payload.contact.specialty,
      contactGovernorateSnapshot: payload.contact.governorate,
      items: payload.items,
      signatureStatus: payload.signatureStatus,
      signatureDataUrl: payload.signatureDataUrl,
      gpsCoords: payload.gpsCoords,
      notes: payload.notes,
      createdAt: nowIso,
    };

    const newMovements: StockMovement[] = payload.items.map((item) => ({
      id: generateId('mov'),
      productId: item.productId,
      batchId: item.batchId,
      type: 'SORTIE',
      quantity: item.quantity,
      movementDate: nowIso,
      visitId,
      contactId: payload.contact.id,
      contactNameSnapshot: visit.contactNameSnapshot,
      productNameSnapshot: item.productNameSnapshot,
      laboratorySnapshot: item.laboratorySnapshot,
      batchNumberSnapshot: item.batchNumberSnapshot,
      note:
        payload.signatureStatus === 'signed'
          ? 'Remise terrain (Signée)'
          : 'Remise terrain (Cachet / Différée)',
    }));

    await updateAndPersist((prev) => ({
      ...prev,
      batches: prev.batches.map((b) => {
        const deduct = deductionByBatch.get(b.id);
        return deduct ? { ...b, quantity: Math.max(0, b.quantity - deduct) } : b;
      }),
      visits: [visit, ...prev.visits],
      movements: [...newMovements, ...prev.movements],
    }));

    setPreselectedContactId(null);
    notify(
      `Remise validée pour ${visit.contactNameSnapshot} — Stock mis à jour.`,
      'success'
    );
    setActiveTab('dashboard');
  };

  const handleCompleteDeferredSignature = async (visitId: string, signatureDataUrl: string) => {
    await updateAndPersist((prev) => ({
      ...prev,
      visits: prev.visits.map((v) =>
        v.id === visitId
          ? { ...v, signatureStatus: 'signed', signatureDataUrl }
          : v
      ),
    }));
    notify('Signature enregistrée avec succès.', 'success');
  };

  const handleSaveProfile = async (profile: DelegateProfile) => {
    await updateAndPersist((prev) => ({ ...prev, profile }));
    notify('Profil du délégué enregistré.', 'success');
  };

  const handleResetDemo = async () => {
    const demo = await resetToDemoData();
    setData(demo);
    notify('Données de démonstration tunisiennes restaurées.', 'success');
  };

  const handleClearAll = async () => {
    const empty = await clearAllData(true, data.profile);
    setData(empty);
    notify('Toutes les données ont été vidées.', 'info');
  };

  const handleRestoreBackup = async (restored: AppStateData) => {
    await persistAppData(restored);
    setData(restored);
    notify('Sauvegarde restaurée avec succès.', 'success');
  };

  const navItems: Array<{ id: ActiveTab; label: string; shortLabel: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'dashboard', label: 'Tableau de bord', shortLabel: 'Accueil', icon: <LayoutDashboard size={18} /> },
    { id: 'visit', label: 'Nouvelle Visite', shortLabel: 'Visite', icon: <ClipboardPlus size={18} /> },
    { id: 'stock', label: 'Stock & Lots', shortLabel: 'Stock', icon: <Package size={18} />, badge: alertCount > 0 ? alertCount : undefined },
    { id: 'catalog', label: 'Catalogue Excel', shortLabel: 'Catalogue', icon: <FileSpreadsheet size={18} /> },
    { id: 'contacts', label: 'Contacts', shortLabel: 'Contacts', icon: <Users size={18} /> },
    { id: 'reports', label: 'Rapports', shortLabel: 'Rapports', icon: <BarChart3 size={18} /> },
  ];

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#1B2A4A',
          color: '#fff',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <img
          src="./icons/logo.png"
          alt="MedPocket"
          style={{
            width: 104,
            height: 104,
            borderRadius: 24,
            border: '2px solid #C5A059',
            background: '#000',
          }}
        />
        <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>Chargement de MedPocket...</div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {/* Header */}
      <header className="app-header">
        <div className="header-inner">
          <div className="brand-box">
            <div className="brand-logo">
              <img src="./icons/logo.png" alt="MedPocket" />
            </div>
            <div className="brand-titles">
              <h1>
                Med<span className="brand-gold-dot">Pocket</span>
              </h1>
              <span>Délégué Médical Tunisie • {data.profile.sector}</span>
            </div>
          </div>

          <div className="header-actions">
            <div
              className={`net-pill ${isOnline ? 'online' : 'offline'}`}
              title={isOnline ? 'Connecté' : 'Mode hors-ligne actif'}
            >
              <span className="net-dot" />
              <span>{isOnline ? 'En ligne' : 'Hors-ligne'}</span>
            </div>

            {installPrompt && (
              <button
                type="button"
                className="icon-btn-header install-btn-header"
                onClick={handleInstallClick}
              >
                <Download size={15} /> Installer
              </button>
            )}

            <button
              type="button"
              className="icon-btn-header"
              onClick={() => setShowSettings(true)}
              title="Paramètres & Données"
              aria-label="Paramètres"
            >
              <Settings size={17} />
            </button>
          </div>
        </div>
      </header>

      {/* Navigation Desktop */}
      <nav className="desktop-nav" aria-label="Navigation principale">
        <div className="desktop-nav-inner">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`desktop-nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="badge badge-expired" style={{ padding: '1px 7px' }}>
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {/* Contenu principal */}
      <main className="main-content">
        {installPrompt && !bannerDismissed && (
          <div className="install-banner">
            <div>
              <h4>Installer MedPocket sur votre smartphone ou tablette</h4>
              <p>
                Profitez d’un accès plein écran instantané sur le terrain, 100 % fonctionnel hors-ligne.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-gold btn-sm"
                onClick={handleInstallClick}
              >
                Installer l’application
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: '#fff' }}
                onClick={() => setBannerDismissed(true)}
                aria-label="Fermer la bannière"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            catalog={data.catalog}
            batches={data.batches}
            visits={data.visits}
            profile={data.profile}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'visit' && (
          <VisitView
            catalog={data.catalog}
            batches={data.batches}
            contacts={data.contacts}
            preselectedContactId={preselectedContactId}
            onQuickCreateContact={handleQuickCreateContact}
            onSubmitVisit={handleSubmitVisit}
            onNotify={notify}
          />
        )}

        {activeTab === 'stock' && (
          <StockView
            catalog={data.catalog}
            batches={data.batches}
            profile={data.profile}
            onAddBatch={handleAddBatch}
            onAddBoxesToBatch={handleAddBoxesToBatch}
            onScrapExpiredBatch={handleScrapExpiredBatch}
            onGoToCatalog={() => setActiveTab('catalog')}
          />
        )}

        {activeTab === 'catalog' && (
          <CatalogView
            catalog={data.catalog}
            onImportProducts={handleImportProducts}
            onAddSingleProduct={handleAddSingleProduct}
            onDeleteProduct={handleDeleteProduct}
            onNotify={notify}
          />
        )}

        {activeTab === 'contacts' && (
          <ContactsView
            contacts={data.contacts}
            onAddContact={handleQuickCreateContact}
            onBulkAddContacts={handleBulkAddContacts}
            onDeleteContact={handleDeleteContact}
            onStartVisitForContact={(contactId) => {
              setPreselectedContactId(contactId);
              setActiveTab('visit');
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsView
            profile={data.profile}
            catalog={data.catalog}
            batches={data.batches}
            visits={data.visits}
            movements={data.movements}
            onCompleteDeferredSignature={handleCompleteDeferredSignature}
            onNotify={notify}
          />
        )}
      </main>

      {/* Navigation Mobile Bottom Bar */}
      <nav className="mobile-nav" aria-label="Navigation mobile">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mobile-nav-btn ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => setActiveTab(item.id)}
          >
            {item.icon}
            <span>{item.shortLabel}</span>
            {item.badge !== undefined && <span className="nav-badge">{item.badge}</span>}
          </button>
        ))}
      </nav>

      {/* Modal Paramètres */}
      {showSettings && (
        <SettingsModal
          profile={data.profile}
          fullData={data}
          onClose={() => setShowSettings(false)}
          onSaveProfile={handleSaveProfile}
          onResetDemo={handleResetDemo}
          onClearAll={handleClearAll}
          onRestoreBackup={handleRestoreBackup}
        />
      )}

      {/* Toasts */}
      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
