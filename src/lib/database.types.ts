export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      accounts: {
        Row: {
          amount_sign: number;
          available_history_days: number | null;
          balance: number | null;
          balance_fetched_at: string | null;
          connection_id: string | null;
          consent_renewal_due: string | null;
          created_at: string;
          currency: string;
          endute_account_id: string;
          endute_status: string | null;
          hide_amount: boolean;
          id: string;
          institution: string;
          is_hidden: boolean;
          is_sandbox: boolean;
          kind: string;
          last_synced_at: string | null;
          masked_identifier: string | null;
          name: string;
          oldest_booking_date: string | null;
          sort_order: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          amount_sign?: number;
          available_history_days?: number | null;
          balance?: number | null;
          balance_fetched_at?: string | null;
          connection_id?: string | null;
          consent_renewal_due?: string | null;
          created_at?: string;
          currency?: string;
          endute_account_id: string;
          endute_status?: string | null;
          hide_amount?: boolean;
          id?: string;
          institution: string;
          is_hidden?: boolean;
          is_sandbox?: boolean;
          kind: string;
          last_synced_at?: string | null;
          masked_identifier?: string | null;
          name: string;
          oldest_booking_date?: string | null;
          sort_order?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount_sign?: number;
          available_history_days?: number | null;
          balance?: number | null;
          balance_fetched_at?: string | null;
          connection_id?: string | null;
          consent_renewal_due?: string | null;
          created_at?: string;
          currency?: string;
          endute_account_id?: string;
          endute_status?: string | null;
          hide_amount?: boolean;
          id?: string;
          institution?: string;
          is_hidden?: boolean;
          is_sandbox?: boolean;
          kind?: string;
          last_synced_at?: string | null;
          masked_identifier?: string | null;
          name?: string;
          oldest_booking_date?: string | null;
          sort_order?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'accounts_connection_id_user_id_fkey';
            columns: ['connection_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'bank_connections';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      bank_connections: {
        Row: {
          consent_renewal_due: string | null;
          created_at: string;
          endute_connection_id: string;
          expires_at: string | null;
          id: string;
          institution: string;
          is_sandbox: boolean;
          last_checked_at: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          consent_renewal_due?: string | null;
          created_at?: string;
          endute_connection_id: string;
          expires_at?: string | null;
          id?: string;
          institution: string;
          is_sandbox?: boolean;
          last_checked_at?: string | null;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          consent_renewal_due?: string | null;
          created_at?: string;
          endute_connection_id?: string;
          expires_at?: string | null;
          id?: string;
          institution?: string;
          is_sandbox?: boolean;
          last_checked_at?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      hide_rules: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          match_key: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          kind: string;
          match_key: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          match_key?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      merchant_rules: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          match_key: string;
          pocket_id: string;
          source: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          kind?: string;
          match_key: string;
          pocket_id: string;
          source: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          match_key?: string;
          pocket_id?: string;
          source?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'merchant_rules_pocket_id_user_id_fkey';
            columns: ['pocket_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'pockets';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      pockets: {
        Row: {
          archived_at: string | null;
          color: string | null;
          created_at: string;
          description: string | null;
          emoji: string | null;
          id: string;
          in_total: boolean;
          is_system: boolean;
          kind: string;
          linked_account_id: string | null;
          monthly_budget: number | null;
          name: string;
          sort_order: number;
          target_amount: number | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          archived_at?: string | null;
          color?: string | null;
          created_at?: string;
          description?: string | null;
          emoji?: string | null;
          id?: string;
          in_total?: boolean;
          is_system?: boolean;
          kind?: string;
          linked_account_id?: string | null;
          monthly_budget?: number | null;
          name: string;
          sort_order?: number;
          target_amount?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          archived_at?: string | null;
          color?: string | null;
          created_at?: string;
          description?: string | null;
          emoji?: string | null;
          id?: string;
          in_total?: boolean;
          is_system?: boolean;
          kind?: string;
          linked_account_id?: string | null;
          monthly_budget?: number | null;
          name?: string;
          sort_order?: number;
          target_amount?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'pockets_linked_account_id_user_id_fkey';
            columns: ['linked_account_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'account_overview';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'pockets_linked_account_id_user_id_fkey';
            columns: ['linked_account_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      profiles: {
        Row: {
          budget_period_start_day: number;
          created_at: string;
          display_name: string | null;
          id: string;
          is_bank_owner: boolean;
          timezone: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          budget_period_start_day?: number;
          created_at?: string;
          display_name?: string | null;
          id: string;
          is_bank_owner?: boolean;
          timezone?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          budget_period_start_day?: number;
          created_at?: string;
          display_name?: string | null;
          id?: string;
          is_bank_owner?: boolean;
          timezone?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      rename_rules: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          match_key: string;
          name: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          kind: string;
          match_key: string;
          name: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          match_key?: string;
          name?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      savings_entries: {
        Row: {
          amount: number;
          created_at: string;
          entry_date: string;
          id: string;
          pocket_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          entry_date?: string;
          id?: string;
          pocket_id: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          entry_date?: string;
          id?: string;
          pocket_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'savings_entries_pocket_id_user_id_fkey';
            columns: ['pocket_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'pockets';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      sync_runs: {
        Row: {
          accounts_synced: number;
          created_at: string;
          error: string | null;
          finished_at: string | null;
          id: string;
          started_at: string;
          status: string;
          transactions_upserted: number;
          trigger: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          accounts_synced?: number;
          created_at?: string;
          error?: string | null;
          finished_at?: string | null;
          id?: string;
          started_at?: string;
          status?: string;
          transactions_upserted?: number;
          trigger: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          accounts_synced?: number;
          created_at?: string;
          error?: string | null;
          finished_at?: string | null;
          id?: string;
          started_at?: string;
          status?: string;
          transactions_upserted?: number;
          trigger?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      transactions: {
        Row: {
          account_id: string;
          ai_confidence: number | null;
          amount: number;
          bank_transaction_code: string | null;
          booking_date: string;
          brand_domain: string | null;
          categorised_at: string | null;
          category_source: string;
          counterparty: string | null;
          created_at: string;
          currency: string;
          description: string | null;
          display_name: string | null;
          endute_category: string | null;
          endute_transaction_id: string;
          enrichment_confidence: number | null;
          hidden: boolean;
          id: string;
          is_pending: boolean;
          is_sandbox: boolean;
          kind: string;
          mcc: string | null;
          merchant_key: string | null;
          merchant_name: string | null;
          pocket_id: string | null;
          raw: Json | null;
          raw_amount: number;
          updated_at: string;
          upstream_transaction_id: string | null;
          user_id: string;
          value_date: string | null;
        };
        Insert: {
          account_id: string;
          ai_confidence?: number | null;
          amount: number;
          bank_transaction_code?: string | null;
          booking_date: string;
          brand_domain?: string | null;
          categorised_at?: string | null;
          category_source?: string;
          counterparty?: string | null;
          created_at?: string;
          currency?: string;
          description?: string | null;
          display_name?: string | null;
          endute_category?: string | null;
          endute_transaction_id: string;
          enrichment_confidence?: number | null;
          hidden?: boolean;
          id?: string;
          is_pending?: boolean;
          is_sandbox?: boolean;
          kind: string;
          mcc?: string | null;
          merchant_key?: string | null;
          merchant_name?: string | null;
          pocket_id?: string | null;
          raw?: Json | null;
          raw_amount: number;
          updated_at?: string;
          upstream_transaction_id?: string | null;
          user_id: string;
          value_date?: string | null;
        };
        Update: {
          account_id?: string;
          ai_confidence?: number | null;
          amount?: number;
          bank_transaction_code?: string | null;
          booking_date?: string;
          brand_domain?: string | null;
          categorised_at?: string | null;
          category_source?: string;
          counterparty?: string | null;
          created_at?: string;
          currency?: string;
          description?: string | null;
          display_name?: string | null;
          endute_category?: string | null;
          endute_transaction_id?: string;
          enrichment_confidence?: number | null;
          hidden?: boolean;
          id?: string;
          is_pending?: boolean;
          is_sandbox?: boolean;
          kind?: string;
          mcc?: string | null;
          merchant_key?: string | null;
          merchant_name?: string | null;
          pocket_id?: string | null;
          raw?: Json | null;
          raw_amount?: number;
          updated_at?: string;
          upstream_transaction_id?: string | null;
          user_id?: string;
          value_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'transactions_account_id_user_id_fkey';
            columns: ['account_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'account_overview';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'transactions_account_id_user_id_fkey';
            columns: ['account_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'transactions_pocket_id_user_id_fkey';
            columns: ['pocket_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'pockets';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      webhook_events: {
        Row: {
          data: Json;
          error: string | null;
          id: string;
          processed_at: string | null;
          received_at: string;
          type: string;
        };
        Insert: {
          data?: Json;
          error?: string | null;
          id: string;
          processed_at?: string | null;
          received_at?: string;
          type: string;
        };
        Update: {
          data?: Json;
          error?: string | null;
          id?: string;
          processed_at?: string | null;
          received_at?: string;
          type?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      account_overview: {
        Row: {
          balance: number | null;
          balance_fetched_at: string | null;
          currency: string | null;
          hide_amount: boolean | null;
          id: string | null;
          institution: string | null;
          is_hidden: boolean | null;
          kind: string | null;
          last_synced_at: string | null;
          name: string | null;
          period_end: string | null;
          period_start: string | null;
          sort_order: number | null;
          spent_this_period: number | null;
          user_id: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      can_hold_transactions: {
        Args: { p: Database['public']['Tables']['pockets']['Row'] };
        Returns: boolean;
      };
      current_period: {
        Args: never;
        Returns: {
          period_end: string;
          period_start: string;
        }[];
      };
      hide_match_count: { Args: { p_transaction_id: string }; Returns: number };
      hide_transaction: {
        Args: {
          p_every_time?: boolean;
          p_include_past?: boolean;
          p_transaction_id: string;
        };
        Returns: number;
      };
      merchant_key: {
        Args: {
          p_counterparty: string;
          p_description: string;
          p_merchant: string;
        };
        Returns: string;
      };
      merchant_match_count: {
        Args: { p_pocket_id: string; p_transaction_id: string };
        Returns: number;
      };
      move_transaction: {
        Args: {
          p_every_time?: boolean;
          p_include_past?: boolean;
          p_pocket_id: string;
          p_transaction_id: string;
        };
        Returns: number;
      };
      period_bounds: {
        Args: { p_on: string; p_start_day: number };
        Returns: {
          period_end: string;
          period_start: string;
        }[];
      };
      pocket_breakdown: {
        Args: { p_from: string; p_pocket_id: string; p_to: string };
        Returns: {
          name: string;
          spent: number;
          transactions: number;
        }[];
      };
      pocket_period_summary: {
        Args: { period_end: string; period_start: string };
        Returns: {
          color: string;
          emoji: string;
          is_over: boolean;
          is_system: boolean;
          monthly_budget: number;
          name: string;
          pct_used: number;
          pocket_id: string;
          remaining: number;
          sort_order: number;
          spent: number;
          transaction_count: number;
        }[];
      };
      rename_match_count: {
        Args: { p_transaction_id: string };
        Returns: number;
      };
      rename_transaction: {
        Args: {
          p_every_time?: boolean;
          p_include_past?: boolean;
          p_name: string;
          p_transaction_id: string;
        };
        Returns: number;
      };
      reorder_pockets: { Args: { p_ids: string[] }; Returns: undefined };
      savings_summary: {
        Args: never;
        Returns: {
          per_month: number;
          pocket_id: string;
          saved: number;
        }[];
      };
      set_transaction_kinds: {
        Args: { p_changes: Json; p_user_id: string };
        Returns: number;
      };
      spending_total: {
        Args: { period_end: string; period_start: string };
        Returns: number;
      };
      sync_health: { Args: never; Returns: Json };
      trigger_endute_sync: { Args: never; Returns: undefined };
      unhide_transaction: {
        Args: { p_all?: boolean; p_transaction_id: string };
        Returns: number;
      };
      upsert_endute_transactions: {
        Args: {
          p_account_id: string;
          p_replace_pending?: boolean;
          p_rows: Json;
          p_user_id: string;
        };
        Returns: number;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
