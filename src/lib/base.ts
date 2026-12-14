export function withBase(urlPath: string): string {
  if (!urlPath.startsWith('/') || urlPath.startsWith('//')) {
    return urlPath;
  }
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}${urlPath}`;
}
