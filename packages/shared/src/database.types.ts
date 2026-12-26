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
    PostgrestVersion: "17.2"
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
      bills: {
        Row: {
          balance_paise: number | null
          bill_number: string
          billable_quantity: number
          booking_id: string
          discount_paise: number
          due_date: string
          farmer_id: string
          gross_amount_paise: number
          gst_paise: number
          id: string
          is_demo: boolean
          issued_at: string
          job_card_id: string
          line_items: NonNullable<Json>
          paid_paise: number
          rate_paise: number
          rate_unit: string
          status: string
          stuck_deduction_paise: number
          total_paise: number
          village_id: string
        }
        ComputedFields: never
        Insert: {
          balance_paise?: never
          bill_number: string
          billable_quantity: number
          booking_id: string
          discount_paise?: number
          due_date?: string
          farmer_id: string
          gross_amount_paise: number
          gst_paise?: number
          id?: string
          is_demo?: boolean
          issued_at?: string
          job_card_id: string
          line_items?: NonNullable<Json>
          paid_paise?: number
          rate_paise: number
          rate_unit: string
          status?: string
          stuck_deduction_paise?: number
          total_paise: number
          village_id: string
        }
        Update: {
          balance_paise?: never
          bill_number?: string
          billable_quantity?: number
          booking_id?: string
          discount_paise?: number
          due_date?: string
          farmer_id?: string
          gross_amount_paise?: number
          gst_paise?: number
          id?: string
          is_demo?: boolean
          issued_at?: string
          job_card_id?: string
          line_items?: NonNullable<Json>
          paid_paise?: number
          rate_paise?: number
          rate_unit?: string
          status?: string
          stuck_deduction_paise?: number
          total_paise?: number
          village_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bills_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_job_card_id_fkey"
            columns: ["job_card_id"]
            isOneToOne: true
            referencedRelation: "job_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_village_id_fkey"
            columns: ["village_id"]
            isOneToOne: false
            referencedRelation: "villages"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_requests: {
        Row: {
          caller_name: string
          caller_phone: string
          computed_acres: number | null
          created_at: string
          crop: string
          crop_urgency: number
          farmer_group_id: string | null
          farmer_id: string | null
          field_id: string | null
          id: string
          is_demo: boolean
          manual_overridden_by: string | null
          manual_override_reason: string | null
          manual_rank: number | null
          notes: string | null
          original_area_unit: string | null
          original_area_value: number | null
          requested_at: string
          requested_date: string
          service_type: string
          source: string
          status: string
          village_id: string | null
          voice_note_url: string | null
          whatsapp_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          caller_name: string
          caller_phone: string
          computed_acres?: number | null
          created_at?: string
          crop?: string
          crop_urgency?: number
          farmer_group_id?: string | null
          farmer_id?: string | null
          field_id?: string | null
          id?: string
          is_demo?: boolean
          manual_overridden_by?: string | null
          manual_override_reason?: string | null
          manual_rank?: number | null
          notes?: string | null
          original_area_unit?: string | null
          original_area_value?: number | null
          requested_at?: string
          requested_date?: string
          service_type: string
          source: string
          status?: string
          village_id?: string | null
          voice_note_url?: string | null
          whatsapp_message_id?: string | null
        }
        Update: {
          caller_name?: string
          caller_phone?: string
          computed_acres?: number | null
          created_at?: string
          crop?: string
          crop_urgency?: number
          farmer_group_id?: string | null
          farmer_id?: string | null
          field_id?: string | null
          id?: string
          is_demo?: boolean
          manual_overridden_by?: string | null
          manual_override_reason?: string | null
          manual_rank?: number | null
          notes?: string | null
          original_area_unit?: string | null
          original_area_value?: number | null
          requested_at?: string
          requested_date?: string
          service_type?: string
          source?: string
          status?: string
          village_id?: string | null
          voice_note_url?: string | null
          whatsapp_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_requests_farmer_group_id_fkey"
            columns: ["farmer_group_id"]
            isOneToOne: false
            referencedRelation: "farmer_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_village_id_fkey"
            columns: ["village_id"]
            isOneToOne: false
            referencedRelation: "villages"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          attachment_machine_id: string | null
          blocked_window: unknown
          created_at: string
          created_by: string | null
          farmer_group_id: string | null
          farmer_id: string
          field_id: string
          frozen_rate_paise: number
          group_discount_percent: number
          id: string
          is_demo: boolean
          is_rain_rescheduled: boolean
          machine_id: string
          operator_id: string
          queue_override_reason: string | null
          rate_unit: string
          request_id: string | null
          reschedule_reason: string | null
          rescheduled_from_booking_id: string | null
          scheduled_end: string
          scheduled_start: string
          service_type: string
          status: string
          travel_buffer_minutes: number
          village_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_machine_id?: string | null
          blocked_window: unknown
          created_at?: string
          created_by?: string | null
          farmer_group_id?: string | null
          farmer_id: string
          field_id: string
          frozen_rate_paise: number
          group_discount_percent?: number
          id?: string
          is_demo?: boolean
          is_rain_rescheduled?: boolean
          machine_id: string
          operator_id: string
          queue_override_reason?: string | null
          rate_unit: string
          request_id?: string | null
          reschedule_reason?: string | null
          rescheduled_from_booking_id?: string | null
          scheduled_end: string
          scheduled_start: string
          service_type: string
          status?: string
          travel_buffer_minutes?: number
          village_id: string
        }
        Update: {
          attachment_machine_id?: string | null
          blocked_window?: unknown
          created_at?: string
          created_by?: string | null
          farmer_group_id?: string | null
          farmer_id?: string
          field_id?: string
          frozen_rate_paise?: number
          group_discount_percent?: number
          id?: string
          is_demo?: boolean
          is_rain_rescheduled?: boolean
          machine_id?: string
          operator_id?: string
          queue_override_reason?: string | null
          rate_unit?: string
          request_id?: string | null
          reschedule_reason?: string | null
          rescheduled_from_booking_id?: string | null
          scheduled_end?: string
          scheduled_start?: string
          service_type?: string
          status?: string
          travel_buffer_minutes?: number
          village_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_attachment_machine_id_fkey"
            columns: ["attachment_machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_farmer_group_id_fkey"
            columns: ["farmer_group_id"]
            isOneToOne: false
            referencedRelation: "farmer_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_rescheduled_from_booking_id_fkey"
            columns: ["rescheduled_from_booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_village_id_fkey"
            columns: ["village_id"]
            isOneToOne: false
            referencedRelation: "villages"
            referencedColumns: ["id"]
          },
        ]
      }
      breakdowns: {
        Row: {
          assigned_mechanic_id: string | null
          booking_id: string | null
          description: string
          id: string
          is_demo: boolean
          machine_id: string
          reported_at: string
          reported_by: string | null
          resolution_notes: string | null
          resolved_at: string | null
          severity: string
          status: string
        }
        ComputedFields: never
        Insert: {
          assigned_mechanic_id?: string | null
          booking_id?: string | null
          description: string
          id?: string
          is_demo?: boolean
          machine_id: string
          reported_at?: string
          reported_by?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          severity?: string
          status?: string
        }
        Update: {
          assigned_mechanic_id?: string | null
          booking_id?: string | null
          description?: string
          id?: string
          is_demo?: boolean
          machine_id?: string
          reported_at?: string
          reported_by?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          severity?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "breakdowns_assigned_mechanic_id_fkey"
            columns: ["assigned_mechanic_id"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breakdowns_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breakdowns_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breakdowns_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      diesel_logs: {
        Row: {
          cost_paise: number
          filled_at: string
          id: string
          is_demo: boolean
          job_card_id: string | null
          liters: number
          machine_id: string
          notes: string | null
          offline_client_id: string | null
          operator_id: string | null
        }
        ComputedFields: never
        Insert: {
          cost_paise: number
          filled_at?: string
          id?: string
          is_demo?: boolean
          job_card_id?: string | null
          liters: number
          machine_id: string
          notes?: string | null
          offline_client_id?: string | null
          operator_id?: string | null
        }
        Update: {
          cost_paise?: number
          filled_at?: string
          id?: string
          is_demo?: boolean
          job_card_id?: string | null
          liters?: number
          machine_id?: string
          notes?: string | null
          offline_client_id?: string | null
          operator_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diesel_logs_job_card_id_fkey"
            columns: ["job_card_id"]
            isOneToOne: false
            referencedRelation: "job_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diesel_logs_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diesel_logs_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      districts: {
        Row: {
          bigha_to_acre_factor: number
          created_at: string
          id: string
          is_demo: boolean
          name_en: string
          name_hi: string
        }
        ComputedFields: never
        Insert: {
          bigha_to_acre_factor: number
          created_at?: string
          id?: string
          is_demo?: boolean
          name_en: string
          name_hi: string
        }
        Update: {
          bigha_to_acre_factor?: number
          created_at?: string
          id?: string
          is_demo?: boolean
          name_en?: string
          name_hi?: string
        }
        Relationships: []
      }
      farmer_groups: {
        Row: {
          agreed_discount_percent: number
          created_at: string
          id: string
          is_demo: boolean
          name: string
          notes: string | null
          sarpanch_farmer_id: string | null
          village_id: string
        }
        ComputedFields: never
        Insert: {
          agreed_discount_percent?: number
          created_at?: string
          id?: string
          is_demo?: boolean
          name: string
          notes?: string | null
          sarpanch_farmer_id?: string | null
          village_id: string
        }
        Update: {
          agreed_discount_percent?: number
          created_at?: string
          id?: string
          is_demo?: boolean
          name?: string
          notes?: string | null
          sarpanch_farmer_id?: string | null
          village_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "farmer_groups_sarpanch_farmer_id_fkey"
            columns: ["sarpanch_farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farmer_groups_village_id_fkey"
            columns: ["village_id"]
            isOneToOne: false
            referencedRelation: "villages"
            referencedColumns: ["id"]
          },
        ]
      }
      farmer_otps: {
        Row: {
          attempts: number
          created_at: string
          expires_at: string
          id: string
          otp_hash: string
          phone: string
          resend_count: number
          verified_at: string | null
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          expires_at: string
          id?: string
          otp_hash: string
          phone: string
          resend_count?: number
          verified_at?: string | null
          window_started_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          expires_at?: string
          id?: string
          otp_hash?: string
          phone?: string
          resend_count?: number
          verified_at?: string | null
          window_started_at?: string
        }
        Relationships: []
      }
      farmers: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_demo: boolean
          notes: string | null
          phone: string
          preferred_language: string
          user_id: string | null
          village_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id?: string
          is_demo?: boolean
          notes?: string | null
          phone: string
          preferred_language?: string
          user_id?: string | null
          village_id: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_demo?: boolean
          notes?: string | null
          phone?: string
          preferred_language?: string
          user_id?: string | null
          village_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "farmers_village_id_fkey"
            columns: ["village_id"]
            isOneToOne: false
            referencedRelation: "villages"
            referencedColumns: ["id"]
          },
        ]
      }
      fields: {
        Row: {
          area_acres: number
          created_at: string
          crop: string
          farmer_id: string
          id: string
          is_demo: boolean
          name_label: string
          original_area_unit: string
          original_area_value: number
          soil_type: string | null
          village_id: string
        }
        ComputedFields: never
        Insert: {
          area_acres: number
          created_at?: string
          crop?: string
          farmer_id: string
          id?: string
          is_demo?: boolean
          name_label: string
          original_area_unit: string
          original_area_value: number
          soil_type?: string | null
          village_id: string
        }
        Update: {
          area_acres?: number
          created_at?: string
          crop?: string
          farmer_id?: string
          id?: string
          is_demo?: boolean
          name_label?: string
          original_area_unit?: string
          original_area_value?: number
          soil_type?: string | null
          village_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fields_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fields_village_id_fkey"
            columns: ["village_id"]
            isOneToOne: false
            referencedRelation: "villages"
            referencedColumns: ["id"]
          },
        ]
      }
      job_cards: {
        Row: {
          actual_acres: number
          booking_id: string
          computed_hours: number | null
          confirmation_method: string
          confirmed_at: string | null
          created_at: string
          dispute_flag: boolean
          dispute_reason: string | null
          farmer_otp_attempts: number
          farmer_otp_expires_at: string | null
          farmer_otp_hash: string | null
          farmer_signature_data_url: string | null
          hour_meter_end: number
          hour_meter_start: number
          id: string
          is_demo: boolean
          machine_id: string
          manager_adjusted_acres: number | null
          manager_adjusted_hours: number | null
          manager_review_notes: string | null
          manager_review_status: string
          manager_reviewed_by: string | null
          notes: string | null
          offline_client_id: string | null
          operator_id: string
          photo_url: string | null
          status: string
          stuck_minutes: number
          stuck_reason: string | null
          synced_from_offline: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_acres: number
          booking_id: string
          computed_hours?: never
          confirmation_method?: string
          confirmed_at?: string | null
          created_at?: string
          dispute_flag?: boolean
          dispute_reason?: string | null
          farmer_otp_attempts?: number
          farmer_otp_expires_at?: string | null
          farmer_otp_hash?: string | null
          farmer_signature_data_url?: string | null
          hour_meter_end: number
          hour_meter_start: number
          id?: string
          is_demo?: boolean
          machine_id: string
          manager_adjusted_acres?: number | null
          manager_adjusted_hours?: number | null
          manager_review_notes?: string | null
          manager_review_status?: string
          manager_reviewed_by?: string | null
          notes?: string | null
          offline_client_id?: string | null
          operator_id: string
          photo_url?: string | null
          status?: string
          stuck_minutes?: number
          stuck_reason?: string | null
          synced_from_offline?: boolean
          updated_at?: string
        }
        Update: {
          actual_acres?: number
          booking_id?: string
          computed_hours?: never
          confirmation_method?: string
          confirmed_at?: string | null
          created_at?: string
          dispute_flag?: boolean
          dispute_reason?: string | null
          farmer_otp_attempts?: number
          farmer_otp_expires_at?: string | null
          farmer_otp_hash?: string | null
          farmer_signature_data_url?: string | null
          hour_meter_end?: number
          hour_meter_start?: number
          id?: string
          is_demo?: boolean
          machine_id?: string
          manager_adjusted_acres?: number | null
          manager_adjusted_hours?: number | null
          manager_review_notes?: string | null
          manager_review_status?: string
          manager_reviewed_by?: string | null
          notes?: string | null
          offline_client_id?: string | null
          operator_id?: string
          photo_url?: string | null
          status?: string
          stuck_minutes?: number
          stuck_reason?: string | null
          synced_from_offline?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_cards_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_cards_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_cards_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      machines: {
        Row: {
          category: string
          code: string
          created_at: string
          current_engine_hours: number
          id: string
          is_demo: boolean
          last_service_hours: number
          loan_emi_paise: number
          name: string
          requires_tractor: boolean
          service_interval_hours: number
          status: string
          subsidy_claim_amount_paise: number
          subsidy_percent: number
          subsidy_status: string
        }
        ComputedFields: never
        Insert: {
          category: string
          code: string
          created_at?: string
          current_engine_hours?: number
          id?: string
          is_demo?: boolean
          last_service_hours?: number
          loan_emi_paise?: number
          name: string
          requires_tractor?: boolean
          service_interval_hours?: number
          status?: string
          subsidy_claim_amount_paise?: number
          subsidy_percent?: number
          subsidy_status?: string
        }
        Update: {
          category?: string
          code?: string
          created_at?: string
          current_engine_hours?: number
          id?: string
          is_demo?: boolean
          last_service_hours?: number
          loan_emi_paise?: number
          name?: string
          requires_tractor?: boolean
          service_interval_hours?: number
          status?: string
          subsidy_claim_amount_paise?: number
          subsidy_percent?: number
          subsidy_status?: string
        }
        Relationships: []
      }
      maintenance_logs: {
        Row: {
          cost_paise: number
          engine_hours_at_service: number
          id: string
          is_demo: boolean
          machine_id: string
          mechanic_id: string | null
          notes: string | null
          parts_used: NonNullable<Json>
          performed_at: string
          service_type: string
        }
        ComputedFields: never
        Insert: {
          cost_paise?: number
          engine_hours_at_service: number
          id?: string
          is_demo?: boolean
          machine_id: string
          mechanic_id?: string | null
          notes?: string | null
          parts_used?: NonNullable<Json>
          performed_at?: string
          service_type: string
        }
        Update: {
          cost_paise?: number
          engine_hours_at_service?: number
          id?: string
          is_demo?: boolean
          machine_id?: string
          mechanic_id?: string | null
          notes?: string | null
          parts_used?: NonNullable<Json>
          performed_at?: string
          service_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_logs_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_logs_mechanic_id_fkey"
            columns: ["mechanic_id"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_settings: {
        Row: {
          combine_harvester_rate_paise_per_acre: number
          default_travel_buffer_minutes: number
          group_discount_percent: number
          id: number
          operator_default_hourly_pay_paise: number
          seed_drill_rate_paise_per_acre: number
          small_tool_deposit_paise: number
          small_tool_late_fee_paise_per_day: number
          small_tool_rate_paise_per_day: number
          straw_reaper_rate_paise_per_acre: number
          stuck_time_charge_percent: number
          tractor_rotavator_rate_paise_per_hour: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          combine_harvester_rate_paise_per_acre?: number
          default_travel_buffer_minutes?: number
          group_discount_percent?: number
          id?: number
          operator_default_hourly_pay_paise?: number
          seed_drill_rate_paise_per_acre?: number
          small_tool_deposit_paise?: number
          small_tool_late_fee_paise_per_day?: number
          small_tool_rate_paise_per_day?: number
          straw_reaper_rate_paise_per_acre?: number
          stuck_time_charge_percent?: number
          tractor_rotavator_rate_paise_per_hour?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          combine_harvester_rate_paise_per_acre?: number
          default_travel_buffer_minutes?: number
          group_discount_percent?: number
          id?: number
          operator_default_hourly_pay_paise?: number
          seed_drill_rate_paise_per_acre?: number
          small_tool_deposit_paise?: number
          small_tool_late_fee_paise_per_day?: number
          small_tool_rate_paise_per_day?: number
          straw_reaper_rate_paise_per_acre?: number
          stuck_time_charge_percent?: number
          tractor_rotavator_rate_paise_per_hour?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_paise: number
          bill_id: string
          farmer_id: string
          id: string
          is_demo: boolean
          method: string
          notes: string | null
          paid_at: string
          received_by: string | null
          reference_no: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          bill_id: string
          farmer_id: string
          id?: string
          is_demo?: boolean
          method: string
          notes?: string | null
          paid_at?: string
          received_by?: string | null
          reference_no?: string | null
        }
        Update: {
          amount_paise?: number
          bill_id?: string
          farmer_id?: string
          id?: string
          is_demo?: boolean
          method?: string
          notes?: string | null
          paid_at?: string
          received_by?: string | null
          reference_no?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
        ]
      }
      queue_override_audit: {
        Row: {
          booking_id: string | null
          created_at: string
          id: string
          new_rank: number | null
          old_rank: number | null
          overridden_by: string | null
          reason: string
          request_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          id?: string
          new_rank?: number | null
          old_rank?: number | null
          overridden_by?: string | null
          reason: string
          request_id?: string | null
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          id?: string
          new_rank?: number | null
          old_rank?: number | null
          overridden_by?: string | null
          reason?: string
          request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "queue_override_audit_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_override_audit_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      spare_parts: {
        Row: {
          created_at: string
          id: string
          is_demo: boolean
          machine_category: string
          name_en: string
          name_hi: string
          part_code: string
          quantity_in_stock: number
          reorder_threshold: number
          unit_cost_paise: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_demo?: boolean
          machine_category: string
          name_en: string
          name_hi: string
          part_code: string
          quantity_in_stock?: number
          reorder_threshold?: number
          unit_cost_paise?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_demo?: boolean
          machine_category?: string
          name_en?: string
          name_hi?: string
          part_code?: string
          quantity_in_stock?: number
          reorder_threshold?: number
          unit_cost_paise?: number
        }
        Relationships: []
      }
      staff_profiles: {
        Row: {
          created_at: string
          full_name: string
          hourly_pay_paise: number
          id: string
          is_active: boolean
          is_available: boolean
          is_demo: boolean
          phone: string
          role: string
          unavailable_reason: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          hourly_pay_paise?: number
          id?: string
          is_active?: boolean
          is_available?: boolean
          is_demo?: boolean
          phone: string
          role: string
          unavailable_reason?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          full_name?: string
          hourly_pay_paise?: number
          id?: string
          is_active?: boolean
          is_available?: boolean
          is_demo?: boolean
          phone?: string
          role?: string
          unavailable_reason?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      tool_rentals: {
        Row: {
          balance_due_paise: number
          checked_out_at: string
          checked_out_by: string | null
          checkout_condition: string
          daily_rate_paise: number
          damage_deduction_paise: number
          deposit_paise: number
          due_back_at: string
          farmer_id: string
          id: string
          is_demo: boolean
          late_charge_paise: number
          late_fee_paise_per_day: number
          notes: string | null
          refund_paise: number
          rental_charge_paise: number
          return_condition: string | null
          returned_at: string | null
          status: string
          tool_id: string
        }
        ComputedFields: never
        Insert: {
          balance_due_paise?: number
          checked_out_at?: string
          checked_out_by?: string | null
          checkout_condition?: string
          daily_rate_paise?: number
          damage_deduction_paise?: number
          deposit_paise?: number
          due_back_at: string
          farmer_id: string
          id?: string
          is_demo?: boolean
          late_charge_paise?: number
          late_fee_paise_per_day?: number
          notes?: string | null
          refund_paise?: number
          rental_charge_paise?: number
          return_condition?: string | null
          returned_at?: string | null
          status?: string
          tool_id: string
        }
        Update: {
          balance_due_paise?: number
          checked_out_at?: string
          checked_out_by?: string | null
          checkout_condition?: string
          daily_rate_paise?: number
          damage_deduction_paise?: number
          deposit_paise?: number
          due_back_at?: string
          farmer_id?: string
          id?: string
          is_demo?: boolean
          late_charge_paise?: number
          late_fee_paise_per_day?: number
          notes?: string | null
          refund_paise?: number
          rental_charge_paise?: number
          return_condition?: string | null
          returned_at?: string | null
          status?: string
          tool_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tool_rentals_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_rentals_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
      tools: {
        Row: {
          category: string
          code: string
          created_at: string
          daily_rate_paise: number
          deposit_paise: number
          id: string
          is_demo: boolean
          name_en: string
          name_hi: string
          status: string
        }
        ComputedFields: never
        Insert: {
          category: string
          code: string
          created_at?: string
          daily_rate_paise?: number
          deposit_paise?: number
          id?: string
          is_demo?: boolean
          name_en: string
          name_hi: string
          status?: string
        }
        Update: {
          category?: string
          code?: string
          created_at?: string
          daily_rate_paise?: number
          deposit_paise?: number
          id?: string
          is_demo?: boolean
          name_en?: string
          name_hi?: string
          status?: string
        }
        Relationships: []
      }
      village_travel_times: {
        Row: {
          from_village_id: string
          id: string
          to_village_id: string
          travel_minutes: number
        }
        ComputedFields: never
        Insert: {
          from_village_id: string
          id?: string
          to_village_id: string
          travel_minutes: number
        }
        Update: {
          from_village_id?: string
          id?: string
          to_village_id?: string
          travel_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "village_travel_times_from_village_id_fkey"
            columns: ["from_village_id"]
            isOneToOne: false
            referencedRelation: "villages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "village_travel_times_to_village_id_fkey"
            columns: ["to_village_id"]
            isOneToOne: false
            referencedRelation: "villages"
            referencedColumns: ["id"]
          },
        ]
      }
      villages: {
        Row: {
          created_at: string
          default_travel_minutes: number
          distance_km: number
          district_id: string
          id: string
          is_demo: boolean
          name_en: string
          name_hi: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_travel_minutes?: number
          distance_km?: number
          district_id: string
          id?: string
          is_demo?: boolean
          name_en: string
          name_hi: string
        }
        Update: {
          created_at?: string
          default_travel_minutes?: number
          distance_km?: number
          district_id?: string
          id?: string
          is_demo?: boolean
          name_en?: string
          name_hi?: string
        }
        Relationships: [
          {
            foreignKeyName: "villages_district_id_fkey"
            columns: ["district_id"]
            isOneToOne: false
            referencedRelation: "districts"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_events: {
        Row: {
          external_event_id: string
          id: string
          payload_hash: string
          processed_at: string
          provider: string
        }
        ComputedFields: never
        Insert: {
          external_event_id: string
          id?: string
          payload_hash: string
          processed_at?: string
          provider?: string
        }
        Update: {
          external_event_id?: string
          id?: string
          payload_hash?: string
          processed_at?: string
          provider?: string
        }
        Relationships: []
      }
      whatsapp_messages: {
        Row: {
          body_text: string
          created_at: string
          direction: string
          farmer_id: string | null
          id: string
          is_demo: boolean
          language: string
          mode: string
          payload: NonNullable<Json>
          phone: string
          provider_message_id: string | null
          status: string
          template_name: string | null
        }
        ComputedFields: never
        Insert: {
          body_text: string
          created_at?: string
          direction: string
          farmer_id?: string | null
          id?: string
          is_demo?: boolean
          language?: string
          mode?: string
          payload?: NonNullable<Json>
          phone: string
          provider_message_id?: string | null
          status?: string
          template_name?: string | null
        }
        Update: {
          body_text?: string
          created_at?: string
          direction?: string
          farmer_id?: string | null
          id?: string
          is_demo?: boolean
          language?: string
          mode?: string
          payload?: NonNullable<Json>
          phone?: string
          provider_message_id?: string | null
          status?: string
          template_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      checkin_small_tool: {
        Args: {
          p_damage_deduction_paise?: number
          p_mark_tool_damaged?: boolean
          p_notes?: string
          p_rental_id: string
          p_return_condition?: string
        }
        Returns: Json
      }
      checkout_small_tool: {
        Args: {
          p_checkout_condition?: string
          p_expected_days?: number
          p_farmer_id: string
          p_notes?: string
          p_tool_id: string
        }
        Returns: string
      }
      complete_machine_service: {
        Args: {
          p_cost_paise?: number
          p_machine_id: string
          p_notes?: string
          p_service_type?: string
          p_spare_part_id?: string
          p_spare_qty?: number
        }
        Returns: string
      }
      generate_bill_for_job_card: {
        Args: { p_job_card_id: string }
        Returns: string
      }
      generate_job_otp: { Args: { p_job_card_id: string }; Returns: string }
      rain_reschedule_bookings: {
        Args: {
          p_booking_ids: string[]
          p_reason: string
          p_shift_hours: number
        }
        Returns: number
      }
      report_machine_breakdown: {
        Args: {
          p_booking_id?: string
          p_description?: string
          p_machine_id: string
          p_severity?: string
        }
        Returns: Json
      }
      request_farmer_otp: { Args: { p_phone: string }; Returns: Json }
      verify_farmer_otp: {
        Args: { p_otp: string; p_phone: string }
        Returns: Json
      }
      verify_job_otp: {
        Args: { p_job_card_id: string; p_otp: string }
        Returns: boolean
      }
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
