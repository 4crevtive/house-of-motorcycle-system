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
