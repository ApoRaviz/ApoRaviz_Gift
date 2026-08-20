import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';

const draftId = '57ffca61-b819-4cb2-8695-188df9257aed';
const mediaId = 'ef2deada-fac7-4335-a675-05fe6618a35b';
const now = new Date();
let draft = {
  id: draftId,
  status: 'DRAFT',
  occasionKey: 'birthday',
  templateKey: null,
  packageKey: null,
  title: '',
  message: '',
  eventDate: null,
  finaleMessage: '',
  draftExpiresAt: new Date(now.getTime() + 86_400_000).toISOString(),
  giftExpiresAt: null,
  publicSlug: null,
  media: [],
  serverNow: now.toISOString(),
};

const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const uploadSecret = 'mock-upload-secret';
const uploadParams = { eager: 'mock', overwrite: 'false', public_id: 'mock/public-id', timestamp: '1', type: 'authenticated' };

createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:4200');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return end(res, 204);
  if (req.url === '/v1/health') return json(res, { status: 'ok' });
  if (req.url === '/v1/drafts' && req.method === 'POST') return json(res, { ...draft, editToken: 'a'.repeat(43) }, 201);
  if (req.url === `/v1/drafts/${draftId}` && req.method === 'GET') return json(res, draft);
  if (req.url === `/v1/drafts/${draftId}` && req.method === 'PATCH') {
    draft = { ...draft, ...(await body(req)), serverNow: new Date().toISOString() };
    return json(res, draft);
  }
  if (req.url === `/v1/drafts/${draftId}/media-reservations` && req.method === 'POST') {
    return json(res, { mediaId, reservationExpiresAt: new Date(Date.now() + 600_000).toISOString(), upload: { uploadUrl: 'http://localhost:3000/upload', cloudName: 'mock', apiKey: 'mock', timestamp: 1, signature: signUpload(uploadParams), publicId: uploadParams.public_id, type: uploadParams.type, eager: uploadParams.eager, overwrite: false } }, 201);
  }
  if (req.url === '/upload' && req.method === 'POST') {
    const raw = (await rawBody(req)).toString('latin1');
    const received = Object.fromEntries(Object.keys(uploadParams).map((key) => [key, multipartField(raw, key)]));
    const signature = multipartField(raw, 'signature');
    if (Object.values(received).some((value) => value === null) || signature !== signUpload(received)) {
      return json(res, { error: { message: 'Invalid mock upload signature' } }, 401);
    }
    return json(res, { asset_id: 'mock' });
  }
  if (req.url === `/v1/drafts/${draftId}/media/${mediaId}/confirm` && req.method === 'POST') {
    draft = { ...draft, media: [{ id: mediaId, status: 'READY', fileName: 'memory.png', mimeType: 'image/png', bytes: 68, width: 1, height: 1, displayOrder: 0, previewUrl: pixel }] };
    return json(res, draft.media[0], 201);
  }
  if (req.url === `/v1/drafts/${draftId}/checkouts/mock` && req.method === 'POST') {
    return json(res, { id: '7ea9e58c-38d5-448f-b231-2110bbf2cad2', giftId: draftId, provider: 'mock', purpose: 'PURCHASE', status: 'SUCCEEDED', amountSatang: 12900, currency: 'THB', qrCodeUrl: null, failureReason: null, publicSlug: 'gift-demo', giftExpiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString() }, 201);
  }
  if (req.url === '/v1/gifts/gift-demo' && req.method === 'GET') {
    return json(res, { title: draft.title, message: draft.message, eventDate: draft.eventDate, finaleMessage: draft.finaleMessage, giftExpiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString(), template: { key: 'birthday-pastel', name: 'Pastel Confetti', occasionKey: 'birthday', layoutKey: 'story-reveal', stylePackKey: 'birthday-pastel', decorationPackKey: 'confetti', configVersion: 1, tokens: { background: '#fff7fb', surface: '#ffffff', primary: '#db2777', accent: '#f59e0b', text: '#4a2440' } }, media: [{ id: mediaId, width: 1, height: 1, displayOrder: 0, url: pixel }] });
  }
  return json(res, { message: 'not found' }, 404);
}).listen(3000, '127.0.0.1');

function json(res, value, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(value));
}

function end(res, status) {
  res.writeHead(status);
  res.end();
}

async function body(req) {
  return JSON.parse((await rawBody(req)).toString('utf8') || '{}');
}

async function rawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function multipartField(raw, name) {
  const match = raw.match(new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`));
  return match?.[1] ?? null;
}

function signUpload(params) {
  const payload = Object.entries(params).sort(([left], [right]) => left.localeCompare(right)).map(([key, value]) => `${key}=${value}`).join('&');
  return createHmac('sha256', uploadSecret).update(payload).digest('hex');
}
