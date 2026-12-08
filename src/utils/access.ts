import type { BootstrapPayload } from '../types/bootstrap';

/**
 * The ONE place the app decides what the signed-in role may see or do. Everything comes from the
 * backend bootstrap (`permissions`, `route_access`, `navigation`); no role name is compared anywhere.
 * This is presentation gating only: the backend re-checks every request.
 */
export type MobileSurface = 'plant' | 'distributor';

export interface Access {
  /** Backend permission string, e.g. "scan:create". */
  can: (permission: string) => boolean;
  /** "METHOD /path" the role may call, e.g. "POST /work-orders/:id/accept". Concrete ids match `:param` segments. */
  route: (methodAndPath: string) => boolean;
  /** Navigation entry key the backend gave this role, e.g. "notifications". */
  nav: (key: string) => boolean;
  /** Which mobile experience this session gets, or null when the mobile app is not for it. */
  surface: MobileSurface | null;
  /** True once the bootstrap carried a permission list at all. */
  loaded: boolean;
}

function list<T>(value: T[] | { error: string } | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

function normalise(route: string): { method: string; segments: string[] } {
  const [method = '', rawPath = ''] = route.trim().split(/\s+/, 2);
  const path = rawPath.split('?')[0].replace(/^\/api\/v\d+/, '').replace(/\/+$/, '');
  return { method: method.toUpperCase(), segments: path.split('/').filter(Boolean) };
}

function matches(pattern: string, wanted: { method: string; segments: string[] }): boolean {
  const p = normalise(pattern);
  if (p.method !== wanted.method || p.segments.length !== wanted.segments.length) return false;
  return p.segments.every((seg, i) => seg === wanted.segments[i] || seg.startsWith(':') || wanted.segments[i].startsWith(':'));
}

export function createAccess(payload: BootstrapPayload | null | undefined): Access {
  const permissions = new Set(list(payload?.permissions as string[] | undefined));
  const routes = list(payload?.route_access as string[] | undefined);
  const navKeys = new Set<string>();
  const walk = (items: any[]) => items.forEach((n) => {
    if (n?.key) navKeys.add(String(n.key));
    if (Array.isArray(n?.children)) walk(n.children);
  });
  const navigation = payload?.navigation;
  if (Array.isArray(navigation)) walk(navigation);

  const can = (permission: string) => permissions.has(permission);
  const route = (methodAndPath: string) => {
    const wanted = normalise(methodAndPath);
    return routes.some((r) => matches(r, wanted));
  };

  // The mobile app serves operators who scan (plant or distributor), never the admin console.
  let surface: MobileSurface | null = null;
  if (can('scan:create') && !can('admin:access')) {
    if (can('daily-output:manage')) surface = 'plant';
    else if (can('work-order:confirm')) surface = 'distributor';
  }

  return { can, route, nav: (key) => navKeys.has(key), surface, loaded: permissions.size > 0 };
}
