import React from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { StockAlertLevel } from '../types';

interface AlertBadgeProps {
  level: StockAlertLevel;
  remainingDays?: number;
  compact?: boolean;
}

export const AlertBadge: React.FC<AlertBadgeProps> = ({ level, remainingDays, compact }) => {
  if (level === 'expired') {
    return (
      <span className="badge badge-expired">
        <XCircle size={13} />
        {compact
          ? 'Périmé'
          : remainingDays !== undefined
          ? `Périmé (${Math.abs(remainingDays)}j)`
          : 'Périmé — Bloqué'}
      </span>
    );
  }

  if (level === 'warning') {
    return (
      <span className="badge badge-warning">
        <AlertTriangle size={13} />
        {compact
          ? '< 90j'
          : remainingDays !== undefined
          ? `Expire dans ${remainingDays}j`
          : 'Périme < 90j'}
      </span>
    );
  }

  return (
    <span className="badge badge-valid">
      <CheckCircle2 size={13} />
      {compact ? 'Valide' : remainingDays !== undefined ? `Valide (${remainingDays}j)` : 'Valide'}
    </span>
  );
};
