/**
 * Placeholder typed representation of the Supabase schema for Phase 1.
 * Regenerate directly from the linked Supabase project with:
 *   npx supabase gen types typescript --linked > packages/shared/src/database.types.ts
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      districts: {
        Row: {
          id: string;
          name_en: string;
          name_hi: string;
          bigha_to_acre_factor: number;
          is_demo: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name_en: string;
          name_hi: string;
          bigha_to_acre_factor?: number;
          is_demo?: boolean;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['districts']['Insert']>;
      };
      villages: {
        Row: {
          id: string;
          district_id: string;
          name_en: string;
          name_hi: string;
          default_travel_minutes: number;
          distance_km: number;
          is_demo: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          district_id: string;
          name_en: string;
          name_hi: string;
          default_travel_minutes?: number;
          distance_km?: number;
          is_demo?: boolean;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['villages']['Insert']>;
      };
      owner_settings: {
        Row: {
          id: number;
          tractor_rotavator_rate_paise_per_hour: number;
          seed_drill_rate_paise_per_acre: number;
          combine_harvester_rate_paise_per_acre: number;
          straw_reaper_rate_paise_per_acre: number;
          small_tool_rate_paise_per_day: number;
          small_tool_deposit_paise: number;
          small_tool_late_fee_paise_per_day: number;
          group_discount_percent: number;
          operator_default_hourly_pay_paise: number;
          stuck_time_charge_percent: number;
          default_travel_buffer_minutes: number;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: Partial<Database['public']['Tables']['owner_settings']['Row']>;
        Update: Partial<Database['public']['Tables']['owner_settings']['Row']>;
      };
      staff_profiles: {
        Row: {
          id: string;
          user_id: string | null;
          full_name: string;
          phone: string;
          role: 'owner' | 'manager' | 'staff' | 'operator' | 'mechanic';
          hourly_pay_paise: number;
          is_available: boolean;
          unavailable_reason: string | null;
          is_active: boolean;
          is_demo: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['staff_profiles']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['staff_profiles']['Insert']>;
      };
      machines: {
        Row: {
          id: string;
          code: string;
          name: string;
          category: 'tractor' | 'seed_drill' | 'combine_harvester' | 'straw_reaper';
          requires_tractor: boolean;
          current_engine_hours: number;
          service_interval_hours: number;
          last_service_hours: number;
          status: 'available' | 'busy' | 'maintenance' | 'breakdown';
          loan_emi_paise: number;
          subsidy_percent: number;
          subsidy_status: 'none' | 'applied' | 'approved' | 'disbursed';
          subsidy_claim_amount_paise: number;
          is_demo: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['machines']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['machines']['Insert']>;
      };
      farmers: {
        Row: {
          id: string;
          full_name: string;
          phone: string;
          village_id: string;
          preferred_language: 'hi' | 'en';
          notes: string | null;
          is_demo: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['farmers']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['farmers']['Insert']>;
      };
      fields: {
        Row: {
          id: string;
          farmer_id: string;
          village_id: string;
          name_label: string;
          area_acres: number;
          original_area_value: number;
          original_area_unit: 'acre' | 'bigha';
          crop: 'soybean' | 'wheat' | 'other';
          soil_type: string | null;
          is_demo: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['fields']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['fields']['Insert']>;
      };
    };
  };
}
