import type { Round } from '../core/types.js';

export interface AnswerBody {
  body: string;
  claims?: { statement?: string | null; reversal_condition?: string | null }[];
}

// hash_match is reserved for a successor to v1.
export type AttestBody =
  | { method: 'verbatim_confirm'; result: 'confirmed' | 'mismatch'; source_hash?: never }
  | { method: 'hash_match'; result: 'confirmed' | 'mismatch'; source_hash: string };

export interface SynthesisBody {
  reception_summary: string;
  cited_materials: { material_ref: string }[];
  agreements: string[];
  minority_opinions: { seat_id: string; opinion: string }[];
  unverified_items: ({
    seat_id: string;
    packet_id: string;
    state: string;
  } & (
    | { source: 'chair'; missing?: never }
    | { source: 'core'; missing: ('claims' | 'statement' | 'reversal_condition')[] }
  ))[];
  declared_missing_records: { seat_id: string; packet_id: string; note: string }[];
  reversal_conditions: { claim: string; condition: string; source_seat: string }[];
  recommendation: string | null;
}

export interface PacketBodies {
  agenda: { topic: string; shared_materials: string[] };
  answer: AnswerBody;
  critique: AnswerBody;
  flash: { body: string; basis: string };
  gate_decision: {
    result: 'pass' | 'fail';
    rationale: string;
    resolved_points: string[];
    unresolved_points: string[];
    next_round_scope: string[];
  };
  synthesis: SynthesisBody;
  attest: AttestBody;
  note: { text: string };
}

export type PacketKind = keyof PacketBodies;

type PacketLocation<K extends PacketKind> =
  K extends 'agenda' | 'synthesis' | 'note' ? { round: null; seat_id: null }
    : K extends 'gate_decision' ? { round: 'R1'; seat_id: null }
    : { round: K extends 'critique' ? 'R1' : Round; seat_id: string };

export type HashablePacketHeader<K extends PacketKind = PacketKind> = {
  meeting_id: string;
  kind: K;
  created_at: string;
  supersedes: K extends 'attest' ? null : string | null;
} & PacketLocation<K>;

export type PacketHeader<K extends PacketKind = PacketKind> = HashablePacketHeader<K> & {
  packet_id: string;
  packet_sha: string;
};

export type Packet = {
  [K in PacketKind]: { header: PacketHeader<K>; body: PacketBodies[K] };
}[PacketKind];

export type PacketHashInput = {
  [K in PacketKind]: {
    header: HashablePacketHeader<K> & {
      packet_id?: string;
      packet_sha?: string;
      seq?: number;
    };
    body: PacketBodies[K];
  };
}[PacketKind];
