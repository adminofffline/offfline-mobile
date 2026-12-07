import { CONFIG } from '../../constants/config';

export const getDistributorRatePerCan = (): number | null => CONFIG.DISTRIBUTOR_RATE_PER_CAN;

export interface DistributorSettlement {
  id: string;
  campaignTitle: string;
  brandName: string;
  netAmount: number | null;
  deliveryDate: string;
  paidDate?: string;
  deliveryTime?: string;
  locationTitle?: string;
  settlementStatus: 'SETTLED' | 'PROCESSING' | 'PENDING';
}

function readAmount(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const normalized = String(value).replace(/[₹,\s]/g, '');
  if (!normalized) return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

export function formatSettlementAmount(amount: number | null) {
  const decimals = amount !== null && !Number.isInteger(amount) ? 2 : 0;
  return amount === null ? 'Unavailable' : `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: 2 })}`;
}

function formatDate(date: Date) {
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

export function readDistributorSettlements(rows: unknown): DistributorSettlement[] {
  if (!Array.isArray(rows)) return [];

  const settlements = new Map<string, DistributorSettlement>();
  for (const entry of rows) {
    if (!entry || typeof entry !== 'object') continue;
    const role = String(entry.payee_role ?? entry.payeeType ?? entry.role ?? entry.entityType ?? 'DISTRIBUTOR').toUpperCase();
    if (role !== 'DISTRIBUTOR') continue;
    const id = String(entry.settlement_id ?? entry.id ?? entry._id ?? '');
    if (!id || settlements.has(id)) continue;

    const status = String(entry.settlement_status ?? entry.status ?? entry.settlementStatus ?? '').toUpperCase();
    const settlementStatus = status === 'PAID' || status === 'SETTLED'
      ? 'SETTLED'
      : (status === 'PROCESSING' ? 'PROCESSING' : 'PENDING');
    const rawDate = entry.date_key ?? entry.dateKey ?? entry.settlementDate ?? entry.settlement_date
      ?? entry.deliveryDate ?? entry.created_at ?? entry.settledAt;
    const date = rawDate ? new Date(rawDate) : null;
    const hasDate = date !== null && Number.isFinite(date.getTime());
    const paidAt = entry.settled_at ?? entry.settledAt;
    const paymentDate = paidAt ? new Date(paidAt) : null;
    const hasPaymentDate = paymentDate !== null && Number.isFinite(paymentDate.getTime());
    const paymentTime = hasPaymentDate
      ? paymentDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
      : undefined;

    settlements.set(id, {
      id,
      campaignTitle: String(entry.campaignTitle || entry.campaign_title || entry.campaign_name || 'Distributor Batch'),
      brandName: String(entry.payee_name || entry.payeeName || entry.entityName || entry.brand_name || 'Logistics Partner'),
      netAmount: readAmount(entry.net_amount ?? entry.netAmount ?? entry.netPayout),
      deliveryDate: hasDate
        ? formatDate(date)
        : String(rawDate || 'Date unavailable').replace(/^Today,\s*/i, ''),
      paidDate: hasPaymentDate ? formatDate(paymentDate) : undefined,
      deliveryTime: paymentTime ?? entry.deliveryTime,
      locationTitle: entry.location_name || entry.locationName || entry.locationTitle || entry.location || entry.hub_name,
      settlementStatus,
    });
  }
  return [...settlements.values()];
}
