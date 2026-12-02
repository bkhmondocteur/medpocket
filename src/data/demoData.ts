import {
  CatalogProduct,
  Contact,
  DelegateProfile,
  StockBatch,
  StockMovement,
  VisitDelivery,
} from '../types';

function addDaysIso(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().split('T')[0];
}

function addDaysDateTimeIso(daysOffset: number, hour = 10, minute = 30): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

// Signature vectorielle encodée en SVG data URL pour les visites de démonstration
const DEMO_SIG_1 =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="110" viewBox="0 0 320 110"><rect width="320" height="110" fill="white"/><path d="M24 72 C45 30, 62 32, 68 65 C75 88, 92 40, 110 58 C126 74, 138 42, 158 55 C175 66, 198 44, 224 52 C245 58, 272 48, 294 56" stroke="#1B2A4A" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M40 84 Q145 76 268 80" stroke="#C5A059" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`
  );

export const DEFAULT_DELEGATE_PROFILE: DelegateProfile = {
  delegateName: 'Youssef Ben Salem',
  sector: 'Grand Tunis & Cap Bon',
  phone: '+216 98 412 300',
  supervisorEmail: 'superviseur.tunisie@medpocket.tn',
  lowStockThreshold: 5,
};

export interface DemoDataset {
  catalog: CatalogProduct[];
  batches: StockBatch[];
  contacts: Contact[];
  visits: VisitDelivery[];
  movements: StockMovement[];
  profile: DelegateProfile;
}

