// /llms.txt: a plain-text guide to the site for AI search engines and assistants (llmstxt.org format).
import { fileUrl, getPublishedFiles } from '../lib/files';
import { blogUrl, getPublishedPosts } from '../lib/blog';
import { SITE } from '../lib/site';
import { entityUrl, getLive, guideUrl } from '../lib/entities';
import { SERVICES, OFFERED_TIERS, formatPrice } from '../lib/services';
import { OTHER_SITES } from '../lib/other-sites';

export async function GET() {
  const files = await getPublishedFiles();
  const posts = await getPublishedPosts();
  const tools = await getLive('tools');
  const comparisons = await getLive('comparisons');
  const solutions = await getLive('solutions');
  const guides = await getLive('guides');
  const abs = (p: string) => new URL(p, SITE.url).href;
  const lines = [
    `# ${SITE.name}`,
    '',
    `> ${SITE.description} Every figure is traced to a source and labelled by how sure we are of it.`,
    '',
    'Coverage is never paid for, sponsored content is always labelled, and a company that has paid us in the last 12 months is not eligible for coverage.',
    '',
    '## Key pages',
    `- [Founder Files archive](${abs('/archive/')}): every published deep dive`,
    `- [Founders](${abs('/founders/')}): founders who use AI to start and run businesses`,
    `- [Companies](${abs('/companies/')}): the businesses behind each file`,
    `- [Blog](${abs('/blog/')}): shorter analysis`,
    `- [Services](${abs('/services/')}): paid AI operations services for founders and small businesses: ${OFFERED_TIERS.map((t) => `${t.name} (${t.from ? 'from ' : ''}${formatPrice(t.price)}, ${t.priceNote})`).join('; ')}`,
    `- [Free AI time audit](${abs('/services/ai-time-audit/')}): tell us what admin takes your time and get an emailed list of the three jobs to automate first`,
    `- [AI for letting agents](${abs('/ai-for-letting-agents/')}): an offer for letting agents with its own terms. Free for 30 days, then £300 a month if it saves at least 5 hours a week. No minimum term`,
    `- [AI for trades](${abs('/ai-for-trades/')}): the Founding Client offer for trades. ${SERVICES.foundingClient.price}`,
    `- [Proof](${abs('/proof/')}): dated figures from businesses owned by the same owner as this site, including the £0s`,
    `- [Renovation enquiries](${abs('/proof/renovation-enquiries/')}): how the owner’s own renovation firm handles enquiries and quotes. Not a client result`,
    `- [AI Operations Retainer](${abs('/services/ai-operations-management/')}): paid monthly service that monitors, fixes and improves a small business’s AI workflows, offered only after a Build`,
    `- [AI Automation Opportunity Finder](${abs('/services/automation-calculator/')}): free tool that suggests a workflow, tools, setup difficulty and an estimated time range for repeated jobs, with editable assumptions`,
    `- [Editorial policy](${abs('/editorial-policy/')}): independence, sourcing, evidence labels and corrections`,
    `- [About](${abs('/about/')})`,
    '',
    '## Founder Files',
    ...files.map((f) => `- [${f.data.headline ?? f.data.title}](${abs(fileUrl(f))}): ${f.data.standfirst}`),
    '',
    '## Blog',
    ...posts.map((p) => `- [${p.data.title}](${abs(blogUrl(p))}): ${p.data.description}`),
    '',
    ...(tools.length
      ? ['## Tools', `- [AI tools founders use](${abs('/tools/')}): every tool, with sourced prices and pros and cons`, ...tools.map((t) => `- [${t.data.name}](${abs(entityUrl(t))}): ${t.data.summary}`), '']
      : []),
    ...(comparisons.length
      ? ['## Comparisons', `- [AI tool comparisons](${abs('/compare/')}): side-by-side comparisons, with every criterion sourced`, ...comparisons.map((c) => `- [${c.data.title}](${abs(entityUrl(c))}): ${c.data.description}`), '']
      : []),
    ...(solutions.length
      ? ['## Workflow and industry guides', ...solutions.map((s) => `- [${s.data.title}](${abs(entityUrl(s))}): ${s.data.description}`), '']
      : []),
    ...(guides.length ? ['## Guides', `- [AI for small business](${abs('/ai-for-business/')}): what AI is useful for in a small firm, and what to leave alone`, `- [AI automation for small businesses](${abs('/ai-automation/')}): where to start, what it costs and what to keep with a person`, `- [How to make money with AI](${abs('/make-money-with-ai/')}): the realistic routes, with sourced examples`, ...guides.map((g) => `- [${g.data.title}](${abs(guideUrl(g))}): ${g.data.description}`), ''] : []),
    '## Feeds',
    `- ${abs('/rss.xml')} (everything), ${abs('/files/rss.xml')} (Founder Files), ${abs('/blog/rss.xml')} (blog)`,
    '',
    '## Related sites',
    ...OTHER_SITES.map((s) => `- [${s.name}](${s.url}): run by the same publisher`),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
