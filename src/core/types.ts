export type SeatConnection = 'cli' | 'api' | 'web' | 'local';
export type SeatClass = 'real' | 'perspective' | 'critic';

export type SharingPolicy =
  | 'no_share'
  | 'share_with_confirmation'
  | 'share_freely'
  | { kind: 'share_with_seat'; seat_ids: string[] };

export interface SeatConfig {
  seat_id: string;
  principal: string;
  connection: SeatConnection;
  seat_class?: SeatClass;
  persona_id?: string;
  role?: string;
  shared_materials?: string[];
  seat_specific_materials?: { id: string }[];
  sharing_policy?: SharingPolicy;
  tool_access?: 'none' | 'readonly_sandbox' | 'full';
  driver_principals?: string[];
  optional?: boolean;
  flash?: boolean;
  quota?: number;
}

export type StoredSeatConfig = SeatConfig & { quota: number };

export const seatClass = (seat: Pick<SeatConfig, 'seat_class' | 'persona_id'>): SeatClass =>
  seat.seat_class ?? (seat.persona_id === undefined ? 'real' : 'perspective');

const nonWebQuota = { default: 10, max: 20 } as const;
export const QUOTA_LIMITS = {
  cli: nonWebQuota,
  api: nonWebQuota,
  web: { default: 4, max: 6 },
  local: nonWebQuota,
} as const satisfies Record<SeatConnection, { default: number; max: number }>;

// The initial lifecycle has three configured rounds; directed rounds can continue the sequence.
export type Round = `R${number}` | 'P';
export const ROUNDS: readonly Round[] = ['R0', 'R1', 'R2'];

// BARRIER is an internal transition marker.
export const MEETING_STATES = [
  'CREATED', 'OPEN', 'BARRIER', 'GATE', 'SYNTHESIZING',
  'AWAITING_APPROVAL', 'APPROVED', 'REJECTED',
] as const;
export type MeetingState = (typeof MEETING_STATES)[number];

export interface RoundState {
  round: Round;
  phase: 'open' | 'frozen';
  opened_at: string;
  deadline_at: string | null;
  quorum: number | null;
}

export const RECEPTION_STATES = [
  'pending', 'transcribed_pending_attest', 'received', 'absent', 'waived',
] as const;
export type ReceptionState = (typeof RECEPTION_STATES)[number];

export const ERROR_CODES = [
  'invalid_argument', 'unauthorized', 'not_found', 'invalid_state',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export type CouncilError =
  | { code: 'invalid_state'; detail: Record<string, unknown> }
  | { code: Exclude<ErrorCode, 'invalid_state'>; detail?: unknown };

export const INSPECTION_STAGES = {
  format: 0,
  authorization: 1,
  argumentValidation: 2,
  referenceExistence: 3,
  state: 4,
} as const;
export type InspectionStage = (typeof INSPECTION_STAGES)[keyof typeof INSPECTION_STAGES];
