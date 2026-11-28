import type { Database } from './database.types';

type Tables = Database['public']['Tables'];
export type Player = Tables['players']['Row'];
export type Challenge = Tables['challenges']['Row'];
export type Absence = Tables['absences']['Row'];
export type RankHistory = Tables['rank_history']['Row'];
export type Settings = Tables['league_settings']['Row'];
export type PlayerStatus = Database['public']['Enums']['player_status'];
export type ChallengeStatus = Database['public']['Enums']['challenge_status'];

/** Ligde sırası olan durumlar. */
export const RANKED: PlayerStatus[] = ['aktif', 'tatilde', 'kirmizi'];

export const OPEN_CHALLENGE: ChallengeStatus[] = ['bekliyor', 'kabul', 'skor_onay_bekliyor', 'itirazli', 'ceza_onay_bekliyor'];
