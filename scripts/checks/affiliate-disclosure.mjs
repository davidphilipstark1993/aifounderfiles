// Every built page that links to /go/ (an affiliate redirect) must show the affiliate disclosure box,
// marked with data-affiliate-disclosure, before the first /go/ link. CAP Code / ASA and FTC rules.
import { builtPages, report } from '../lib/dist.mjs';

export function disclosureProblems(html) {
  const firstGo = html.search(/href="(?:https:\/\/aifounderfiles\.com)?\/go\//);
  if (firstGo === -1) return [];
  const box = html.search(/data-affiliate-disclosure/);
  if (box === -1) return ['links to /go/ but has no affiliate disclosure'];
  if (box > firstGo) return ['the affiliate disclosure comes after the first affiliate link'];
  const links = [...html.matchAll(/<a\b[^>]*href="(?:https:\/\/aifounderfiles\.com)?\/go\/[^"]*"[^>]*>/g)].map((m) => m[0]);
  return links.filter((a) => !/rel="[^"]*sponsored/.test(a)).map(() => 'an affiliate link is missing rel="sponsored"');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const errors = builtPages().flatMap((p) => disclosureProblems(p.html).map((e) => `${p.urlPath}: ${e}`));
  report('affiliate-disclosure', errors);
}