export function createDemoDataset(): DemoDataset {
  const nowIso = new Date().toISOString();

  const catalog: CatalogProduct[] = [
    {
      id: 'prod-saiph-clamoxyl',
      laboratory: 'SAIPH',
      commercialName: 'SAIPHOXIL 1g',
      dci: 'Amoxicilline',
      form: 'Comprimé pelliculé',
      presentation: 'Boîte de 14 comprimés',
      ammNumber: '9043121',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'prod-saiph-iprafen',
      laboratory: 'SAIPH',
      commercialName: 'IPRAFEN 400 mg',
      dci: 'Ibuprofène',
      form: 'Comprimé',
      presentation: 'Boîte de 20 comprimés',
      ammNumber: '9043288',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'prod-saiph-prazol',
      laboratory: 'SAIPH',
      commercialName: 'PRAZOL 20 mg',
      dci: 'Oméprazole',
      form: 'Gélule',
      presentation: 'Boîte de 14 gélules',
      ammNumber: '9043510',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'prod-teriak-cardensiel',
      laboratory: 'TERIAK',
      commercialName: 'BISOPROLOL TERIAK 5 mg',
      dci: 'Bisoprolol',
      form: 'Comprimé pelliculé',
      presentation: 'Boîte de 30 comprimés',
      ammNumber: '9182104',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'prod-teriak-azix',
      laboratory: 'TERIAK',
      commercialName: 'AZIX 500 mg',
      dci: 'Azithromycine',
      form: 'Comprimé pelliculé',
      presentation: 'Boîte de 3 comprimés',
      ammNumber: '9182319',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'prod-teriak-tussisedal',
      laboratory: 'TERIAK',
      commercialName: 'PECTOXYL Adulte',
      dci: 'Carbocistéine',
      form: 'Sirop',
      presentation: 'Flacon de 150 ml',
      ammNumber: '9182442',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const batches: StockBatch[] = [
    // SAIPHOXIL 1g : 1 lot < 90j (FEFO prioritaire) + 1 lot long
    {
      id: 'batch-1',
      productId: 'prod-saiph-clamoxyl',
      batchNumber: 'SA26-041',
      expiryDate: addDaysIso(48),
      quantity: 9,
      initialQuantity: 15,
      receivedDate: addDaysIso(-45),
      createdAt: nowIso,
    },
    {
      id: 'batch-2',
      productId: 'prod-saiph-clamoxyl',
      batchNumber: 'SA26-118',
      expiryDate: addDaysIso(320),
      quantity: 18,
      initialQuantity: 18,
      receivedDate: addDaysIso(-12),
      createdAt: nowIso,
    },
    // IPRAFEN 400 mg : stock critique (< 5) + 1 lot périmé bloqué
    {
      id: 'batch-3',
      productId: 'prod-saiph-iprafen',
      batchNumber: 'SA24-902',
      expiryDate: addDaysIso(-14),
      quantity: 3,
      initialQuantity: 10,
      receivedDate: addDaysIso(-180),
      createdAt: nowIso,
    },
    {
      id: 'batch-4',
      productId: 'prod-saiph-iprafen',
      batchNumber: 'SA26-205',
      expiryDate: addDaysIso(210),
      quantity: 4,
      initialQuantity: 8,
      receivedDate: addDaysIso(-30),
      createdAt: nowIso,
    },
    // PRAZOL 20 mg : valide
    {
      id: 'batch-5',
      productId: 'prod-saiph-prazol',
      batchNumber: 'SA26-312',
      expiryDate: addDaysIso(270),
      quantity: 14,
      initialQuantity: 14,
      receivedDate: addDaysIso(-20),
      createdAt: nowIso,
    },
    // BISOPROLOL TERIAK 5 mg : alerte < 90j
    {
      id: 'batch-6',
      productId: 'prod-teriak-cardensiel',
      batchNumber: 'TK26-074',
      expiryDate: addDaysIso(65),
      quantity: 11,
      initialQuantity: 15,
      receivedDate: addDaysIso(-40),
      createdAt: nowIso,
    },
    // AZIX 500 mg : valide
    {
      id: 'batch-7',
      productId: 'prod-teriak-azix',
      batchNumber: 'TK26-189',
      expiryDate: addDaysIso(410),
      quantity: 20,
      initialQuantity: 22,
      receivedDate: addDaysIso(-15),
      createdAt: nowIso,
    },
    // PECTOXYL Adulte : stock faible (3 flacons)
    {
      id: 'batch-8',
      productId: 'prod-teriak-tussisedal',
      batchNumber: 'TK26-052',
      expiryDate: addDaysIso(160),
      quantity: 3,
      initialQuantity: 6,
      receivedDate: addDaysIso(-25),
      createdAt: nowIso,
    },
  ];

  const contacts: Contact[] = [
    {
      id: 'cnt-1',
      category: 'medecin',
      subCategory: 'Libre pratique',
      title: 'Dr.',
      fullName: 'Amira Gharbi',
      specialty: 'Cardiologie',
      governorate: 'Tunis',
      city: 'El Menzah 6',
      address: '14 Avenue de l’UMA, El Menzah 6',
      phone: '+216 71 234 567',
      cnamCode: 'TN-MED-10482',
      createdAt: nowIso,
    },
    {
      id: 'cnt-2',
      category: 'medecin',
      subCategory: 'Hospitalier',
      title: 'Dr.',
      fullName: 'Karim Trabelsi',
      specialty: 'Médecine Générale',
      governorate: 'Ariana',
      city: 'Ariana Ville',
      address: 'Polyclinique El Amen, Av. Habib Bourguiba',
      phone: '+216 98 552 190',
      cnamCode: 'TN-MED-08914',
      createdAt: nowIso,
    },
    {
      id: 'cnt-3',
      category: 'pharmacien',
      subCategory: 'Officine',
      title: 'Ph.',
      fullName: 'Sonia Ben Ali',
      specialty: 'Pharmacie d’Officine',
      governorate: 'Sousse',
      city: 'Hammam Sousse',
      address: 'Route Touristique, Immeuble Jasmin',
      phone: '+216 73 361 840',
      cnamCode: 'TN-PHA-04219',
      createdAt: nowIso,
    },
    {
      id: 'cnt-4',
      category: 'medecin',
      subCategory: 'Libre pratique',
      title: 'Dr.',
      fullName: 'Mehdi Kallel',
      specialty: 'Pédiatrie',
      governorate: 'Nabeul',
      city: 'Hammamet',
      address: '28 Avenue des Nations Unies',
      phone: '+216 72 280 912',
      cnamCode: 'TN-MED-11350',
      createdAt: nowIso,
    },
  ];

  const visits: VisitDelivery[] = [
    {
      id: 'vis-demo-1',
      visitDate: addDaysDateTimeIso(-3, 10, 15),
      contactId: 'cnt-1',
      contactNameSnapshot: 'Dr. Amira Gharbi',
      contactCategorySnapshot: 'medecin',
      contactSpecialtySnapshot: 'Cardiologie',
      contactGovernorateSnapshot: 'Tunis',
      items: [
        {
          productId: 'prod-teriak-cardensiel',
          productNameSnapshot: 'BISOPROLOL TERIAK 5 mg',
          laboratorySnapshot: 'TERIAK',
          dciSnapshot: 'Bisoprolol',
          presentationSnapshot: 'Boîte de 30 comprimés',
          batchId: 'batch-6',
          batchNumberSnapshot: 'TK26-074',
          expiryDateSnapshot: addDaysIso(65),
          quantity: 4,
        },
        {
          productId: 'prod-saiph-iprafen',
          productNameSnapshot: 'IPRAFEN 400 mg',
          laboratorySnapshot: 'SAIPH',
          dciSnapshot: 'Ibuprofène',
          presentationSnapshot: 'Boîte de 20 comprimés',
          batchId: 'batch-4',
          batchNumberSnapshot: 'SA26-205',
          expiryDateSnapshot: addDaysIso(210),
          quantity: 2,
        },
      ],
      signatureStatus: 'signed',
      signatureDataUrl: DEMO_SIG_1,
      gpsCoords: { lat: 36.8465, lng: 10.1712, accuracy: 18 },
      notes: 'Très bon retour sur la tolérance du Bisoprolol 5 mg. Demande brochures posologiques.',
      createdAt: addDaysDateTimeIso(-3, 10, 15),
    },
    {
      id: 'vis-demo-2',
      visitDate: addDaysDateTimeIso(-1, 15, 40),
      contactId: 'cnt-3',
      contactNameSnapshot: 'Ph. Sonia Ben Ali',
      contactCategorySnapshot: 'pharmacien',
      contactSpecialtySnapshot: 'Pharmacie d’Officine',
      contactGovernorateSnapshot: 'Sousse',
      items: [
        {
          productId: 'prod-saiph-clamoxyl',
          productNameSnapshot: 'SAIPHOXIL 1g',
          laboratorySnapshot: 'SAIPH',
          dciSnapshot: 'Amoxicilline',
          presentationSnapshot: 'Boîte de 14 comprimés',
          batchId: 'batch-1',
          batchNumberSnapshot: 'SA26-041',
          expiryDateSnapshot: addDaysIso(48),
          quantity: 6,
        },
        {
          productId: 'prod-teriak-azix',
          productNameSnapshot: 'AZIX 500 mg',
          laboratorySnapshot: 'TERIAK',
          dciSnapshot: 'Azithromycine',
          presentationSnapshot: 'Boîte de 3 comprimés',
          batchId: 'batch-7',
          batchNumberSnapshot: 'TK26-189',
          expiryDateSnapshot: addDaysIso(410),
          quantity: 2,
        },
      ],
      signatureStatus: 'deferred',
      notes: 'Remise effectuée au comptoir — cachet officiel à récupérer au prochain passage.',
      createdAt: addDaysDateTimeIso(-1, 15, 40),
    },
  ];

  const movements: StockMovement[] = [
    {
      id: 'mov-init-1',
      productId: 'prod-saiph-clamoxyl',
      batchId: 'batch-1',
      type: 'ENTREE',
      quantity: 15,
      movementDate: addDaysDateTimeIso(-45, 9, 0),
      productNameSnapshot: 'SAIPHOXIL 1g',
      laboratorySnapshot: 'SAIPH',
      batchNumberSnapshot: 'SA26-041',
      note: 'Dotation mensuelle laboratoire SAIPH',
    },
    {
      id: 'mov-init-2',
      productId: 'prod-teriak-cardensiel',
      batchId: 'batch-6',
      type: 'ENTREE',
      quantity: 15,
      movementDate: addDaysDateTimeIso(-40, 9, 0),
      productNameSnapshot: 'BISOPROLOL TERIAK 5 mg',
      laboratorySnapshot: 'TERIAK',
      batchNumberSnapshot: 'TK26-074',
      note: 'Dotation trimestrielle TERIAK',
    },
    {
      id: 'mov-demo-1',
      productId: 'prod-teriak-cardensiel',
      batchId: 'batch-6',
      type: 'SORTIE',
      quantity: 4,
      movementDate: addDaysDateTimeIso(-3, 10, 15),
      visitId: 'vis-demo-1',
      contactId: 'cnt-1',
      contactNameSnapshot: 'Dr. Amira Gharbi',
      productNameSnapshot: 'BISOPROLOL TERIAK 5 mg',
      laboratorySnapshot: 'TERIAK',
      batchNumberSnapshot: 'TK26-074',
      note: 'Remise lors de la visite terrain (Signé)',
    },
    {
      id: 'mov-demo-2',
      productId: 'prod-saiph-iprafen',
      batchId: 'batch-4',
      type: 'SORTIE',
      quantity: 2,
      movementDate: addDaysDateTimeIso(-3, 10, 15),
      visitId: 'vis-demo-1',
      contactId: 'cnt-1',
      contactNameSnapshot: 'Dr. Amira Gharbi',
      productNameSnapshot: 'IPRAFEN 400 mg',
      laboratorySnapshot: 'SAIPH',
      batchNumberSnapshot: 'SA26-205',
      note: 'Remise lors de la visite terrain (Signé)',
    },
    {
      id: 'mov-demo-3',
      productId: 'prod-saiph-clamoxyl',
      batchId: 'batch-1',
      type: 'SORTIE',
      quantity: 6,
      movementDate: addDaysDateTimeIso(-1, 15, 40),
      visitId: 'vis-demo-2',
      contactId: 'cnt-3',
      contactNameSnapshot: 'Ph. Sonia Ben Ali',
      productNameSnapshot: 'SAIPHOXIL 1g',
      laboratorySnapshot: 'SAIPH',
      batchNumberSnapshot: 'SA26-041',
      note: 'Remise officine (Signature différée)',
    },
    {
      id: 'mov-demo-4',
      productId: 'prod-teriak-azix',
      batchId: 'batch-7',
      type: 'SORTIE',
      quantity: 2,
      movementDate: addDaysDateTimeIso(-1, 15, 40),
      visitId: 'vis-demo-2',
      contactId: 'cnt-3',
      contactNameSnapshot: 'Ph. Sonia Ben Ali',
      productNameSnapshot: 'AZIX 500 mg',
      laboratorySnapshot: 'TERIAK',
      batchNumberSnapshot: 'TK26-189',
      note: 'Remise officine (Signature différée)',
    },
  ];

  return {
    catalog,
    batches,
    contacts,
    visits,
    movements,
    profile: DEFAULT_DELEGATE_PROFILE,
  };
}
