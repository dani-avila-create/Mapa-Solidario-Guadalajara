export type OrgType = "Alimentación" | "Salud" | "Educación" | "Refugio" | "Ropa" | "Múltiple";

export type DonationType = "Ropa" | "Víveres/Alimentos" | "Medicinas" | "Productos de Higiene" | "Apoyo Económico" | "Material Escolar";

export interface Location {
  id?: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  type: OrgType;
  donations: DonationType[];
  hours: string;
  contact: string;
  mapsUrl?: string;
  createdAt?: string;
}

export interface DonationReport {
  id?: string;
  locationId: string;
  locationName: string;
  userEmail: string;
  userName: string;
  items: string[];
  comment: string;
  evidenceUrl: string;
  status: 'pending' | 'approved' | 'rejected';
  timestamp: string;
}

export interface Notification {
  id?: string;
  userEmail: string;
  title: string;
  message: string;
  type: 'success' | 'info' | 'warning';
  read: boolean;
  timestamp: string;
}

export const ORG_TYPES: OrgType[] = ["Alimentación", "Salud", "Educación", "Refugio", "Ropa", "Múltiple"];

export const DONATION_TYPES: DonationType[] = ["Ropa", "Víveres/Alimentos", "Medicinas", "Productos de Higiene", "Apoyo Económico", "Material Escolar"];

export const ORG_ICONS: Record<OrgType, string> = {
  "Alimentación": "🍲",
  "Salud": "🏥",
  "Refugio": "🏠",
  "Ropa": "👕",
  "Educación": "📚",
  "Múltiple": "⭐"
};
