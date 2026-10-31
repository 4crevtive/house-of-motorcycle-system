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
        Insert: {
          contact_type?: string
          contact_value: string
          created_at?: string
          customer_id: string
          id?: string
          is_primary?: boolean
          normalized_value?: string | null
        }
        Update: {
          contact_type?: string
          contact_value?: string
          created_at?: string
          customer_id?: string
          id?: string
          is_primary?: boolean
          normalized_value?: string | null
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
      stock_locations: {
        Row: {
          branch_id: string
          id: string
          is_active: boolean
          location_type: string
          name: string
        }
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
      user_roles: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          branch_id: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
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
          received_at: string
          supplier_id: string | null
          variant_id: string
        }
        Insert: {
          branch_id?: string
          chassis_normalized?: string | null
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
          received_at?: string
          supplier_id?: string | null
          variant_id: string
        }
        Update: {
          branch_id?: string
          chassis_normalized?: string | null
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
      approve_invoice: { Args: { p_invoice_id: string }; Returns: undefined }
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
      can_collect: { Args: { _user_id: string }; Returns: boolean }
      can_manage_inventory: { Args: { _user_id: string }; Returns: boolean }
      can_see_cost: { Args: { _user_id: string }; Returns: boolean }
      can_see_lead: { Args: { _lead_id: string }; Returns: boolean }
      can_verify_payments: { Args: { _user_id: string }; Returns: boolean }
      cancel_invoice: {
        Args: { p_invoice_id: string; p_reason: string }
        Returns: undefined
      }
      cancel_reservation: {
        Args: { p_reason: string; p_reservation_id: string }
        Returns: undefined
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
      crm_dashboard: { Args: never; Returns: Json }
      deliver_invoice: {
        Args: { p_checklist: Json; p_invoice_id: string }
        Returns: undefined
      }
      discount_limit_pct: { Args: { _user_id: string }; Returns: number }
      expire_due_reservations: { Args: never; Returns: number }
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
      is_crm_user: { Args: { _user_id: string }; Returns: boolean }
      is_manager: { Args: { _user_id: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      main_branch_id: { Args: never; Returns: string }
      normalize_phone: { Args: { p: string }; Returns: string }
      pass_unit_inspection: {
        Args: { p_location_id: string; p_unit_id: string }
        Returns: undefined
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
      reservation_verified_deposit: {
        Args: { _reservation_id: string }
        Returns: number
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
