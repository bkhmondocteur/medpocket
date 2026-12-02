export type StockAlertLevel = 'valid' | 'warning' | 'expired';

export interface CatalogProduct {
  id: string;
  laboratory: string;
  commercialName: string;
  dci: string;
  form: string;
  presentation: string;
  ammNumber?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockBatch {
  id: string;
  productId: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD
  quantity: number;
  initialQuantity: number;
  receivedDate: string; // YYYY-MM-DD
  createdAt: string;
}

export type ContactCategory = 'medecin' | 'pharmacien';
export type ContactSubCategory = 'Libre pratique' | 'Hospitalier' | 'Officine';

export interface Contact {
  id: string;
  category: ContactCategory;
  subCategory: ContactSubCategory;
  title: string;
  fullName: string;
  specialty: string;
  governorate: string;
  city: string;
  address: string;
  phone: string;
  cnamCode?: string;
  createdAt: string;
}

export interface VisitItem {
  productId: string;
  productNameSnapshot: string;
  laboratorySnapshot: string;
  dciSnapshot: string;
  presentationSnapshot: string;
  batchId: string;
  batchNumberSnapshot: string;
  expiryDateSnapshot: string;
  quantity: number;
}

export interface GpsCoordinates {
  lat: number;
  lng: number;
  accuracy?: number;
}

export interface VisitDelivery {
  id: string;
  visitDate: string; // ISO datetime
  contactId: string;
  contactNameSnapshot: string;
  contactCategorySnapshot: ContactCategory;
  contactSpecialtySnapshot: string;
  contactGovernorateSnapshot: string;
  items: VisitItem[];
  signatureStatus: 'signed' | 'deferred';
  signatureDataUrl?: string;
  gpsCoords?: GpsCoordinates;
  notes?: string;
  createdAt: string;
}

export type MovementType = 'ENTREE' | 'SORTIE' | 'REBUT';

export interface StockMovement {
  id: string;
  productId: string;
  batchId: string;
  type: MovementType;
  quantity: number;
  movementDate: string;
  visitId?: string;
  contactId?: string;
  contactNameSnapshot?: string;
  productNameSnapshot: string;
  laboratorySnapshot: string;
  batchNumberSnapshot: string;
  note?: string;
}

export interface DelegateProfile {
  delegateName: string;
  sector: string;
  phone: string;
  supervisorEmail: string;
  lowStockThreshold: number;
}

export type ActiveTab =
  | 'dashboard'
  | 'visit'
  | 'stock'
  | 'catalog'
  | 'contacts'
  | 'reports';
