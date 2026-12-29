/**
 * Which email addresses belong to the college.
 * ALLOWED_EMAIL_DOMAINS="ljku.edu.in,other-college.ac.in" (subdomains such as mail.ljku.edu.in match).
 */
const DEFAULT_COLLEGE_DOMAIN = 'ljku.edu.in';

/** The configured college domains, or [] when none are configured. */
export function configuredEmailDomains(env: Record<string, string | undefined> = process.env): string[] {
  return (env.ALLOWED_EMAIL_DOMAINS || '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

/** The college domains, never empty: ljku.edu.in when nothing is configured. */
export function collegeEmailDomains(env: Record<string, string | undefined> = process.env): string[] {
  const configured = configuredEmailDomains(env);
  return configured.length ? configured : [DEFAULT_COLLEGE_DOMAIN];
}

export function emailHasDomain(email: string, domains: string[]): boolean {
  const domain = String(email || '').trim().toLowerCase().split('@')[1] || '';
  return domains.some((d) => domain === d || domain.endsWith(`.${d}`));
}
