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
      api_calls: {
        Row: {
          cost_usd: number
          created_at: string
          endpoint: string
          error: string | null
          id: string
          input_tokens: number | null
          live: boolean
          model: string | null
          ms: number | null
          output_tokens: number | null
          scan_id: string | null
          service: string
          status: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          cost_usd?: number
          created_at?: string
          endpoint: string
          error?: string | null
          id?: string
          input_tokens?: number | null
          live?: boolean
          model?: string | null
          ms?: number | null
          output_tokens?: number | null
          scan_id?: string | null
          service: string
          status?: number | null
          user_id?: string | null
        }
        Update: {
          cost_usd?: number
          created_at?: string
          endpoint?: string
          error?: string | null
          id?: string
          input_tokens?: number | null
          live?: boolean
          model?: string | null
          ms?: number | null
          output_tokens?: number | null
          scan_id?: string | null
          service?: string
          status?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_calls_scan_id_fkey"
            columns: ["scan_id"]
            isOneToOne: false
            referencedRelation: "scans"
            referencedColumns: ["id"]
          },
        ]
      }
      binders: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: []
      }
      cards: {
        Row: {
          art_path: string | null
          card_number: string
          created_at: string
          created_by: string | null
          id: string
          is_rookie: boolean
          parallel: string
          player: string
          print_run: number | null
          search_text: string | null
          set_name: string
          sport: string
          year: string
        }
        ComputedFields: never
        Insert: {
          art_path?: string | null
          card_number?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_rookie?: boolean
          parallel?: string
          player: string
          print_run?: number | null
          search_text?: never
          set_name: string
          sport: string
          year: string
        }
        Update: {
          art_path?: string | null
          card_number?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_rookie?: boolean
          parallel?: string
          player?: string
          print_run?: number | null
          search_text?: never
          set_name?: string
          sport?: string
          year?: string
        }
        Relationships: []
      }
      followed_players: {
        Row: {
          created_at: string
          id: string
          player: string
          sport: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          player: string
          sport?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          player?: string
          sport?: string | null
          user_id?: string
        }
        Relationships: []
      }
      my_cards: {
        Row: {
          binder_id: string | null
          bought_on: string | null
          card_id: string
          created_at: string
          grade: string
          id: string
          notes: string | null
          photo_back_path: string | null
          photo_front_path: string | null
          price_paid: number | null
          serial_number: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          binder_id?: string | null
          bought_on?: string | null
          card_id: string
          created_at?: string
          grade?: string
          id?: string
          notes?: string | null
          photo_back_path?: string | null
          photo_front_path?: string | null
          price_paid?: number | null
          serial_number?: string | null
          user_id?: string
        }
        Update: {
          binder_id?: string | null
          bought_on?: string | null
          card_id?: string
          created_at?: string
          grade?: string
          id?: string
          notes?: string | null
          photo_back_path?: string | null
          photo_front_path?: string | null
          price_paid?: number | null
          serial_number?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "my_cards_binder_id_fkey"
            columns: ["binder_id"]
            isOneToOne: false
            referencedRelation: "binders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "my_cards_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      price_snapshots: {
        Row: {
          card_id: string
          fetched_at: string
          grade: string
          id: string
          sale_count: number
          source: string
          typical_price: number | null
          week: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          fetched_at?: string
          grade?: string
          id?: string
          sale_count?: number
          source?: string
          typical_price?: number | null
          week: string
        }
        Update: {
          card_id?: string
          fetched_at?: string
          grade?: string
          id?: string
          sale_count?: number
          source?: string
          typical_price?: number | null
          week?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_snapshots_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      scans: {
        Row: {
          card_id: string | null
          confidence: string | null
          confirmed: boolean
          created_at: string
          id: string
          model: string
          photo_back_path: string | null
          photo_front_path: string | null
          result: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id?: string | null
          confidence?: string | null
          confirmed?: boolean
          created_at?: string
          id?: string
          model: string
          photo_back_path?: string | null
          photo_front_path?: string | null
          result: NonNullable<Json>
          user_id?: string
        }
        Update: {
          card_id?: string | null
          confidence?: string | null
          confirmed?: boolean
          created_at?: string
          id?: string
          model?: string
          photo_back_path?: string | null
          photo_front_path?: string | null
          result?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scans_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_job_secret: { Args: { given: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
