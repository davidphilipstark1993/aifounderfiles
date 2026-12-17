import type { APIRoute, GetStaticPaths } from 'astro';
import { getPublishedPosts } from '../../../lib/blog';
import { renderBlogOg } from '../../../lib/og';

export const getStaticPaths = (async () => {
  const posts = await getPublishedPosts();
  return posts.map((p) => ({ params: { slug: p.id }, props: { title: p.data.title } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const png = await renderBlogOg({ title: props.title });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
