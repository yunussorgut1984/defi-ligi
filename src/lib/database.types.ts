export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      absences: {
        Row: {
          cancelled_at: string | null
          created_at: string
          created_by: string | null
          ended_at: string | null
          ends_at: string | null
          id: string
          kind: Database["public"]["Enums"]["absence_kind"]
          planned_start: string | null
          player_id: string
          season_start_year: number
          started_at: string | null
        }
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          ends_at?: string | null
          id?: string
          kind: Database["public"]["Enums"]["absence_kind"]
          planned_start?: string | null
          player_id: string
          season_start_year: number
          started_at?: string | null
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          ends_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["absence_kind"]
          planned_start?: string | null
          player_id?: string
          season_start_year?: number
          started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "absences_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "absences_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_log: {
        Row: {
          action: string
          admin_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          id: number
          note: string | null
          target_id: string | null
          target_table: string | null
        }
        Insert: {
          action: string
          admin_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: never
          note?: string | null
          target_id?: string | null
          target_table?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: never
          note?: string | null
          target_id?: string | null
          target_table?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_log_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          admin_id: string | null
          body: string
          created_at: string
          id: number
          recipients: number
          title: string
        }
        Insert: {
          admin_id?: string | null
          body: string
          created_at?: string
          id?: never
          recipients?: number
          title: string
        }
        Update: {
          admin_id?: string | null
          body?: string
          created_at?: string
          id?: never
          recipients?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          accepted_at: string | null
          admin_note: string | null
          auto_confirmed: boolean
          challenger_id: string
          confirm_by: string | null
          created_at: string
          created_by_admin: string | null
          defender_id: string
          defender_must_accept: boolean
          id: string
          play_by: string | null
          resolved_at: string | null
          respond_by: string
          result_type: Database["public"]["Enums"]["result_type"] | null
          score_entered_at: string | null
          score_entered_by: string | null
          season_start_year: number | null
          sent_at: string
          sets: number[] | null
          status: Database["public"]["Enums"]["challenge_status"]
          winner_id: string | null
        }
        Insert: {
          accepted_at?: string | null
          admin_note?: string | null
          auto_confirmed?: boolean
          challenger_id: string
          confirm_by?: string | null
          created_at?: string
          created_by_admin?: string | null
          defender_id: string
          defender_must_accept?: boolean
          id?: string
          play_by?: string | null
          resolved_at?: string | null
          respond_by: string
          result_type?: Database["public"]["Enums"]["result_type"] | null
          score_entered_at?: string | null
          score_entered_by?: string | null
          season_start_year?: number | null
          sent_at: string
          sets?: number[] | null
          status?: Database["public"]["Enums"]["challenge_status"]
          winner_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          admin_note?: string | null
          auto_confirmed?: boolean
          challenger_id?: string
          confirm_by?: string | null
          created_at?: string
          created_by_admin?: string | null
          defender_id?: string
          defender_must_accept?: boolean
          id?: string
          play_by?: string | null
          resolved_at?: string | null
          respond_by?: string
          result_type?: Database["public"]["Enums"]["result_type"] | null
          score_entered_at?: string | null
          score_entered_by?: string | null
          season_start_year?: number | null
          sent_at?: string
          sets?: number[] | null
          status?: Database["public"]["Enums"]["challenge_status"]
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "challenges_challenger_id_fkey"
            columns: ["challenger_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_created_by_admin_fkey"
            columns: ["created_by_admin"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_defender_id_fkey"
            columns: ["defender_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_score_entered_by_fkey"
            columns: ["score_entered_by"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      consents: {
        Row: {
          accepted_at: string
          id: number
          player_id: string
          text_version: string
        }
        Insert: {
          accepted_at?: string
          id?: never
          player_id: string
          text_version: string
        }
        Update: {
          accepted_at?: string
          id?: never
          player_id?: string
          text_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "consents_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      league_settings: {
        Row: {
          challenge_range: number
          end_of_season_blackout_days: number
          id: number
          league_paused: boolean
          no_show_penalty: number
          play_days: number
          red_initial_drop: number
          red_weekly_drop: number
          require_admin_mfa: boolean
          response_hour: number
          rules_text: string
          season_end_month: number
          season_start_month: number
          updated_at: string
          vacation_days: number
          vacations_per_season: number
        }
        Insert: {
          challenge_range?: number
          end_of_season_blackout_days?: number
          id?: number
          league_paused?: boolean
          no_show_penalty?: number
          play_days?: number
          red_initial_drop?: number
          red_weekly_drop?: number
          require_admin_mfa?: boolean
          response_hour?: number
          rules_text?: string
          season_end_month?: number
          season_start_month?: number
          updated_at?: string
          vacation_days?: number
          vacations_per_season?: number
        }
        Update: {
          challenge_range?: number
          end_of_season_blackout_days?: number
          id?: number
          league_paused?: boolean
          no_show_penalty?: number
          play_days?: number
          red_initial_drop?: number
          red_weekly_drop?: number
          require_admin_mfa?: boolean
          response_hour?: number
          rules_text?: string
          season_end_month?: number
          season_start_month?: number
          updated_at?: string
          vacation_days?: number
          vacations_per_season?: number
        }
        Relationships: []
      }
      match_schedules: {
        Row: {
          challenge_id: string
          court: string | null
          proposed_by: string
          starts_at: string
          status: string
          updated_at: string
        }
        Insert: {
          challenge_id: string
          court?: string | null
          proposed_by: string
          starts_at: string
          status?: string
          updated_at?: string
        }
        Update: {
          challenge_id?: string
          court?: string | null
          proposed_by?: string
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_schedules_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: true
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_schedules_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          data: Json
          dedupe_key: string | null
          id: number
          kind: string
          player_id: string
          push_sent_at: string | null
          read_at: string | null
          title: string
        }
        Insert: {
          body: string
          created_at?: string
          data?: Json
          dedupe_key?: string | null
          id?: never
          kind: string
          player_id: string
          push_sent_at?: string | null
          read_at?: string | null
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          data?: Json
          dedupe_key?: string | null
          id?: never
          kind?: string
          player_id?: string
          push_sent_at?: string | null
          read_at?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      open_challenge_locks: {
        Row: {
          challenge_id: string
          player_id: string
        }
        Insert: {
          challenge_id: string
          player_id: string
        }
        Update: {
          challenge_id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "open_challenge_locks_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_challenge_locks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_contacts: {
        Row: {
          email: string | null
          phone: string | null
          player_id: string
        }
        Insert: {
          email?: string | null
          phone?: string | null
          player_id: string
        }
        Update: {
          email?: string | null
          phone?: string | null
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_contacts_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          full_name: string
          id: string
          is_founder: boolean
          rank: number | null
          role: Database["public"]["Enums"]["player_role"]
          status: Database["public"]["Enums"]["player_status"]
          user_id: string | null
          vacation_delayed: boolean
          waiting_until: string | null
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          full_name: string
          id?: string
          is_founder?: boolean
          rank?: number | null
          role?: Database["public"]["Enums"]["player_role"]
          status?: Database["public"]["Enums"]["player_status"]
          user_id?: string | null
          vacation_delayed?: boolean
          waiting_until?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          full_name?: string
          id?: string
          is_founder?: boolean
          rank?: number | null
          role?: Database["public"]["Enums"]["player_role"]
          status?: Database["public"]["Enums"]["player_status"]
          user_id?: string | null
          vacation_delayed?: boolean
          waiting_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "players_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          platform: string | null
          player_id: string
          token: string
          updated_at: string
        }
        Insert: {
          platform?: string | null
          player_id: string
          token: string
          updated_at?: string
        }
        Update: {
          platform?: string | null
          player_id?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      rank_history: {
        Row: {
          actor_id: string | null
          challenge_id: string | null
          created_at: string
          id: number
          new_rank: number | null
          old_rank: number | null
          player_id: string
          reason: string
        }
        Insert: {
          actor_id?: string | null
          challenge_id?: string | null
          created_at?: string
          id?: never
          new_rank?: number | null
          old_rank?: number | null
          player_id: string
          reason: string
        }
        Update: {
          actor_id?: string | null
          challenge_id?: string | null
          created_at?: string
          id?: never
          new_rank?: number | null
          old_rank?: number | null
          player_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "rank_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rank_history_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rank_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      season_archives: {
        Row: {
          archived_at: string
          archived_by: string | null
          season_start_year: number
        }
        Insert: {
          archived_at?: string
          archived_by?: string | null
          season_start_year: number
        }
        Update: {
          archived_at?: string
          archived_by?: string | null
          season_start_year?: number
        }
        Relationships: [
          {
            foreignKeyName: "season_archives_archived_by_fkey"
            columns: ["archived_by"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      season_rankings: {
        Row: {
          full_name: string
          losses: number
          player_id: string | null
          rank: number
          season_start_year: number
          status: string
          wins: number
        }
        Insert: {
          full_name: string
          losses?: number
          player_id?: string | null
          rank: number
          season_start_year: number
          status: string
          wins?: number
        }
        Update: {
          full_name?: string
          losses?: number
          player_id?: string | null
          rank?: number
          season_start_year?: number
          status?: string
          wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "season_rankings_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_rankings_season_start_year_fkey"
            columns: ["season_start_year"]
            isOneToOne: false
            referencedRelation: "season_archives"
            referencedColumns: ["season_start_year"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_match_time: { Args: { p_challenge: string }; Returns: undefined }
      admin_add_player: {
        Args: {
          p_email?: string
          p_full_name: string
          p_phone?: string
          p_rank?: number
        }
        Returns: string
      }
      admin_import_ranking: {
        Args: { p_dry_run?: boolean; p_note?: string; p_rows: Json }
        Returns: Json
      }
      admin_announce: {
        Args: { p_body: string; p_title: string }
        Returns: number
      }
      admin_approve_player: {
        Args: { p_player: string; p_rank?: number }
        Returns: undefined
      }
      admin_archive_season: { Args: { p_year?: number }; Returns: undefined }
      admin_cancel_challenge: {
        Args: { p_challenge: string; p_note?: string }
        Returns: undefined
      }
      admin_create_challenge: {
        Args: { p_accepted?: boolean; p_challenger: string; p_defender: string }
        Returns: string
      }
      admin_deactivate_player: {
        Args: { p_note?: string; p_player: string }
        Returns: undefined
      }
      admin_delete_player: {
        Args: { p_note?: string; p_player: string }
        Returns: undefined
      }
      admin_move_player: {
        Args: { p_note?: string; p_player: string; p_rank: number }
        Returns: undefined
      }
      admin_penalty_decision: {
        Args: {
          p_approve: boolean
          p_challenge: string
          p_extend_days?: number
          p_note?: string
        }
        Returns: undefined
      }
      admin_reject_player: { Args: { p_player: string }; Returns: undefined }
      admin_restore_ranking: {
        Args: { p_history_id: number; p_note?: string }
        Returns: undefined
      }
      admin_set_deadline: {
        Args: { p_challenge: string; p_deadline: string; p_note?: string }
        Returns: undefined
      }
      admin_set_red: {
        Args: { p_note?: string; p_player: string; p_red: boolean }
        Returns: undefined
      }
      admin_set_result: {
        Args: {
          p_challenge: string
          p_challenger_won?: boolean
          p_note?: string
          p_sets?: number[]
        }
        Returns: undefined
      }
      admin_set_role: {
        Args: {
          p_player: string
          p_role: Database["public"]["Enums"]["player_role"]
        }
        Returns: undefined
      }
      admin_swap_players: {
        Args: { p_a: string; p_b: string; p_note?: string }
        Returns: undefined
      }
      admin_update_player: {
        Args: {
          p_email?: string
          p_full_name?: string
          p_phone?: string
          p_player: string
        }
        Returns: undefined
      }
      admin_update_settings: { Args: { p_changes: Json }; Returns: undefined }
      cancel_vacation: { Args: never; Returns: undefined }
      confirm_score: {
        Args: { p_accept: boolean; p_challenge: string }
        Returns: undefined
      }
      delete_my_account: { Args: never; Returns: undefined }
      enter_red: { Args: never; Returns: undefined }
      exit_red: { Args: never; Returns: undefined }
      mark_notifications_read: { Args: never; Returns: undefined }
      opponent_contact: {
        Args: { p_challenge: string }
        Returns: {
          full_name: string
          phone: string
        }[]
      }
      propose_match_time: {
        Args: { p_challenge: string; p_court?: string; p_starts_at: string }
        Returns: undefined
      }
      register_push_token: {
        Args: { p_platform: string; p_token: string }
        Returns: undefined
      }
      respond_challenge: {
        Args: { p_accept: boolean; p_challenge: string }
        Returns: undefined
      }
      schedule_vacation: { Args: { p_start: string }; Returns: string }
      send_challenge: { Args: { p_defender: string }; Returns: string }
      submit_score: {
        Args: { p_challenge: string; p_sets: number[] }
        Returns: undefined
      }
      unregister_push_token: { Args: { p_token: string }; Returns: undefined }
    }
    Enums: {
      absence_kind: "tatil" | "kirmizi"
      challenge_status:
        | "bekliyor"
        | "kabul"
        | "skor_onay_bekliyor"
        | "itirazli"
        | "ceza_onay_bekliyor"
        | "tamamlandi"
        | "iptal"
      player_role: "player" | "admin"
      player_status:
        | "onay_bekliyor"
        | "aktif"
        | "tatilde"
        | "kirmizi"
        | "pasif"
        | "reddedildi"
        | "yonetici"
        | "silindi"
      result_type:
        | "normal"
        | "hukmen_red"
        | "hukmen_cevapsiz"
        | "cifte_hukmen"
        | "yonetici"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      absence_kind: ["tatil", "kirmizi"],
      challenge_status: [
        "bekliyor",
        "kabul",
        "skor_onay_bekliyor",
        "itirazli",
        "ceza_onay_bekliyor",
        "tamamlandi",
        "iptal",
      ],
      player_role: ["player", "admin"],
      player_status: [
        "onay_bekliyor",
        "aktif",
        "tatilde",
        "kirmizi",
        "pasif",
        "reddedildi",
        "yonetici",
        "silindi",
      ],
      result_type: [
        "normal",
        "hukmen_red",
        "hukmen_cevapsiz",
        "cifte_hukmen",
        "yonetici",
      ],
    },
  },
} as const
