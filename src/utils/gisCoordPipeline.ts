/**
 * C-Stage 5-Step Provenance-Tracked Seed Data Pipeline & GIS Coordinate Normalizer.
 *
 * Implements:
 *  - WGS-84 (GPS / OSM) <-> GCJ-02 (WeChat <map> / AMap / Tencent) <-> BD-09 conversion
 *  - Haversine surface distance calculation (meters)
 *  - 4-Check Seed Pipeline Consistency Auditor:
 *      1. Geofence bounding-box validation (post GCJ-02 normalization)
 *      2. Foreign-key referential integrity check
 *      3. Media URL reachability/format check
 *      4. Provenance completeness (L1_CLIENT_TRACE / L2_THESIS_RULE / L3_PUBLIC_POI + confidence) + SHA-256 batch digest
 *  - PostgreSQL + PostGIS seed SQL exporter
 */

export type GisCrs = 'WGS-84' | 'GCJ-02' | 'BD-09';
export type SeedSourceTier = 'L1_CLIENT_TRACE' | 'L2_THESIS_RULE' | 'L3_PUBLIC_POI';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GeofenceBBox {
  name: string;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface RawSeedPoiRecord {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rawCrs: GisCrs;
  sourceTier: SeedSourceTier;
  sourceUri: string;
  confidence: number;
  mediaUrl?: string;
  referencedPoiIds?: string[];
  ingestedAt?: string;
}

export interface NormalizedSeedPoiRecord extends RawSeedPoiRecord {
  gcj02Lat: number;
  gcj02Lng: number;
  shiftMeters: number;
  withinGeofence: boolean;
  fkValid: boolean;
  mediaValid: boolean;
  provenanceValid: boolean;
  issues: string[];
}

export interface SeedAuditReport {
  totalRecords: number;
  passedRecords: number;
  geofencePassCount: number;
  fkPassCount: number;
  mediaPassCount: number;
  provenancePassCount: number;
  integrityPct: number;
  avgShiftMeters: number;
  batchSha256: string;
  records: NormalizedSeedPoiRecord[];
}

const PI = Math.PI;
const AXIS_A = 6378245.0; // Krasovsky 1940 semi-major axis
const EE = 0.00669342162296594323; // Eccentricity squared
const X_PI = (PI * 3000.0) / 180.0;

export function outOfChina(lat: number, lng: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
}

function transformLat(x: number, y: number): number {
  let ret =
    -100.0 +
    2.0 * x +
    3.0 * y +
    0.2 * y * y +
    0.1 * x * y +
    0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret =
    300.0 +
    x +
    2.0 * y +
    0.1 * x * x +
    0.1 * x * y +
    0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0;
  return ret;
}

/** Convert WGS-84 (GPS / OpenStreetMap) to GCJ-02 (WeChat <map> / AMap / Tencent) */
export function wgs84ToGcj02(lat: number, lng: number): GeoPoint {
  if (outOfChina(lat, lng)) return { lat, lng };
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLng = transformLng(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((AXIS_A * (1 - EE)) / (magic * sqrtMagic)) * PI);
  dLng = (dLng * 180.0) / ((AXIS_A / sqrtMagic) * Math.cos(radLat) * PI);
  return {
    lat: Number((lat + dLat).toFixed(6)),
    lng: Number((lng + dLng).toFixed(6)),
  };
}

/** Convert GCJ-02 back to WGS-84 (iterative 2-step refinement for sub-meter inverse precision) */
export function gcj02ToWgs84(lat: number, lng: number): GeoPoint {
  if (outOfChina(lat, lng)) return { lat, lng };
  let curLat = lat;
  let curLng = lng;
  for (let i = 0; i < 3; i += 1) {
    const forward = wgs84ToGcj02(curLat, curLng);
    curLat += lat - forward.lat;
    curLng += lng - forward.lng;
  }
  return {
    lat: Number(curLat.toFixed(6)),
    lng: Number(curLng.toFixed(6)),
  };
}

/** Convert GCJ-02 to BD-09 (Baidu) */
export function gcj02ToBd09(lat: number, lng: number): GeoPoint {
  const z = Math.sqrt(lng * lng + lat * lat) + 0.00002 * Math.sin(lat * X_PI);
  const theta = Math.atan2(lat, lng) + 0.000003 * Math.cos(lng * X_PI);
  return {
    lat: Number((z * Math.sin(theta) + 0.006).toFixed(6)),
    lng: Number((z * Math.cos(theta) + 0.0065).toFixed(6)),
  };
}

/** Convert BD-09 (Baidu) to GCJ-02 */
export function bd09ToGcj02(lat: number, lng: number): GeoPoint {
  const x = lng - 0.0065;
  const y = lat - 0.006;
  const z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * X_PI);
  const theta = Math.atan2(y, x) - 0.000003 * Math.cos(x * X_PI);
  return {
    lat: Number((z * Math.sin(theta)).toFixed(6)),
    lng: Number((z * Math.cos(theta)).toFixed(6)),
  };
}

