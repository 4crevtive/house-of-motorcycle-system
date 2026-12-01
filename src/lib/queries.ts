import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useVariants() {
  return useQuery({
    queryKey: ["variants"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_variants")
        .select("id, variant_code, color, edition, sale_price, minimum_sale_price, is_active, product_model_id, product_models(id, name, category, model_year, engine_cc, brands(id, name))")
        .order("variant_code");
      if (error) throw error;
      return data;
    },
  });
}

export function variantLabel(v: {
  variant_code: string;
  color: string | null;
  product_models: { name: string; brands: { name: string } | null } | null;
} | null | undefined) {
  if (!v) return "—";
  const m = v.product_models;
  return [m?.brands?.name, m?.name, v.color].filter(Boolean).join(" • ") || v.variant_code;
}

export function useLostReasons() {
  return useQuery({
    queryKey: ["lost-reasons"],
    queryFn: async () => {
      const { data, error } = await supabase.from("lead_lost_reasons").select("id, name").eq("is_active", true).order("name");
      if (error) throw error;
      return data;
    },
  });
}

export function useLocations() {
  return useQuery({
    queryKey: ["locations"],
    queryFn: async () => {
      const { data, error } = await supabase.from("stock_locations").select("id, name, location_type").eq("is_active", true).order("name");
      if (error) throw error;
      return data;
    },
  });
}

export function useSuppliers() {
  return useQuery({
    queryKey: ["suppliers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("suppliers").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("app_settings").select("key, value, label, updated_at, updated_by").order("key");
      if (error) throw error;
      return data;
    },
  });
}

export function useCustomerOptions() {
  return useQuery({
    queryKey: ["customer-options"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customers")
        .select("id, full_name, customer_code, customer_contacts(contact_value, normalized_value, is_primary)")
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Whether the database has the installment finance-charge migration (0005).
 * Screens hide the interest input until the column exists so selling keeps working.
 */
export function useFinanceChargeSupport() {
  return useQuery({
    queryKey: ["finance-charge-support"],
    staleTime: Infinity,
    queryFn: async () => {
      const { error } = await supabase.from("sales_invoices").select("finance_charge").limit(1);
      return !error;
    },
  });
}

export function useOpenLeadsForCustomer(customerId: string | null | undefined) {
  return useQuery({
    queryKey: ["customer-open-leads", customerId],
    enabled: !!customerId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select("id, lead_number, stage, interested_variant_id")
        .eq("customer_id", customerId as string)
        .not("stage", "in", "(won,lost)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useAvailableUnits(enabled = true) {
  return useQuery({
    queryKey: ["units", "available"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicle_units")
        .select("id, chassis_number, engine_number, variant_id, product_variants(variant_code, color, sale_price, minimum_sale_price, product_models(name, brands(name)))")
        .eq("lifecycle_status", "available")
        .order("received_at");
      if (error) throw error;
      return data;
    },
  });
}

export type Box = { id: string; name: string; box_type: string; methods: string[]; collected: number; moved_in: number; moved_out: number; balance: number };

/** Cashbox balances (returns [] for non-finance users). */
export function useCashboxes(enabled = true) {
  return useQuery({
    queryKey: ["cashboxes"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("cashbox_summary");
      if (error) throw error;
      return (data as unknown as Box[]) ?? [];
    },
  });
}
