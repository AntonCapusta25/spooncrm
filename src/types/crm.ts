export type LeadStage = 
  | 'discovered' 
  | 'contacted' 
  | 'meeting_scheduled' 
  | 'contract_signed' 
  | 'pos_handover' 
  | 'pos_installed' 
  | 'onboarded' 
  | 'lost';

export type UserRole = 'salesperson' | 'pos_installer' | 'admin';

export interface CrmProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  avatar_url?: string;
}

export interface CrmLead {
  id: string;
  name: string;
  cuisine: string | null;
  rating: number;
  reviews_count: number;
  price_level: string;
  address: string;
  postal_code: string;
  city: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  latitude: number;
  longitude: number;
  maps_url: string | null;
  stage: LeadStage;
  status: 'active' | 'won' | 'lost' | 'paused';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  notes: string | null;
  hyperzod_merchant_id: string | null;
  contact_person: string | null;
  commission_rate: number;
  legal_name?: string | null;
  kvk_number?: string | null;
  vat_number?: string | null;
  docusign_envelope_id?: string | null;
  docusign_status?: string | null;
  docusign_sent_at?: string | null;
  docusign_signed_at?: string | null;
  created_at: string;
  updated_at: string;
  assignees?: CrmProfile[];
  proofs?: CrmPosProof[];
  visits?: CrmVisit[];
}

export interface CrmVisit {
  id: string;
  lead_id: string;
  profile_id?: string;
  visitor_name: string;
  visited_at: string;
  gps_lat?: number;
  gps_lng?: number;
  accuracy_meters?: number;
  visit_type: 'in_person' | 'call' | 'email' | 'meeting';
  notes?: string;
  outcome?: string;
}

export interface CrmItineraryItem {
  id: string;
  lead_id: string;
  profile_id: string;
  scheduled_date: string;
  sequence_order: number;
  status: 'pending' | 'completed' | 'skipped';
  notes?: string;
  lead?: CrmLead;
}

export interface CrmPosProof {
  id: string;
  lead_id: string;
  uploaded_by?: string;
  uploader_name: string;
  photo_url: string;
  terminal_model: string;
  terminal_serial?: string;
  notes?: string;
  installed_at: string;
}

export interface OnboardingApplicationData {
  restaurantName: string;
  thuisbezorgdUrl?: string;
  legalName?: string;
  kvkNumber?: string;
  vatNumber?: string;
  contactPerson: string;
  role?: string;
  phone: string;
  email: string;
  hasOwnDelivery?: string;
  preferredContact?: 'call' | 'whatsapp' | 'email';
  matchedLeadId?: string;
  address?: string;
  city?: string;
  notes?: string;
}

export interface ContractFormFields {
  legalName: string;
  kvkNumber: string;
  vatNumber: string;
  tradingName: string;
  address: string;
  restaurantEmail: string;
  contactPerson: string;
  contactRole: string;
  commissionRate: number;
  deliveryModel: string;
  deliveryZone: string;
  orderAcceptanceMinutes: string;
  activationDate: string;
  sunmiModelSerial: string;
  sunmiHandoverDate: string;
  refundsProcedure: string;
  customerSupportContacts: string;
  liabilityCap: string;
  requireSpoonfullCountersign: boolean;
}

export function isLeadApplication(lead: CrmLead): boolean {
  return Boolean(
    (lead.notes && lead.notes.includes('[INBOUND_APPLICATION]')) ||
    (lead.contact_person && (lead.notes?.toLowerCase().includes('application') || lead.notes?.toLowerCase().includes('thuisbezorgd')))
  );
}

export function parseApplicationDetails(lead: CrmLead) {
  if (!isLeadApplication(lead) || !lead.notes) return null;
  
  const text = lead.notes;
  const applicantMatch = text.match(/Applicant:\s*([^|\n]+)/i);
  const phoneMatch = text.match(/Phone:\s*([^|\n]+)/i);
  const emailMatch = text.match(/Email:\s*([^|\n]+)/i);
  const thuisbezorgdMatch = text.match(/Thuisbezorgd:\s*([^|\n]+)/i);
  const deliveryMatch = text.match(/Delivery:\s*([^|\n]+)/i);
  const dateMatch = text.match(/Date:\s*([^|\n]+)/i);
  const contactPrefMatch = text.match(/Preference:\s*([^|\n]+)/i);
  const legalMatch = text.match(/Legal:\s*([^|\n]+)/i);
  const kvkMatch = text.match(/KvK:\s*([^|\n]+)/i);
  const vatMatch = text.match(/VAT:\s*([^|\n]+)/i);

  return {
    applicantName: applicantMatch ? applicantMatch[1].trim() : lead.contact_person || 'Partner',
    phone: phoneMatch ? phoneMatch[1].trim() : lead.phone || '',
    email: emailMatch ? emailMatch[1].trim() : lead.email || '',
    thuisbezorgdUrl: thuisbezorgdMatch && thuisbezorgdMatch[1].trim() !== 'N/A' ? thuisbezorgdMatch[1].trim() : lead.website || '',
    hasOwnDelivery: deliveryMatch ? deliveryMatch[1].trim() : '',
    date: dateMatch ? dateMatch[1].trim() : lead.updated_at,
    contactPreference: contactPrefMatch ? contactPrefMatch[1].trim() : 'call',
    legalName: lead.legal_name || (legalMatch && legalMatch[1].trim() !== 'N/A' ? legalMatch[1].trim() : ''),
    kvkNumber: lead.kvk_number || (kvkMatch && kvkMatch[1].trim() !== 'N/A' ? kvkMatch[1].trim() : ''),
    vatNumber: lead.vat_number || (vatMatch && vatMatch[1].trim() !== 'N/A' ? vatMatch[1].trim() : '')
  };
}


