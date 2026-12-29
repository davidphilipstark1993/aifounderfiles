// The "Copy this" block near the end of each Founder File: one idea and one workflow guide that fit the file.
// Only real topic matches go here. A file with no match, or whose match isn't published yet, links to the
// section index instead, so adding a guide later only needs a line here (or nothing, if it's already listed).
import { entityUrl, getLive } from './entities';

const PICKS: Record<string, { idea?: string; solution?: string }> = {
  'danny-postma-headshotpro': { idea: 'ai-micro-saas-wrapper' },
  'hassan-el-mghari': { idea: 'ai-micro-saas-wrapper' },
  'maarten-road-exemptions': { idea: 'no-code-ai-automation-agency' },
  'maor-shlomo-base44': { idea: 'ai-micro-saas-wrapper' },
  'marc-lou-portfolio': { idea: 'ai-micro-saas-wrapper' },
  'pieter-levels': { idea: 'ai-micro-saas-wrapper' },
  'sabrina-ramonov-blotato': { idea: 'ai-micro-saas-wrapper', solution: 'newsletter-content-workflows' },
  'tony-dinh-typingmind': { idea: 'ai-micro-saas-wrapper' },
  'winston-weinberg': { idea: 'ai-micro-saas-wrapper' },
  'yasser-elsaid-chatbase': { idea: 'ai-micro-saas-wrapper', solution: 'customer-enquiry-handling' },
};

export async function copyThisLinks(fileId: string): Promise<{ label: string; href: string; text: string }[]> {
  const pick = PICKS[fileId] ?? {};
  const idea = (await getLive('ideas')).find((e) => e.id === pick.idea);
  const solution = (await getLive('solutions')).find((e) => e.id === pick.solution);
  return [
    idea ? { label: 'The idea', href: entityUrl(idea), text: idea.data.title } : { label: 'The idea', href: '/ideas/', text: 'Browse AI business ideas, with costs and risks' },
    solution ? { label: 'The workflow', href: entityUrl(solution), text: solution.data.title } : { label: 'The workflow', href: '/solutions/', text: 'Browse our AI workflow guides' },
    { label: 'Done with you', href: '/services/', text: 'See our AI operations services' },
  ];
}
