
-- Lock down SECURITY DEFINER functions: trigger-only functions callable by nobody;
-- RLS helpers and commands callable by signed-in users only.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.audit_row() from public, anon, authenticated;
revoke execute on function public.lead_after_change() from public, anon, authenticated;
revoke execute on function public.track_variant_price() from public, anon, authenticated;
revoke execute on function public.audit_event(text,text,text,jsonb,text) from public, anon, authenticated;

revoke execute on function public.main_branch_id() from public, anon;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.has_any_role(uuid, public.app_role[]) from public, anon;
revoke execute on function public.is_staff(uuid) from public, anon;
revoke execute on function public.is_manager(uuid) from public, anon;
revoke execute on function public.is_crm_user(uuid) from public, anon;
revoke execute on function public.can_manage_inventory(uuid) from public, anon;
revoke execute on function public.can_see_cost(uuid) from public, anon;
revoke execute on function public.can_see_lead(uuid) from public, anon;
revoke execute on function public.create_lead(text,text,text,text,uuid,text,text,timestamptz,uuid,numeric,text,text) from public, anon;
revoke execute on function public.assign_lead(uuid,uuid,text) from public, anon;

grant execute on function public.main_branch_id() to authenticated;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;
grant execute on function public.has_any_role(uuid, public.app_role[]) to authenticated;
grant execute on function public.is_staff(uuid) to authenticated;
grant execute on function public.is_manager(uuid) to authenticated;
grant execute on function public.is_crm_user(uuid) to authenticated;
grant execute on function public.can_manage_inventory(uuid) to authenticated;
grant execute on function public.can_see_cost(uuid) to authenticated;
grant execute on function public.can_see_lead(uuid) to authenticated;

revoke execute on function public.crm_dashboard() from public, anon;
revoke execute on function public.global_search(text) from public, anon;
revoke execute on function public.receive_vehicle(uuid,text,text,uuid,uuid,text,numeric,numeric,text) from public, anon;
revoke execute on function public.pass_unit_inspection(uuid,uuid) from public, anon;
revoke execute on function public.transfer_unit(uuid,uuid,text) from public, anon;
grant execute on function public.receive_vehicle(uuid,text,text,uuid,uuid,text,numeric,numeric,text) to authenticated;
grant execute on function public.pass_unit_inspection(uuid,uuid) to authenticated;
grant execute on function public.transfer_unit(uuid,uuid,text) to authenticated;
