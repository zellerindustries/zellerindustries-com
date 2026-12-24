export function sanitize(s: string): string {
  const t = document.createElement('div');
  t.textContent = s;
  return t.innerHTML;
}
