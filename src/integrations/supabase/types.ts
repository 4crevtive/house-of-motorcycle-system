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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          label: string
          updated_at: string
          updated_by: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          key: string
          label: string
          updated_at?: string
          updated_by?: string | null
          value: number
        }
        Update: {
          key?: string
          label?: string
          updated_at?: string
          updated_by?: string | null
          value?: number
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          after_data: Json | null
          before_data: Json | null
          entity_id: string | null
          entity_type: string
          id: number
          occurred_at: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: never
          occurred_at?: string
          reason?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: never
          occurred_at?: string
          reason?: string | null
        }
        Relationships: []
      }
      branches: {
        Row: {
          address: string | null
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
        }
        Update: {
          address?: string | null
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
        }
        Relationships: []
      }
      brands: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      cash_counts: {
        Row: {
          cashbox_id: string
          counted: number
          counted_at: string
          counted_by: string | null
          difference: number | null
          expected: number
          id: string
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          cashbox_id: string
          counted: number
          counted_at?: string
          counted_by?: string | null
          difference?: never
          expected: number
          id?: string
          notes?: string | null
        }
        Update: {
          cashbox_id?: string
          counted?: number
          counted_at?: string
          counted_by?: string | null
          difference?: never
          expected?: number
          id?: string
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cash_counts_cashbox_id_fkey"
            columns: ["cashbox_id"]
            isOneToOne: false
            referencedRelation: "cashboxes"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_movements: {
        Row: {
          amount: number
          cashbox_id: string
          category: string | null
          created_by: string | null
          direction: string
          id: string
          kind: string
          notes: string | null
          occurred_at: string
          transfer_group: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          cashbox_id: string
          category?: string | null
          created_by?: string | null
          direction: string
          id?: string
          kind: string
          notes?: string | null
          occurred_at?: string
          transfer_group?: string | null
        }
        Update: {
          amount?: number
          cashbox_id?: string
          category?: string | null
          created_by?: string | null
          direction?: string
          id?: string
          kind?: string
          notes?: string | null
          occurred_at?: string
          transfer_group?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cash_movements_cashbox_id_fkey"
            columns: ["cashbox_id"]
            isOneToOne: false
            referencedRelation: "cashboxes"
            referencedColumns: ["id"]
          },
        ]
      }
      cashboxes: {
        Row: {
          box_type: string
          created_at: string
          id: string
          is_active: boolean
          methods: string[]
          name: string
        }
        ComputedFields: never
        Insert: {
          box_type: string
          created_at?: string
          id?: string
          is_active?: boolean
          methods?: string[]
          name: string
        }
        Update: {
          box_type?: string
          created_at?: string
          id?: string
          is_active?: boolean
          methods?: string[]
          name?: string
        }
        Relationships: []
      }
      commission_entries: {
        Row: {
          amount: number
          base_amount: number
          created_at: string
          entry_type: string
          id: string
          invoice_id: string
          payout_id: string | null
          rule_id: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          base_amount: number
          created_at?: string
          entry_type: string
          id?: string
          invoice_id: string
          payout_id?: string | null
          rule_id?: string | null
          status?: string
          user_id: string
        }
        Update: {
          amount?: number
          base_amount?: number
          created_at?: string
          entry_type?: string
          id?: string
          invoice_id?: string
          payout_id?: string | null
          rule_id?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_entries_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "sales_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commission_entries_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "commission_payouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commission_entries_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "commission_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_payouts: {
        Row: {
          amount: number
          cashbox_id: string | null
          id: string
          notes: string | null
          paid_at: string
          paid_by: string | null
          payout_number: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          cashbox_id?: string | null
          id?: string
          notes?: string | null
          paid_at?: string
          paid_by?: string | null
          payout_number?: string
          user_id: string
        }
        Update: {
          amount?: number
          cashbox_id?: string | null
          id?: string
          notes?: string | null
          paid_at?: string
          paid_by?: string | null
          payout_number?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_payouts_cashbox_id_fkey"
            columns: ["cashbox_id"]
            isOneToOne: false
            referencedRelation: "cashboxes"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_rules: {
        Row: {
          created_at: string
          created_by: string | null
          effective_from: string
          fixed_per_unit: number
          id: string
          pct: number
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          effective_from?: string
          fixed_per_unit?: number
          id?: string
          pct?: number
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          effective_from?: string
          fixed_per_unit?: number
          id?: string
          pct?: number
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      customer_contacts: {
        Row: {
          contact_type: string
          contact_value: string
          created_at: string
          customer_id: string
          id: string
          is_primary: boolean
          normalized_value: string | null
        }
        ComputedFields: never
        Insert: {
          contact_type?: string
          contact_value: string
          created_at?: string
          customer_id: string
          id?: string
          is_primary?: boolean
          normalized_value?: never
        }
        Update: {
          contact_type?: string
          contact_value?: string
          created_at?: string
          customer_id?: string
          id?: string
          is_primary?: boolean
          normalized_value?: never
        }
        Relationships: [
          {
            foreignKeyName: "customer_contacts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_feedback: {
        Row: {
          comment: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          invoice_id: string
          rating: number
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          invoice_id: string
          rating: number
        }
        Update: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          invoice_id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_feedback_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_feedback_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: true
            referencedRelation: "sales_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address: string | null
          archived_at: string | null
          area: string | null
          city: string | null
          created_at: string
          created_by: string | null
          customer_code: string
          customer_type: string
          estimated_budget: number | null
          full_name: string
          id: string
          interests: string | null
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          archived_at?: string | null
          area?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          customer_code?: string
          customer_type?: string
          estimated_budget?: number | null
          full_name: string
          id?: string
          interests?: string | null
          notes?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          archived_at?: string | null
          area?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          customer_code?: string
          customer_type?: string
          estimated_budget?: number | null
          full_name?: string
          id?: string
          interests?: string | null
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      follow_ups: {
        Row: {
          assigned_to: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          due_at: string
          id: string
          lead_id: string
          notes: string | null
          outcome: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          due_at: string
          id?: string
          lead_id: string
          notes?: string | null
          outcome?: string | null
          status?: string
        }
        Update: {
          assigned_to?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          due_at?: string
          id?: string
          lead_id?: string
          notes?: string | null
          outcome?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_ups_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_ups_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      installment_contracts: {
        Row: {
          base_paid: number
          contract_number: string
          created_at: string
          created_by: string | null
          current_version: number
          customer_id: string
          financed_amount: number
          guarantor_name: string | null
          guarantor_phone: string | null
          id: string
          invoice_id: string
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          base_paid?: number
          contract_number?: string
          created_at?: string
          created_by?: string | null
          current_version?: number
          customer_id: string
          financed_amount: number
          guarantor_name?: string | null
          guarantor_phone?: string | null
          id?: string
          invoice_id: string
          notes?: string | null
        }
        Update: {
          base_paid?: number
          contract_number?: string
          created_at?: string
          created_by?: string | null
          current_version?: number
          customer_id?: string
          financed_amount?: number
          guarantor_name?: string | null
          guarantor_phone?: string | null
          id?: string
          invoice_id?: string
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "installment_contracts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_contracts_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: true
            referencedRelation: "sales_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      installment_schedule: {
        Row: {
          amount: number
          contract_id: string
          created_at: string
          due_date: string
          id: string
          reason: string | null
          seq: number
          version: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          contract_id: string
          created_at?: string
          due_date: string
          id?: string
          reason?: string | null
          seq: number
          version: number
        }
        Update: {
          amount?: number
          contract_id?: string
          created_at?: string
          due_date?: string
          id?: string
          reason?: string | null
          seq?: number
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "installment_schedule_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "installment_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          from_location_id: string | null
          id: string
          movement_type: string
          notes: string | null
          occurred_at: string
          performed_by: string | null
          to_location_id: string | null
          vehicle_unit_id: string
        }
        ComputedFields: never
        Insert: {
          from_location_id?: string | null
          id?: string
          movement_type: string
          notes?: string | null
          occurred_at?: string
          performed_by?: string | null
          to_location_id?: string | null
          vehicle_unit_id: string
        }
        Update: {
          from_location_id?: string | null
          id?: string
          movement_type?: string
          notes?: string | null
          occurred_at?: string
          performed_by?: string | null
          to_location_id?: string | null
          vehicle_unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_from_location_id_fkey"
            columns: ["from_location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_to_location_id_fkey"
            columns: ["to_location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_vehicle_unit_id_fkey"
            columns: ["vehicle_unit_id"]
            isOneToOne: false
            referencedRelation: "vehicle_units"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_activities: {
        Row: {
          activity_type: string
          actor_user_id: string | null
          description: string | null
          id: string
          lead_id: string
          occurred_at: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          actor_user_id?: string | null
          description?: string | null
          id?: string
          lead_id: string
          occurred_at?: string
        }
        Update: {
          activity_type?: string
          actor_user_id?: string | null
          description?: string | null
          id?: string
          lead_id?: string
          occurred_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_assignments: {
        Row: {
          assigned_by: string | null
          assigned_to: string
          ended_at: string | null
          id: string
          lead_id: string
          reason: string | null
          started_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          assigned_to: string
          ended_at?: string | null
          id?: string
          lead_id: string
          reason?: string | null
          started_at?: string
        }
        Update: {
          assigned_by?: string | null
          assigned_to?: string
          ended_at?: string | null
          id?: string
          lead_id?: string
          reason?: string | null
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_assignments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_lost_reasons: {
        Row: {
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      lead_stage_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          from_stage: string | null
          id: string
          lead_id: string
          to_stage: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          from_stage?: string | null
          id?: string
          lead_id: string
          to_stage: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          from_stage?: string | null
          id?: string
          lead_id?: string
          to_stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_stage_history_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          branch_id: string
          closed_at: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          estimated_budget: number | null
          first_contact_at: string | null
          id: string
          idempotency_key: string | null
          interest_notes: string | null
          interested_variant_id: string | null
          lead_number: string
          lost_reason_id: string | null
          owner_user_id: string
          payment_preference: string | null
          priority: string
          sale_value: number | null
          source: string
          stage: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          estimated_budget?: number | null
          first_contact_at?: string | null
          id?: string
          idempotency_key?: string | null
          interest_notes?: string | null
          interested_variant_id?: string | null
          lead_number?: string
          lost_reason_id?: string | null
          owner_user_id?: string
          payment_preference?: string | null
          priority?: string
          sale_value?: number | null
          source?: string
          stage?: string
          updated_at?: string
        }
        Update: {
          branch_id?: string
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          estimated_budget?: number | null
          first_contact_at?: string | null
          id?: string
          idempotency_key?: string | null
          interest_notes?: string | null
          interested_variant_id?: string | null
          lead_number?: string
          lost_reason_id?: string | null
          owner_user_id?: string
          payment_preference?: string | null
          priority?: string
          sale_value?: number | null
          source?: string
          stage?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_interested_variant_id_fkey"
            columns: ["interested_variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_lost_reason_id_fkey"
            columns: ["lost_reason_id"]
            isOneToOne: false
            referencedRelation: "lead_lost_reasons"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          customer_id: string
          id: string
          invoice_id: string | null
          kind: string
          method: string
          notes: string | null
          receipt_number: string
          received_at: string
          received_by: string | null
          reference: string | null
          reservation_id: string | null
          status: string
          verified_at: string | null
          verified_by: string | null
          void_reason: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          customer_id: string
          id?: string
          invoice_id?: string | null
          kind: string
          method?: string
          notes?: string | null
          receipt_number?: string
          received_at?: string
          received_by?: string | null
          reference?: string | null
          reservation_id?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
          void_reason?: string | null
        }
        Update: {
          amount?: number
          customer_id?: string
          id?: string
          invoice_id?: string | null
          kind?: string
          method?: string
          notes?: string | null
          receipt_number?: string
          received_at?: string
          received_by?: string | null
          reference?: string | null
          reservation_id?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
          void_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "sales_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      product_models: {
        Row: {
          brand_id: string
          category: string
          created_at: string
          description: string | null
          engine_cc: number | null
          id: string
          is_active: boolean
          model_year: number | null
          name: string
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          category: string
          created_at?: string
          description?: string | null
          engine_cc?: number | null
          id?: string
          is_active?: boolean
          model_year?: number | null
          name: string
        }
        Update: {
          brand_id?: string
          category?: string
          created_at?: string
          description?: string | null
          engine_cc?: number | null
          id?: string
          is_active?: boolean
          model_year?: number | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_models_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          color: string | null
          created_at: string
          edition: string | null
          id: string
          is_active: boolean
          minimum_sale_price: number | null
          product_model_id: string
          sale_price: number | null
          updated_at: string
          variant_code: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          edition?: string | null
          id?: string
          is_active?: boolean
          minimum_sale_price?: number | null
          product_model_id: string
          sale_price?: number | null
          updated_at?: string
          variant_code: string
        }
        Update: {
          color?: string | null
          created_at?: string
          edition?: string | null
          id?: string
          is_active?: boolean
          minimum_sale_price?: number | null
          product_model_id?: string
          sale_price?: number | null
          updated_at?: string
          variant_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_model_id_fkey"
            columns: ["product_model_id"]
            isOneToOne: false
            referencedRelation: "product_models"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          branch_id: string | null
          created_at: string
          email: string | null
          employee_code: string | null
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          email?: string | null
          employee_code?: string | null
          full_name?: string
          id: string
          is_active?: boolean
          phone?: string | null
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          email?: string | null
          employee_code?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_lines: {
        Row: {
          id: string
          po_id: string
          quantity: number
          received_qty: number
          unit_cost: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          po_id: string
          quantity: number
          received_qty?: number
          unit_cost: number
          variant_id: string
        }
        Update: {
          id?: string
          po_id?: string
          quantity?: number
          received_qty?: number
          unit_cost?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_lines_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          cancel_reason: string | null
          created_at: string
          created_by: string | null
          expected_at: string | null
          id: string
          notes: string | null
          po_number: string
          status: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          cancel_reason?: string | null
          created_at?: string
          created_by?: string | null
          expected_at?: string | null
          id?: string
          notes?: string | null
          po_number?: string
          status?: string
          supplier_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          cancel_reason?: string | null
          created_at?: string
          created_by?: string | null
          expected_at?: string | null
          id?: string
          notes?: string | null
          po_number?: string
          status?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations: {
        Row: {
          agreed_price: number
          branch_id: string
          cancel_reason: string | null
          cancelled_at: string | null
          confirmed_at: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          deposit_required: number
          expires_at: string
          id: string
          lead_id: string | null
          notes: string | null
          reservation_number: string
          status: string
          vehicle_unit_id: string
        }
        ComputedFields: never
        Insert: {
          agreed_price: number
          branch_id?: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          deposit_required: number
          expires_at: string
          id?: string
          lead_id?: string | null
          notes?: string | null
          reservation_number?: string
          status?: string
          vehicle_unit_id: string
        }
        Update: {
          agreed_price?: number
          branch_id?: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          deposit_required?: number
          expires_at?: string
          id?: string
          lead_id?: string | null
          notes?: string | null
          reservation_number?: string
          status?: string
          vehicle_unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservations_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_vehicle_unit_id_fkey"
            columns: ["vehicle_unit_id"]
            isOneToOne: false
            referencedRelation: "vehicle_units"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_invoice_lines: {
        Row: {
          id: string
          invoice_id: string
          list_price: number
          minimum_price: number | null
          unit_price: number
          vehicle_unit_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          invoice_id: string
          list_price: number
          minimum_price?: number | null
          unit_price: number
          vehicle_unit_id: string
        }
        Update: {
          id?: string
          invoice_id?: string
          list_price?: number
          minimum_price?: number | null
          unit_price?: number
          vehicle_unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "sales_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_invoice_lines_vehicle_unit_id_fkey"
            columns: ["vehicle_unit_id"]
            isOneToOne: false
            referencedRelation: "vehicle_units"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_invoices: {
        Row: {
          approval_reason: string | null
          approved_at: string | null
          approved_by: string | null
          branch_id: string
          cancel_reason: string | null
          cancelled_at: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          delivered_at: string | null
          delivered_by: string | null
          delivery_checklist: Json | null
          delivery_status: string
          deposit_applied: number
          discount_amount: number
          discount_reason: string | null
          finance_charge: number
          id: string
          invoice_number: string
          lead_id: string | null
          notes: string | null
          payment_type: string
          reservation_id: string | null
          status: string
          subtotal: number
          total: number
        }
        ComputedFields: never
        Insert: {
          approval_reason?: string | null
          approved_at?: string | null
          approved_by?: string | null
          branch_id?: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          delivered_at?: string | null
          delivered_by?: string | null
          delivery_checklist?: Json | null
          delivery_status?: string
          deposit_applied?: number
          discount_amount?: number
          discount_reason?: string | null
          finance_charge?: number
          id?: string
          invoice_number?: string
          lead_id?: string | null
          notes?: string | null
          payment_type?: string
          reservation_id?: string | null
          status?: string
          subtotal: number
          total: number
        }
        Update: {
          approval_reason?: string | null
          approved_at?: string | null
          approved_by?: string | null
          branch_id?: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          delivered_at?: string | null
          delivered_by?: string | null
          delivery_checklist?: Json | null
          delivery_status?: string
          deposit_applied?: number
          discount_amount?: number
          discount_reason?: string | null
          finance_charge?: number
          id?: string
          invoice_number?: string
          lead_id?: string | null
          notes?: string | null
          payment_type?: string
          reservation_id?: string | null
          status?: string
          subtotal?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_invoices_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_invoices_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_invoices_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      service_cases: {
        Row: {
          assigned_to: string | null
          case_number: string
          case_type: string
          created_at: string
          created_by: string | null
          customer_id: string
          description: string
          id: string
          invoice_id: string | null
          priority: string
          resolution: string | null
          resolved_at: string | null
          status: string
          updated_at: string
          vehicle_unit_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          case_number?: string
          case_type: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          description: string
          id?: string
          invoice_id?: string | null
          priority?: string
          resolution?: string | null
          resolved_at?: string | null
          status?: string
          updated_at?: string
          vehicle_unit_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          case_number?: string
          case_type?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          description?: string
          id?: string
          invoice_id?: string | null
          priority?: string
          resolution?: string | null
          resolved_at?: string | null
          status?: string
          updated_at?: string
          vehicle_unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_cases_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_cases_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "sales_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_cases_vehicle_unit_id_fkey"
            columns: ["vehicle_unit_id"]
            isOneToOne: false
            referencedRelation: "vehicle_units"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_locations: {
        Row: {
          branch_id: string
          id: string
          is_active: boolean
          location_type: string
          name: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string
          id?: string
          is_active?: boolean
          location_type: string
          name: string
        }
        Update: {
          branch_id?: string
          id?: string
          is_active?: boolean
          location_type?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_locations_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          tax_reference: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          tax_reference?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          tax_reference?: string | null
        }
        Relationships: []
      }
      unit_paperwork: {
        Row: {
          invoice_id: string
          notes: string | null
          status: string
          updated_at: string
          updated_by: string | null
          vehicle_unit_id: string
        }
        ComputedFields: never
        Insert: {
          invoice_id: string
          notes?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          vehicle_unit_id: string
        }
        Update: {
          invoice_id?: string
          notes?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          vehicle_unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "unit_paperwork_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "sales_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_paperwork_vehicle_unit_id_fkey"
            columns: ["vehicle_unit_id"]
            isOneToOne: true
            referencedRelation: "vehicle_units"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          branch_id: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          branch_id?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          branch_id?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      variant_price_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: string
          minimum_sale_price: number | null
          sale_price: number | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          minimum_sale_price?: number | null
          sale_price?: number | null
          variant_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          minimum_sale_price?: number | null
          sale_price?: number | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "variant_price_history_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_unit_costs: {
        Row: {
          landed_cost: number
          purchase_cost: number
          updated_at: string
          vehicle_unit_id: string
        }
        ComputedFields: never
        Insert: {
          landed_cost?: number
          purchase_cost: number
          updated_at?: string
          vehicle_unit_id: string
        }
        Update: {
          landed_cost?: number
          purchase_cost?: number
          updated_at?: string
          vehicle_unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_unit_costs_vehicle_unit_id_fkey"
            columns: ["vehicle_unit_id"]
            isOneToOne: true
            referencedRelation: "vehicle_units"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_units: {
        Row: {
          branch_id: string
          chassis_normalized: string | null
          chassis_number: string
          condition_status: string
          created_at: string
          created_by: string | null
          engine_number: string | null
          entry_source: string
          id: string
          lifecycle_status: string
          location_id: string | null
          notes: string | null
          purchase_order_line_id: string | null
          received_at: string
          supplier_id: string | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string
          chassis_normalized?: never
          chassis_number: string
          condition_status?: string
          created_at?: string
          created_by?: string | null
          engine_number?: string | null
          entry_source?: string
          id?: string
          lifecycle_status?: string
          location_id?: string | null
          notes?: string | null
          purchase_order_line_id?: string | null
          received_at?: string
          supplier_id?: string | null
          variant_id: string
        }
        Update: {
          branch_id?: string
          chassis_normalized?: never
          chassis_number?: string
          condition_status?: string
          created_at?: string
          created_by?: string | null
          engine_number?: string | null
          entry_source?: string
          id?: string
          lifecycle_status?: string
          location_id?: string | null
          notes?: string | null
          purchase_order_line_id?: string | null
          received_at?: string
          supplier_id?: string | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_units_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_units_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_units_purchase_order_line_id_fkey"
            columns: ["purchase_order_line_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_units_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_units_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accrue_commission: { Args: { _invoice_id: string }; Returns: undefined }
      add_cash_movement: {
        Args: {
          p_amount: number
          p_cashbox_id: string
          p_category: string
          p_direction: string
          p_kind: string
          p_notes: string
        }
        Returns: string
      }
      approve_invoice: { Args: { p_invoice_id: string }; Returns: undefined }
      approve_purchase_order: { Args: { p_po_id: string }; Returns: undefined }
      assign_lead: {
        Args: { p_lead_id: string; p_new_owner: string; p_reason: string }
        Returns: undefined
      }
      audit_event: {
        Args: {
          p_action: string
          p_after: Json
          p_entity_id: string
          p_entity_type: string
          p_reason?: string
        }
        Returns: undefined
      }
      build_installment_schedule: {
        Args: {
          _amount: number
          _contract_id: string
          _count: number
          _first: string
          _interval: number
          _reason: string
          _version: number
        }
        Returns: undefined
      }
      can_collect: { Args: { _user_id: string }; Returns: boolean }
      can_finance: { Args: { _user_id: string }; Returns: boolean }
      can_manage_inventory: { Args: { _user_id: string }; Returns: boolean }
      can_see_cost: { Args: { _user_id: string }; Returns: boolean }
      can_see_lead: { Args: { _lead_id: string }; Returns: boolean }
      can_verify_payments: { Args: { _user_id: string }; Returns: boolean }
      cancel_invoice: {
        Args: { p_invoice_id: string; p_reason: string }
        Returns: undefined
      }
      cancel_purchase_order: {
        Args: { p_po_id: string; p_reason: string }
        Returns: undefined
      }
      cancel_reservation: {
        Args: { p_reason: string; p_reservation_id: string }
        Returns: undefined
      }
      cashbox_balance: { Args: { _cashbox_id: string }; Returns: number }
      cashbox_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      close_cash_count: {
        Args: { p_cashbox_id: string; p_counted: number; p_notes: string }
        Returns: undefined
      }
      create_customer: {
        Args: {
          p_city?: string
          p_customer_type?: string
          p_full_name: string
          p_notes?: string
          p_phone: string
        }
        Returns: Json
      }
      create_installment_contract: {
        Args: {
          p_count: number
          p_first_due: string
          p_guarantor_name: string
          p_guarantor_phone: string
          p_interval_months: number
          p_invoice_id: string
          p_notes: string
        }
        Returns: string
      }
      create_installment_sale: {
        Args: {
          p_count: number
          p_customer_id: string
          p_discount_reason: string
          p_first_due: string
          p_guarantor_name: string
          p_guarantor_phone: string
          p_interest_pct: number
          p_interval_months: number
          p_lead_id: string
          p_notes: string
          p_prices: number[]
          p_reservation_id: string
          p_unit_ids: string[]
        }
        Returns: Json
      }
      create_invoice: {
        Args: {
          p_customer_id: string
          p_discount_reason: string
          p_lead_id: string
          p_notes: string
          p_payment_type: string
          p_prices: number[]
          p_reservation_id: string
          p_unit_ids: string[]
        }
        Returns: string
      }
      create_lead: {
        Args: {
          p_budget?: number
          p_city?: string
          p_customer_type?: string
          p_follow_up_at?: string
          p_full_name: string
          p_idempotency_key?: string
          p_interested_variant_id?: string
          p_notes?: string
          p_owner_user_id?: string
          p_payment_preference?: string
          p_phone: string
          p_source: string
        }
        Returns: Json
      }
      create_purchase_order: {
        Args: {
          p_costs: number[]
          p_expected_at: string
          p_notes: string
          p_quantities: number[]
          p_supplier_id: string
          p_variant_ids: string[]
        }
        Returns: string
      }
      create_reservation: {
        Args: {
          p_agreed_price: number
          p_customer_id: string
          p_deposit: number
          p_lead_id: string
          p_notes: string
          p_unit_id: string
        }
        Returns: string
      }
      crm_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      deliver_invoice: {
        Args: { p_checklist: Json; p_invoice_id: string }
        Returns: undefined
      }
      discount_limit_pct: { Args: { _user_id: string }; Returns: number }
      expire_due_reservations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      extend_reservation: {
        Args: { p_days: number; p_reservation_id: string }
        Returns: undefined
      }
      finalize_invoice_approval: {
        Args: { _invoice_id: string }
        Returns: undefined
      }
      get_setting: { Args: { _key: string }; Returns: number }
      global_search: { Args: { q: string }; Returns: Json }
      has_any_role: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      invoice_balance: { Args: { _invoice_id: string }; Returns: number }
      invoice_paid_total: { Args: { _invoice_id: string }; Returns: number }
      is_crm_user: { Args: { _user_id: string }; Returns: boolean }
      is_manager: { Args: { _user_id: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      main_branch_id: { Args: Record<PropertyKey, never>; Returns: string }
      normalize_phone: { Args: { p: string }; Returns: string }
      pass_unit_inspection: {
        Args: { p_location_id: string; p_unit_id: string }
        Returns: undefined
      }
      pay_commissions: {
        Args: { p_cashbox_id: string; p_notes: string; p_user_id: string }
        Returns: string
      }
      receive_po_unit: {
        Args: {
          p_chassis: string
          p_engine: string
          p_line_id: string
          p_location_id: string
        }
        Returns: string
      }
      receive_vehicle: {
        Args: {
          p_chassis: string
          p_engine: string
          p_entry_source: string
          p_landed_cost: number
          p_location_id: string
          p_notes: string
          p_purchase_cost: number
          p_supplier_id: string
          p_variant_id: string
        }
        Returns: string
      }
      record_payment: {
        Args: {
          p_amount: number
          p_invoice_id: string
          p_method: string
          p_notes: string
          p_reference: string
          p_reservation_id: string
        }
        Returns: string
      }
      refresh_reservation_confirmation: {
        Args: { _reservation_id: string }
        Returns: undefined
      }
      reschedule_contract: {
        Args: {
          p_contract_id: string
          p_count: number
          p_first_due: string
          p_interval_months: number
          p_reason: string
        }
        Returns: undefined
      }
      reservation_verified_deposit: {
        Args: { _reservation_id: string }
        Returns: number
      }
      set_invoice_finance_pct: {
        Args: { p_invoice_id: string; p_pct: number }
        Returns: number
      }
      transfer_cash: {
        Args: {
          p_amount: number
          p_from: string
          p_notes: string
          p_to: string
        }
        Returns: undefined
      }
      transfer_unit: {
        Args: { p_notes: string; p_to_location: string; p_unit_id: string }
        Returns: undefined
      }
      verify_payment: { Args: { p_payment_id: string }; Returns: undefined }
      void_payment: {
        Args: { p_payment_id: string; p_reason: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "owner"
        | "general_manager"
        | "sales_manager"
        | "moderator"
        | "sales"
        | "inventory_manager"
        | "accountant"
        | "collections"
        | "viewer"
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
  public: {
    Enums: {
      app_role: [
        "owner",
        "general_manager",
        "sales_manager",
        "moderator",
        "sales",
        "inventory_manager",
        "accountant",
        "collections",
        "viewer",
      ],
    },
  },
} as const
