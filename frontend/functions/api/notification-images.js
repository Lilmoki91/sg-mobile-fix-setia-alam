// Signed uploads for notification banners; never add these images to the shop gallery.
import { adminAuthenticated, origin, fail, json } from '../../lib/auth-server.js';
import { cloudinary, validateFile } from './gallery/[[path]].js';

const MAX_BYTES = 5 * 1024 * 1024;

export async function onRequest({ request, env }) {
  try {
    if (request.method !== 'POST') return json({ error: 'Kaedah tidak dibenarkan.' }, 405, { Allow: 'POST' });
    origin(request);
    if (!await adminAuthenticated(request, env)) fail('Sesi tamat. Sila log masuk sebagai admin.', 401);
    const contentType = request.headers.get('Content-Type') || '';
    if (!contentType.startsWith('multipart/form-data;')) fail('Fail gambar diperlukan.', 415);
    if (Number(request.headers.get('Content-Length') || 0) > MAX_BYTES + 65536) fail('Permintaan terlalu besar.', 413);
    const reader = request.body?.getReader();
    if (!reader) fail('Fail gambar diperlukan.');
    const chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES + 65536) { await reader.cancel(); fail('Permintaan terlalu besar.', 413); }
      chunks.push(value);
    }
    let form;
    try {
      form = await new Response(new Blob(chunks), { headers: { 'Content-Type': contentType } }).formData();
    } catch { fail('Data muat naik tidak sah.'); }
    const file = form.get('file');
    await validateFile(file);
    const publicId = `store-notifications/${crypto.randomUUID()}`;
    const uploaded = await cloudinary(env, 'upload', {
      public_id: publicId, overwrite: 'false', upload_preset: env.CLOUDINARY_GALLERY_PRESET
    }, file);
    if (uploaded.public_id !== publicId || uploaded.resource_type !== 'image'
        || !['jpg', 'jpeg', 'png', 'webp'].includes(uploaded.format)
        || !(uploaded.bytes > 0 && uploaded.bytes <= MAX_BYTES)
        || !uploaded.secure_url?.startsWith(`https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/`)) {
      try { await cloudinary(env, 'destroy', { public_id: uploaded.public_id === publicId ? publicId : publicId, invalidate: 'true' }); }
      catch (error) { console.error('Notification image cleanup required:', publicId, error.message); }
      fail('Hasil muat naik tidak sah. Semak preset Cloudinary.', 502);
    }
    return json({ imageUrl: uploaded.secure_url });
  } catch (error) {
    if (!error.status) console.error('Notification upload failed:', error.message);
    return json({ error: error.status ? error.message : 'Muat naik gagal. Semak konfigurasi backend.' }, error.status || 500);
  }
}
