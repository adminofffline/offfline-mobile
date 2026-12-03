export interface LocalityProfile {
  name: string;
  pincode: string;
}

export const CHENNAI_LOCALITY_PROFILES: Record<string, LocalityProfile> = {
  '600001': { name: 'Chennai GPO', pincode: '600001' },
  '600002': { name: 'Anna Road', pincode: '600002' },
  '600003': { name: 'Park Town', pincode: '600003' },
  '600004': { name: 'Mylapore', pincode: '600004' },
  '600005': { name: 'Chepauk', pincode: '600005' },
  '600006': { name: 'DPI', pincode: '600006' },
  '600007': { name: 'Vepery', pincode: '600007' },
  '600008': { name: 'Egmore', pincode: '600008' },
  '600010': { name: 'Kilpauk', pincode: '600010' },
  '600011': { name: 'Perambur', pincode: '600011' },
  '600017': { name: 'T. Nagar', pincode: '600017' },
  '600020': { name: 'Adyar', pincode: '600020' },
  '600032': { name: 'Guindy', pincode: '600032' },
  '600040': { name: 'Anna Nagar', pincode: '600040' },
  '600042': { name: 'Velachery', pincode: '600042' },
};

/** All Chennai zones as "Name (pincode)", sorted by pincode — single source for zone pickers. */
export const CHENNAI_ZONE_LABELS: string[] = Object.values(CHENNAI_LOCALITY_PROFILES)
  .sort((a, b) => a.pincode.localeCompare(b.pincode))
  .map((p) => `${p.name} (${p.pincode})`);

/**
 * Strict GPS resolver: Does NOT fabricate synthetic coordinates.
 * Returns null so callers must rely on genuine device GPS hardware.
 */
export function resolveLocationGps(_locationStr?: string): null {
  return null;
}

/**
 * Universal QR code cleaner & identifier extractor.
 * Matches web extractCleanQrId and backend controller parser.
 * Handles:
 *  - URL-encoded strings
 *  - Full URLs (e.g., https://offfline.in/q/WA-TEST-001, /qr/CAN-1234, /track/...)
 *  - Query parameters (e.g., ?qr_token=..., ?qr_id=..., ?code=...)
 *  - Batch CSV rows (e.g., "campId,orderId,batchId,plantId,serial,WA-TOKEN,url")
 *  - Raw codes (e.g., WA-123456, CAN-600001-99999)
 */
export function extractCleanQrId(raw: string): string {
  if (!raw) return '';
  let trimmed = String(raw).trim();
  try {
    trimmed = decodeURIComponent(trimmed);
  } catch (e) {}

  // Handle whole CSV rows
  if (trimmed.includes(',')) {
    const parts = trimmed.split(',').map((p) => p.trim());
    const matched = parts.find((p) => p.startsWith('WA-') || p.startsWith('CAN-') || p.includes('/q/'));
    if (matched) trimmed = matched;
  }

  if (trimmed.includes('/q/')) {
    const parts = trimmed.split('/q/');
    trimmed = parts[parts.length - 1];
  } else if (trimmed.includes('/qr/')) {
    const parts = trimmed.split('/qr/');
    trimmed = parts[parts.length - 1];
  } else if (trimmed.includes('/track/')) {
    const parts = trimmed.split('/track/');
    trimmed = parts[parts.length - 1];
  } else if (trimmed.includes('/c/')) {
    const parts = trimmed.split('/c/');
    trimmed = parts[parts.length - 1];
  } else if (trimmed.includes('/can/')) {
    const parts = trimmed.split('/can/');
    trimmed = parts[parts.length - 1];
  } else if (trimmed.includes('qr_token=')) {
    const match = trimmed.match(/qr_token=([^&]+)/);
    if (match) trimmed = match[1];
  } else if (trimmed.includes('qr_id=')) {
    const match = trimmed.match(/qr_id=([^&]+)/);
    if (match) trimmed = match[1];
  } else if (trimmed.includes('can_id=')) {
    const match = trimmed.match(/can_id=([^&]+)/);
    if (match) trimmed = match[1];
  } else if (trimmed.includes('code=')) {
    const match = trimmed.match(/code=([^&]+)/);
    if (match) trimmed = match[1];
  }

  return trimmed.split('?')[0].split('#')[0].replace(/^[/#?]+/, '').replace(/[/#?]+$/, '').trim();
}

/**
 * Universal canonical QR URL generator.
 * Single source of truth for can QR representations across all dashboards.
 * Maps any input (raw ID, partial URL, token, full URL) to the canonical URL format:
 * https://offfline.in/q/<cleanId>
 */
export function toCanonicalQrUrl(raw: string): string {
  const cleanId = extractCleanQrId(raw);
  if (!cleanId) return '';
  return `https://offfline.in/q/${cleanId}`;
}

/**
 * Validate that an identifier represents a syntactically valid QR code or URL
 */
export function isValidQrId(raw: string): boolean {
  const cleanId = extractCleanQrId(raw);
  return typeof cleanId === 'string' && cleanId.length >= 3;
}