/** Normalize any supported CRS (WGS-84 / BD-09 / GCJ-02) to GCJ-02 */
export function normalizeToGcj02(lat: number, lng: number, crs: GisCrs): GeoPoint {
  if (crs === 'WGS-84') return wgs84ToGcj02(lat, lng);
  if (crs === 'BD-09') return bd09ToGcj02(lat, lng);
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

/** Haversine great-circle distance in meters */
export function haversineDistanceMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Number((2 * R * Math.asin(Math.sqrt(h))).toFixed(1));
}

/** Pure-JS SHA-256 (FIPS 180-4) so batch digests are deterministic synchronously in Browser + Node */
export function sha256HexSync(input: string): string {
  const utf8 = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = utf8.length * 8;
  const paddedLen = Math.ceil((utf8.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(utf8);
  padded[utf8.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (n: number, b: number) => (n >>> b) | (n << (32 - b));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export const DEFAULT_WESTLAKE_GEOFENCE: GeofenceBBox = {
  name: '杭州西湖核心景区围栏 (GCJ-02)',
  minLat: 30.205,
  maxLat: 30.285,
  minLng: 120.095,
  maxLng: 120.175,
};

export const SAMPLE_SEED_POI_RECORDS: RawSeedPoiRecord[] = [
  {
    id: 'poi-duanqiao',
    name: '断桥残雪',
    lat: 30.2591,
    lng: 120.1512,
    rawCrs: 'GCJ-02',
    sourceTier: 'L1_CLIENT_TRACE',
    sourceUri: 'trace://storage/pending_checkin_queue#item-01',
    confidence: 0.96,
    mediaUrl: '/api/v1/audio/poi-duanqiao/stream',
  },
  {
    id: 'poi-baidi',
    name: '白堤锦带桥',
    lat: 30.2598,
    lng: 120.1419,
    rawCrs: 'WGS-84',
    sourceTier: 'L3_PUBLIC_POI',
    sourceUri: 'osm://overpass/node/42819102',
    confidence: 0.84,
    mediaUrl: '/api/v1/audio/poi-baidi/stream',
    referencedPoiIds: ['poi-duanqiao'],
  },
  {
    id: 'poi-pinghuqiuyue',
    name: '平湖秋月',
    lat: 30.2543,
    lng: 120.1451,
    rawCrs: 'GCJ-02',
    sourceTier: 'L3_PUBLIC_POI',
    sourceUri: 'amap://v3/place/text?keywords=平湖秋月',
    confidence: 0.85,
    mediaUrl: '/api/v1/audio/poi-pinghuqiuyue/stream',
    referencedPoiIds: ['poi-baidi'],
  },
  {
    id: 'poi-gushan',
    name: '孤山公园·西泠印社',
    lat: 30.2535,
    lng: 120.1355,
    rawCrs: 'WGS-84',
    sourceTier: 'L2_THESIS_RULE',
    sourceUri: 'thesis://zhou2019/chapter4/route-graph',
    confidence: 0.88,
    mediaUrl: '/api/v1/audio/poi-gushan/stream',
    referencedPoiIds: ['poi-pinghuqiuyue'],
  },
];

/** Execute the 4-check seed consistency audit + GCJ-02 normalization + SHA-256 fingerprint */
export function runSeedPipelineAudit(
  rawRecords: RawSeedPoiRecord[],
  geofence: GeofenceBBox = DEFAULT_WESTLAKE_GEOFENCE
): SeedAuditReport {
  const validIdSet = new Set(rawRecords.map((r) => r.id));
  let geofencePassCount = 0;
  let fkPassCount = 0;
  let mediaPassCount = 0;
  let provenancePassCount = 0;
  let passedRecords = 0;
  let totalShift = 0;

  const records: NormalizedSeedPoiRecord[] = rawRecords.map((rec) => {
    const norm = normalizeToGcj02(rec.lat, rec.lng, rec.rawCrs);
    const shiftMeters = haversineDistanceMeters({ lat: rec.lat, lng: rec.lng }, norm);
    totalShift += shiftMeters;

    const withinGeofence =
      norm.lat >= geofence.minLat &&
      norm.lat <= geofence.maxLat &&
      norm.lng >= geofence.minLng &&
      norm.lng <= geofence.maxLng;
    const fkValid = (rec.referencedPoiIds ?? []).every((refId) => validIdSet.has(refId));
    const mediaValid =
      !rec.mediaUrl ||
      /^(https?:\/\/|\/api\/v\d+\/)/.test(rec.mediaUrl.trim());
    const provenanceValid =
      ['L1_CLIENT_TRACE', 'L2_THESIS_RULE', 'L3_PUBLIC_POI'].includes(rec.sourceTier) &&
      typeof rec.confidence === 'number' &&
      rec.confidence > 0 &&
      rec.confidence <= 1 &&
      Boolean(rec.sourceUri && rec.sourceUri.trim().length > 0);

    const issues: string[] = [];
    if (!withinGeofence) issues.push(`坐标 (${norm.lat}, ${norm.lng}) 越出围栏 ${geofence.name}`);
    if (!fkValid) issues.push('路线关联外键 referencedPoiIds 存在悬空引用');
    if (!mediaValid) issues.push(`媒体 URL 格式非法: ${rec.mediaUrl}`);
    if (!provenanceValid) issues.push('缺少合法的 source_tier / source_uri / confidence 溯源字段');

    if (withinGeofence) geofencePassCount += 1;
    if (fkValid) fkPassCount += 1;
    if (mediaValid) mediaPassCount += 1;
    if (provenanceValid) provenancePassCount += 1;
    if (issues.length === 0) passedRecords += 1;

    return {
      ...rec,
      gcj02Lat: norm.lat,
      gcj02Lng: norm.lng,
      shiftMeters,
      withinGeofence,
      fkValid,
      mediaValid,
      provenanceValid,
      issues,
    };
  });

  const totalRecords = records.length;
  const integrityPct =
    totalRecords > 0 ? Number(((passedRecords / totalRecords) * 100).toFixed(1)) : 100;
  const avgShiftMeters =
    totalRecords > 0 ? Number((totalShift / totalRecords).toFixed(1)) : 0;

  const canonicalBatch = JSON.stringify(
    records.map((r) => ({
      id: r.id,
      gcj02Lat: r.gcj02Lat,
      gcj02Lng: r.gcj02Lng,
      sourceTier: r.sourceTier,
      confidence: r.confidence,
    }))
  );

  return {
    totalRecords,
    passedRecords,
    geofencePassCount,
    fkPassCount,
    mediaPassCount,
    provenancePassCount,
    integrityPct,
    avgShiftMeters,
    batchSha256: sha256HexSync(canonicalBatch),
    records,
  };
}

/** Generate executable PostgreSQL + PostGIS seed SQL with provenance columns */
export function generatePostgisSeedSql(audit: SeedAuditReport): string {
  const header = [
    `-- RCV Seed Pipeline PostGIS Import SQL`,
    `-- Batch SHA-256: ${audit.batchSha256}`,
    `-- Records: ${audit.totalRecords} | Integrity: ${audit.integrityPct}%`,
    `-- Coordinate Standard: GCJ-02 (WeChat <map> aligned)`,
    ``,
    `BEGIN;`,
  ];

  const inserts = audit.records.map((r) => {
    const esc = (s: string) => s.replace(/'/g, "''");
    return `INSERT INTO poi_nodes (id, name, lat, lng, geom, source_tier, confidence, payload)
VALUES ('${esc(r.id)}', '${esc(r.name)}', ${r.gcj02Lat}, ${r.gcj02Lng}, ST_SetSRID(ST_MakePoint(${r.gcj02Lng}, ${r.gcj02Lat}), 4326), '${r.sourceTier}', ${r.confidence.toFixed(3)}, '${esc(JSON.stringify({ rawCrs: r.rawCrs, sourceUri: r.sourceUri, mediaUrl: r.mediaUrl ?? null }))}'::jsonb)
ON CONFLICT (id) DO UPDATE SET lat = EXCLUDED.lat, lng = EXCLUDED.lng, geom = EXCLUDED.geom, updated_at = NOW();`;
  });

  return [...header, ...inserts, `COMMIT;`].join('\n\n');
}
