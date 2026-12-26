import * as SQLite from 'expo-sqlite';

export interface OfflineJobPayload {
  offlineClientId: string;
  bookingId: string;
  operatorId: string;
  machineId: string;
  hourMeterStart: number;
  hourMeterEnd: number;
  stuckMinutes: number;
  stuckReason: string | null;
  actualAcres: number;
  localPhotoUri: string | null;
  localPhotoBase64?: string | null;
  signatureDataUrl: string | null;
  disputeFlag: boolean;
  disputeReason: string | null;
  dieselLiters: number | null;
  dieselCostPaise: number | null;
  createdAt: string;
}

const db = SQLite.openDatabaseSync('dharti_operator_offline.db');

// Migrate legacy table (keyed by offline_client_id) to one-row-per-booking_id and clean duplicates
db.execSync(`
  create table if not exists offline_job_queue (
    offline_client_id text primary key not null,
    payload_json text not null,
    created_at text not null
  );
  create table if not exists offline_job_queue_by_booking (
    booking_id text primary key not null,
    offline_client_id text not null,
    payload_json text not null,
    created_at text not null
  );
`);

const legacyRows = db.getAllSync<{ payload_json: string; created_at: string }>(
  'select payload_json, created_at from offline_job_queue order by created_at asc',
);
for (const row of legacyRows) {
  try {
    const parsed = JSON.parse(row.payload_json) as OfflineJobPayload;
    if (parsed.bookingId) {
      db.runSync(
        'insert or replace into offline_job_queue_by_booking (booking_id, offline_client_id, payload_json, created_at) values (?, ?, ?, ?)',
        parsed.bookingId,
        parsed.offlineClientId,
        row.payload_json,
        parsed.createdAt || row.created_at,
      );
    }
  } catch {
    // Ignore malformed legacy entry
  }
}
if (legacyRows.length > 0) {
  db.execSync('delete from offline_job_queue;');
}

export function enqueueOfflineJob(payload: OfflineJobPayload): void {
  db.runSync(
    'insert or replace into offline_job_queue_by_booking (booking_id, offline_client_id, payload_json, created_at) values (?, ?, ?, ?)',
    payload.bookingId,
    payload.offlineClientId,
    JSON.stringify(payload),
    payload.createdAt,
  );
}

export function listOfflineJobs(): OfflineJobPayload[] {
  const rows = db.getAllSync<{ payload_json: string }>(
    'select payload_json from offline_job_queue_by_booking order by created_at asc',
  );
  return rows.map((r) => JSON.parse(r.payload_json) as OfflineJobPayload);
}

export function removeOfflineJobByBooking(bookingId: string): void {
  db.runSync('delete from offline_job_queue_by_booking where booking_id = ?', bookingId);
}
