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
  signatureDataUrl: string | null;
  disputeFlag: boolean;
  disputeReason: string | null;
  dieselLiters: number | null;
  dieselCostPaise: number | null;
  createdAt: string;
}

const db = SQLite.openDatabaseSync('dharti_operator_offline.db');

db.execSync(`
  create table if not exists offline_job_queue (
    offline_client_id text primary key not null,
    payload_json text not null,
    created_at text not null
  );
`);

export function enqueueOfflineJob(payload: OfflineJobPayload): void {
  db.runSync(
    'insert or replace into offline_job_queue (offline_client_id, payload_json, created_at) values (?, ?, ?)',
    payload.offlineClientId,
    JSON.stringify(payload),
    payload.createdAt,
  );
}

export function listOfflineJobs(): OfflineJobPayload[] {
  const rows = db.getAllSync<{ payload_json: string }>(
    'select payload_json from offline_job_queue order by created_at asc',
  );
  return rows.map((r) => JSON.parse(r.payload_json) as OfflineJobPayload);
}

export function removeOfflineJob(offlineClientId: string): void {
  db.runSync('delete from offline_job_queue where offline_client_id = ?', offlineClientId);
}
