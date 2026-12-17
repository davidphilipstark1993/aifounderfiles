// Reads product frontmatter at runtime (bundled with the functions via vercel.json includeFiles).
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

export interface CatalogProduct {
  slug: string;
  title: string;
  status: string;
  deliveryFile?: string;
}

export function productBySlug(slug: string, dir = path.join(process.cwd(), 'src/content/products')): CatalogProduct | null {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  const file = path.join(dir, `${slug}.md`);
  if (!fs.existsSync(file)) return null;
  const { data } = matter(fs.readFileSync(file, 'utf8'));
  return { slug, title: String(data.title ?? slug), status: String(data.status ?? 'draft'), deliveryFile: data.deliveryFile ? String(data.deliveryFile) : undefined };
}
