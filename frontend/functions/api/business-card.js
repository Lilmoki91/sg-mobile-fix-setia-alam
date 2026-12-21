import { adminAuthenticated } from '../../lib/auth-server.js';
import { cloudinary, validateFile } from './gallery/[[path]].js';

const KEY = 'settings:business-card';
const MAX_BYTES = 5 * 1024 * 1024;
const PREFIX = 'business-card/';
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
});
const publicCard = card => card ? { url: card.url, altMs: card.altMs, altEn: card.altEn, updatedAt: card.updatedAt } : null;

async function cleanup(env, publicId) {
  if (!publicId?.startsWith(PREFIX)) return;
  try { await cloudinary(env, 'destroy', { public_id: publicId, invalidate: 'true' }); }
  catch { console.error('Business card asset needs manual cleanup:', publicId); }
}

export async function onRequest({ request, env }) {
  let uploadedId = null;
  try {
    const url = new URL(request.url);
    if (!['GET', 'POST'].includes(request.method)) return json({ code: 'method' }, 405);
    if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) return json({ code: 'forbidden' }, 403);
    if ((request.method === 'POST' || url.searchParams.get('admin') === '1') && !await adminAuthenticated(request, env)) {
      return json({ code: 'session' }, 401);
    }
    if (!env.GALLERY_KV) return json({ code: 'configuration' }, 503);
    if (request.method === 'GET') return json({ card: publicCard(await env.GALLERY_KV.get(KEY, 'json')) });
    if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET || !env.CLOUDINARY_GALLERY_PRESET) {
      return json({ code: 'configuration' }, 503);
    }
    if (Number(request.headers.get('Content-Length') || 0) > MAX_BYTES + 65536) return json({ code: 'invalidImage' }, 413);
    if (!request.headers.get('Content-Type')?.startsWith('multipart/form-data')) return json({ code: 'invalidImage' }, 400);
    const body = await request.formData();
    const altMs = body.get('altMs');
    const altEn = body.get('altEn');
    if ([altMs, altEn].some(text => typeof text !== 'string' || !text.trim() || text.trim().length > 160)) {
      return json({ code: 'invalidText' }, 400);
    }
    const file = body.get('file');
    try { await validateFile(file); }
    catch { return json({ code: 'invalidImage' }, 400); }
    const publicId = `${PREFIX}${crypto.randomUUID()}`;
    const uploaded = await cloudinary(env, 'upload', {
      public_id: publicId, overwrite: 'false', upload_preset: env.CLOUDINARY_GALLERY_PRESET
    }, file);
    uploadedId = publicId;
    if (uploaded.public_id !== publicId || uploaded.resource_type !== 'image' ||
        !['jpg', 'jpeg', 'png', 'webp'].includes(uploaded.format) || !uploaded.bytes || uploaded.bytes > MAX_BYTES ||
        !uploaded.secure_url?.startsWith(`https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/`)) {
      throw new Error('Invalid uploaded asset');
    }
    const card = { url: uploaded.secure_url, publicId, altMs: altMs.trim(), altEn: altEn.trim(), updatedAt: new Date().toISOString() };
    await env.GALLERY_KV.put(KEY, JSON.stringify(card));
    uploadedId = null;
    // Keep older assets: KV propagation and concurrent readers may still reference them.
    return json({ card: publicCard(card) });
  } catch (error) {
    if (uploadedId) await cleanup(env, uploadedId);
    console.error('Business card backend failed:', error.message);
    return json({ code: 'backend' }, 500);
  }
}
