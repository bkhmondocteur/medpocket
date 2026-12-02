import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ClipboardCheck,
  Package,
  PlusCircle,
  TrendingUp,
} from 'lucide-react';
import { AlertBadge } from '../components/AlertBadge';
import {
  getBatchAlertLevel,
  getDistributableStock,
  getRemainingDays,
  sortBatchesFefo,
} from '../services/fefo';
import { ActiveTab, CatalogProduct, DelegateProfile, StockBatch, VisitDelivery } from '../types';

interface DashboardViewProps {
  catalog: CatalogProduct[];
  batches: StockBatch[];
  visits: VisitDelivery[];
  profile: DelegateProfile;
  onNavigate: (tab: ActiveTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  catalog,
  batches,
  visits,
  profile,
  onNavigate,
}) => {
  const [labFilter, setLabFilter] = useState<string>('ALL');

  const laboratories = useMemo(
    () => Array.from(new Set(catalog.map((c) => c.laboratory))).sort(),
    [catalog]
  );

  const filteredCatalog = useMemo(
    () =>
      labFilter === 'ALL'
        ? catalog
        : catalog.filter((c) => c.laboratory === labFilter),
    [catalog, labFilter]
  );

  const filteredProductIds = useMemo(
    () => new Set(filteredCatalog.map((c) => c.id)),
    [filteredCatalog]
  );

  const filteredBatches = useMemo(
    () => batches.filter((b) => filteredProductIds.has(b.productId)),
    [batches, filteredProductIds]
  );

  const stats = useMemo(() => {
    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const totalStock = filteredBatches
      .filter((b) => getBatchAlertLevel(b) !== 'expired')
      .reduce((s, b) => s + b.quantity, 0);

    const expiredBatches = filteredBatches.filter(
      (b) => b.quantity > 0 && getBatchAlertLevel(b) === 'expired'
    );
    const warningBatches = filteredBatches.filter(
      (b) => b.quantity > 0 && getBatchAlertLevel(b) === 'warning'
    );

    const lowStockProducts = filteredCatalog.filter((p) => {
      const pBatches = filteredBatches.filter((b) => b.productId === p.id);
      const qty = getDistributableStock(pBatches);
      return qty < profile.lowStockThreshold;
    });

    const visitsThisMonth = visits.filter((v) => v.visitDate.startsWith(currentMonthPrefix));
    const samplesThisMonth = visitsThisMonth.reduce((sum, v) => {
      const qty = v.items
        .filter((it) => labFilter === 'ALL' || it.laboratorySnapshot === labFilter)
        .reduce((s, it) => s + it.quantity, 0);
      return sum + qty;
    }, 0);

    return {
      totalStock,
      expiredCount: expiredBatches.length,
      warningCount: warningBatches.length,
      lowStockCount: lowStockProducts.length,
      totalAlerts: expiredBatches.length + warningBatches.length + lowStockProducts.length,
      visitsThisMonthCount: visitsThisMonth.length,
      totalVisitsCount: visits.length,
      samplesThisMonth,
      expiredBatches,
      warningBatches,
      lowStockProducts,
    };
  }, [filteredBatches, filteredCatalog, visits, labFilter, profile.lowStockThreshold]);

  // Distribution par produit
  const productDistribution = useMemo(() => {
    const map = new Map<string, { name: string; lab: string; qty: number }>();
    for (const v of visits) {
      for (const item of v.items) {
        if (labFilter !== 'ALL' && item.laboratorySnapshot !== labFilter) continue;
        const prev = map.get(item.productId) ?? {
          name: item.productNameSnapshot,
          lab: item.laboratorySnapshot,
          qty: 0,
        };
        prev.qty += item.quantity;
        map.set(item.productId, prev);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 6);
  }, [visits, labFilter]);

  // Distribution par laboratoire
  const labDistribution = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of visits) {
      for (const item of v.items) {
        map.set(
          item.laboratorySnapshot,
          (map.get(item.laboratorySnapshot) ?? 0) + item.quantity
        );
      }
    }
    const entries = Array.from(map.entries()).map(([lab, qty]) => ({ lab, qty }));
    entries.sort((a, b) => b.qty - a.qty);
    return entries;
  }, [visits]);

  const maxProdQty = Math.max(1, ...productDistribution.map((d) => d.qty));
  const totalDistributedAllLabs = Math.max(
    1,
    labDistribution.reduce((s, l) => s + l.qty, 0)
  );

  const productById = useMemo(
    () => new Map(catalog.map((p) => [p.id, p])),
    [catalog]
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Tableau de bord terrain</h2>
          <p className="page-subtitle">
            Bonjour {profile.delegateName} • Secteur : {profile.sector}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Building2 size={16} color="var(--navy)" />
          <select
            className="select"
            style={{ width: 'auto', minWidth: 180 }}
            value={labFilter}
            onChange={(e) => setLabFilter(e.target.value)}
            aria-label="Filtrer par laboratoire"
          >
            <option value="ALL">Tous les laboratoires ({laboratories.length})</option>
            {laboratories.map((lab) => (
              <option key={lab} value={lab}>
                {lab}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bouton CTA Ultra-Rapide inspiré de BigTouchButton DocPocket Medocs */}
      <button type="button" className="big-cta-btn" onClick={() => onNavigate('visit')}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 10,
              background: 'var(--gold)',
              color: 'var(--navy-dark)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <PlusCircle size={24} />
          </div>
          <div style={{ textAlign: 'left' }}>
            <div>Enregistrer une Visite & Remise</div>
            <div style={{ fontSize: '0.78rem', fontWeight: 500, opacity: 0.85 }}>
              Parcours rapide &lt; 30 sec • FEFO automatique + Signature tactile
            </div>
          </div>
        </div>
        <ArrowRight size={22} color="var(--gold)" />
      </button>

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Stock distribuable</div>
            <div className="kpi-value">{stats.totalStock}</div>
            <div className="kpi-sub">boîtes / flacons valides</div>
          </div>
          <div className="kpi-icon navy">
            <Package size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div>
            <div className="kpi-label">Échantillons ce mois</div>
            <div className="kpi-value">{stats.samplesThisMonth}</div>
            <div className="kpi-sub">unités remises</div>
          </div>
          <div className="kpi-icon emerald">
            <TrendingUp size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div>
            <div className="kpi-label">Visites effectuées</div>
            <div className="kpi-value">{stats.visitsThisMonthCount}</div>
            <div className="kpi-sub">{stats.totalVisitsCount} au total</div>
          </div>
          <div className="kpi-icon gold">
            <ClipboardCheck size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div>
            <div className="kpi-label">Alertes Stock / Péremp.</div>
            <div
              className="kpi-value"
              style={{ color: stats.totalAlerts > 0 ? 'var(--coral)' : 'var(--emerald)' }}
            >
              {stats.totalAlerts}
            </div>
            <div className="kpi-sub">
              {stats.expiredCount} périmé(s) • {stats.warningCount} &lt; 90j
            </div>
          </div>
          <div className="kpi-icon coral">
            <AlertTriangle size={20} />
          </div>
        </div>
      </div>

      {/* Graphiques de distribution */}
      <div className="grid-2" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <TrendingUp size={18} color="var(--gold-dark)" />
              Distribution par produit
            </h3>
            <span className="badge badge-navy">{productDistribution.length} actifs</span>
          </div>
          {productDistribution.length === 0 ? (
            <div className="empty-state">
              <p>Aucune remise enregistrée pour ce filtre.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {productDistribution.map((item) => (
                <div key={item.name}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.84rem',
                      marginBottom: 4,
                    }}
                  >
                    <span style={{ fontWeight: 600, color: 'var(--navy)' }}>
                      {item.name}{' '}
                      <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                        ({item.lab})
                      </span>
                    </span>
                    <span style={{ fontWeight: 700 }}>{item.qty} b.</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${Math.round((item.qty / maxProdQty) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Building2 size={18} color="var(--navy)" />
              Répartition par laboratoire
            </h3>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('reports')}
            >
              Voir rapports <ArrowRight size={14} />
            </button>
          </div>
          {labDistribution.length === 0 ? (
            <div className="empty-state">
              <p>Aucune sortie enregistrée.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {labDistribution.map((l) => {
                const pct = Math.round((l.qty / totalDistributedAllLabs) * 100);
                return (
                  <div key={l.lab}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.84rem',
                        marginBottom: 4,
                      }}
                    >
                      <span style={{ fontWeight: 700, color: 'var(--navy)' }}>{l.lab}</span>
                      <span style={{ fontWeight: 600 }}>
                        {l.qty} unités ({pct}%)
                      </span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{
                          width: `${pct}%`,
                          background: 'linear-gradient(90deg, var(--gold), var(--navy))',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Alertes prioritaires */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <AlertTriangle size={18} color="var(--coral)" />
            Alertes Péremption (FEFO) & Stock Critique (&lt; {profile.lowStockThreshold} boîtes)
          </h3>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => onNavigate('stock')}
          >
            Gérer le stock
          </button>
        </div>

        {stats.totalAlerts === 0 ? (
          <div className="empty-state" style={{ padding: '18px' }}>
            <span className="badge badge-valid">Tout est conforme — Aucune alerte active</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {sortBatchesFefo([...stats.expiredBatches, ...stats.warningBatches]).map((b) => {
              const prod = productById.get(b.productId);
              const level = getBatchAlertLevel(b);
              const days = getRemainingDays(b.expiryDate);
              return (
                <div
                  key={b.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: level === 'expired' ? 'var(--coral-bg)' : 'var(--amber-bg)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--navy)' }}>
                      {prod?.commercialName ?? 'Produit inconnu'}{' '}
                      <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>
                        ({prod?.laboratory})
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      Lot <strong>{b.batchNumber}</strong> • Quantité : <strong>{b.quantity}</strong>
                    </div>
                  </div>
                  <AlertBadge level={level} remainingDays={days} />
                </div>
              );
            })}

            {stats.lowStockProducts.map((p) => {
              const pBatches = filteredBatches.filter((b) => b.productId === p.id);
              const qty = getDistributableStock(pBatches);
              return (
                <div
                  key={`low-${p.id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: '#FEF2F2',
                    border: '1px solid #FECDD3',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--navy)' }}>
                      {p.commercialName}{' '}
                      <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>
                        ({p.laboratory})
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {p.dci} • {p.presentation}
                    </div>
                  </div>
                  <span className="badge badge-expired">
                    Stock critique : {qty} restante(s)
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
