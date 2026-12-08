import type { UserRole } from './index';

/** Section the backend could not produce; the rest of the payload is still valid. */
export interface SectionError {
  error: 'SECTION_UNAVAILABLE' | string;
}

export interface BootstrapNavItem {
  key: string;
  label: string;
  path?: string;
  icon?: string;
  badge?: number;
  children?: BootstrapNavItem[];
}

export interface BootstrapLabel {
  label: string;
  tone?: string;
}

export interface BootstrapPayload {
  success?: boolean;
  version?: string;
  generated_at?: string;
  session?: { id?: string; role?: UserRole; name?: string; email?: string; status?: string; avatar_url?: string; company_name?: string } | SectionError;
  permissions?: string[] | SectionError;
  route_access?: string[] | SectionError;
  navigation?: BootstrapNavItem[] | SectionError;
  home?: { key: string } | SectionError;
  labels?: Record<string, Record<string, BootstrapLabel>> | SectionError;
  options?: Record<string, any> | SectionError;
  pricing?: Record<string, any> | SectionError;
  dashboard?: Record<string, any> | SectionError;
  counters?: { notifications_unread?: number; pending_actions?: number } | SectionError;
  feature_flags?: Record<string, boolean> | SectionError;
}

export type BootstrapSectionName = Exclude<keyof BootstrapPayload, 'success' | 'version' | 'generated_at'>;

export function isSectionError(value: unknown): value is SectionError {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && typeof (value as any).error === 'string';
}
