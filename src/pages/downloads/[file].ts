// Free templates that belong to a blog post. A file is published only while its post is live, so a draft's
// template can't be downloaded early. Built by scripts/templates/.
import fs from 'node:fs';
import type { APIRoute, GetStaticPaths } from 'astro';
import { getPublishedPosts } from '../../lib/blog';

const DIR = 'src/assets/downloads';
const FILES = [
  { file: 'damp-mould-report-log.xlsx', post: 'damp-mould-report-log-letting-agents', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  { file: 'damp-mould-report-log.pdf', post: 'damp-mould-report-log-letting-agents', type: 'application/pdf' },
];

export const getStaticPaths = (async () => {
  const live = new Set((await getPublishedPosts()).map((p) => p.id));
  return FILES.filter((f) => live.has(f.post)).map((f) => ({ params: { file: f.file }, props: { type: f.type } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params, props }) => new Response(new Uint8Array(fs.readFileSync(`${DIR}/${params.file}`)), { headers: { 'Content-Type': props.type } });
