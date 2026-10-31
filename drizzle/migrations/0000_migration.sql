
-- =========================================================
-- AL-AMIRIYA MOTO ERP/CRM — Phase 1 Foundation + Phase 2 CRM + Phase 3 Catalog/Inventory
-- =========================================================

-- ---------- ENUMS ----------
create type public.app_role as enum (
  'owner','general_manager','sales_manager','moderator','sales',
  'inventory_manager','accountant','collections','viewer'
);

-- ---------- HELPERS: phone normalization ----------
create or replace function public.normalize_phone(p text)
returns text language plpgsql immutable set search_path = public as $$
declare d text;
begin
  if p is null then return null; end if;
  d := translate(p, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  d := regexp_replace(d, '[^0-9]', '', 'g');
  if d like '0020%' then d := substring(d from 5); d := '0' || d;
  elsif d like '20%' and length(d) = 12 then d := '0' || substring(d from 3);
  elsif length(d) = 10 and d like '1%' then d := '0' || d;
  end if;
  return nullif(d, '');
end $$;

-- ---------- BRANCHES ----------
create table public.branches (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  address text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.branches to authenticated;
grant all on public.branches to service_role;
alter table public.branches enable row level security;

insert into public.branches (code, name, phone) values ('MAIN', 'الفرع الرئيسي', '01008197908');

create or replace function public.main_branch_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.branches where code = 'MAIN' limit 1
$$;

-- ---------- PROFILES ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  employee_code text unique,
  phone text,
  branch_id uuid references public.branches(id) default public.main_branch_id(),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

-- ---------- USER ROLES ----------
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  branch_id uuid references public.branches(id),
  assigned_by uuid,
  assigned_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select, insert, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

-- ---------- ROLE HELPERS ----------
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur
    join public.profiles p on p.id = ur.user_id and p.is_active
    where ur.user_id = _user_id and ur.role = _role
  )
$$;

create or replace function public.has_any_role(_user_id uuid, _roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur
    join public.profiles p on p.id = ur.user_id and p.is_active
    where ur.user_id = _user_id and ur.role = any(_roles)
  )
$$;

create or replace function public.is_staff(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur
    join public.profiles p on p.id = ur.user_id and p.is_active
    where ur.user_id = _user_id
  )
$$;

create or replace function public.is_manager(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(_user_id, array['owner','general_manager','sales_manager']::public.app_role[])
$$;

create or replace function public.is_crm_user(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(_user_id, array['owner','general_manager','sales_manager','moderator','sales']::public.app_role[])
$$;

create or replace function public.can_manage_inventory(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(_user_id, array['owner','general_manager','inventory_manager']::public.app_role[])
$$;

create or replace function public.can_see_cost(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(_user_id, array['owner','general_manager','inventory_manager','accountant']::public.app_role[])
$$;

-- profiles policies
create policy "staff read profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff(auth.uid()));
create policy "self update profile" on public.profiles for update to authenticated
  using (id = auth.uid() or public.has_role(auth.uid(), 'owner'))
  with check (id = auth.uid() or public.has_role(auth.uid(), 'owner'));

-- prevent non-owners from toggling is_active / employee_code on themselves
create or replace function public.guard_profile_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'owner') then
    new.is_active := old.is_active;
    new.employee_code := old.employee_code;
    new.branch_id := old.branch_id;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger trg_guard_profile_update before update on public.profiles
  for each row execute function public.guard_profile_update();

-- user_roles policies
create policy "read own or managers read roles" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_staff(auth.uid()));
create policy "owner assigns roles" on public.user_roles for insert to authenticated
  with check (public.has_role(auth.uid(), 'owner'));
create policy "owner removes roles" on public.user_roles for delete to authenticated
  using (public.has_role(auth.uid(), 'owner') and user_id <> auth.uid());

-- branches policies
create policy "staff read branches" on public.branches for select to authenticated
  using (public.is_staff(auth.uid()));
create policy "owner manage branches" on public.branches for all to authenticated
  using (public.has_any_role(auth.uid(), array['owner','general_manager']::public.app_role[]))
  with check (public.has_any_role(auth.uid(), array['owner','general_manager']::public.app_role[]));

-- new user -> profile; first user ever becomes owner
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), new.email)
  on conflict (id) do nothing;
  if not exists (select 1 from public.user_roles where role = 'owner') then
    insert into public.user_roles (user_id, role) values (new.id, 'owner');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- AUDIT ----------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  reason text,
  occurred_at timestamptz not null default now()
);
grant select on public.audit_logs to authenticated;
grant all on public.audit_logs to service_role;
alter table public.audit_logs enable row level security;
create policy "owners read audit" on public.audit_logs for select to authenticated
  using (public.has_any_role(auth.uid(), array['owner','general_manager']::public.app_role[]));

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  if tg_op = 'DELETE' then v_id := (to_jsonb(old)->>'id'); else v_id := (to_jsonb(new)->>'id'); end if;
  if v_id is null then
    v_id := coalesce(to_jsonb(new)->>'vehicle_unit_id', to_jsonb(old)->>'vehicle_unit_id');
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
  values (
    auth.uid(),
    case tg_op when 'INSERT' then 'CREATE' when 'UPDATE' then 'UPDATE' else 'DELETE' end,
    tg_table_name,
    v_id,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create or replace function public.audit_event(p_action text, p_entity_type text, p_entity_id text, p_after jsonb, p_reason text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, after_data, reason)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, p_after, p_reason)
$$;
revoke execute on function public.audit_event(text,text,text,jsonb,text) from public, anon, authenticated;

create trigger trg_audit_user_roles after insert or update or delete on public.user_roles
  for each row execute function public.audit_row();
create trigger trg_audit_profiles after update on public.profiles
  for each row execute function public.audit_row();

-- ---------- CATALOG ----------
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.product_models (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id),
  name text not null,
  category text not null check (category in ('motorcycle','scooter','tricycle')),
  model_year int,
  engine_cc int,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_model_id uuid not null references public.product_models(id),
  variant_code text unique not null,
  color text,
  edition text,
  sale_price numeric(14,2) check (sale_price is null or sale_price >= 0),
  minimum_sale_price numeric(14,2) check (minimum_sale_price is null or minimum_sale_price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.variant_price_history (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  sale_price numeric(14,2),
  minimum_sale_price numeric(14,2),
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  tax_reference text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.stock_locations (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) default public.main_branch_id(),
  name text not null,
  location_type text not null check (location_type in ('showroom','warehouse','inspection')),
  is_active boolean not null default true
);

grant select, insert, update on public.brands, public.product_models, public.product_variants, public.suppliers, public.stock_locations to authenticated;
grant select on public.variant_price_history to authenticated;
grant all on public.brands, public.product_models, public.product_variants, public.variant_price_history, public.suppliers, public.stock_locations to service_role;

alter table public.brands enable row level security;
alter table public.product_models enable row level security;
alter table public.product_variants enable row level security;
alter table public.variant_price_history enable row level security;
alter table public.suppliers enable row level security;
alter table public.stock_locations enable row level security;

create policy "staff read brands" on public.brands for select to authenticated using (public.is_staff(auth.uid()));
create policy "inv write brands" on public.brands for insert to authenticated with check (public.can_manage_inventory(auth.uid()));
create policy "inv update brands" on public.brands for update to authenticated using (public.can_manage_inventory(auth.uid())) with check (public.can_manage_inventory(auth.uid()));

create policy "staff read models" on public.product_models for select to authenticated using (public.is_staff(auth.uid()));
create policy "inv write models" on public.product_models for insert to authenticated with check (public.can_manage_inventory(auth.uid()));
create policy "inv update models" on public.product_models for update to authenticated using (public.can_manage_inventory(auth.uid())) with check (public.can_manage_inventory(auth.uid()));

create policy "staff read variants" on public.product_variants for select to authenticated using (public.is_staff(auth.uid()));
create policy "inv write variants" on public.product_variants for insert to authenticated with check (public.can_manage_inventory(auth.uid()));
create policy "inv update variants" on public.product_variants for update to authenticated using (public.can_manage_inventory(auth.uid())) with check (public.can_manage_inventory(auth.uid()));

create policy "staff read price history" on public.variant_price_history for select to authenticated using (public.is_staff(auth.uid()));

create policy "staff read suppliers" on public.suppliers for select to authenticated using (public.is_staff(auth.uid()));
create policy "inv write suppliers" on public.suppliers for insert to authenticated with check (public.can_manage_inventory(auth.uid()));
create policy "inv update suppliers" on public.suppliers for update to authenticated using (public.can_manage_inventory(auth.uid())) with check (public.can_manage_inventory(auth.uid()));

create policy "staff read locations" on public.stock_locations for select to authenticated using (public.is_staff(auth.uid()));
create policy "inv write locations" on public.stock_locations for insert to authenticated with check (public.can_manage_inventory(auth.uid()));
create policy "inv update locations" on public.stock_locations for update to authenticated using (public.can_manage_inventory(auth.uid())) with check (public.can_manage_inventory(auth.uid()));

insert into public.stock_locations (name, location_type) values
  ('صالة العرض', 'showroom'), ('المخزن', 'warehouse'), ('منطقة الفحص', 'inspection');

create or replace function public.track_variant_price()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.sale_price is distinct from old.sale_price or new.minimum_sale_price is distinct from old.minimum_sale_price then
    insert into public.variant_price_history (variant_id, sale_price, minimum_sale_price, changed_by)
    values (new.id, new.sale_price, new.minimum_sale_price, auth.uid());
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger trg_variant_price_ins after insert on public.product_variants for each row execute function public.track_variant_price();
create trigger trg_variant_price_upd before update on public.product_variants for each row execute function public.track_variant_price();
create trigger trg_audit_variants after insert or update on public.product_variants for each row execute function public.audit_row();
create trigger trg_audit_suppliers after insert or update on public.suppliers for each row execute function public.audit_row();

-- ---------- VEHICLE UNITS ----------
create table public.vehicle_units (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id),
  chassis_number text not null,
  chassis_normalized text generated always as (upper(regexp_replace(chassis_number, '[^A-Za-z0-9]', '', 'g'))) stored,
  engine_number text,
  branch_id uuid not null references public.branches(id) default public.main_branch_id(),
  location_id uuid references public.stock_locations(id),
  supplier_id uuid references public.suppliers(id),
  entry_source text not null default 'purchase' check (entry_source in ('purchase','opening_balance')),
  condition_status text not null default 'new' check (condition_status in ('new','used','damaged')),
  lifecycle_status text not null default 'in_inspection'
    check (lifecycle_status in ('in_inspection','available','reserved','sold','delivered','returned')),
  received_at timestamptz not null default now(),
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  constraint unit_has_source check (supplier_id is not null or entry_source = 'opening_balance')
);
create unique index vehicle_units_chassis_unique on public.vehicle_units (chassis_normalized);
create index vehicle_units_engine_idx on public.vehicle_units (upper(engine_number));

create table public.vehicle_unit_costs (
  vehicle_unit_id uuid primary key references public.vehicle_units(id) on delete cascade,
  purchase_cost numeric(14,2) not null check (purchase_cost >= 0),
  landed_cost numeric(14,2) not null default 0 check (landed_cost >= 0),
  updated_at timestamptz not null default now()
);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  vehicle_unit_id uuid not null references public.vehicle_units(id),
  movement_type text not null check (movement_type in ('receipt','transfer','inspection_pass','reservation','sale','delivery','return','adjustment')),
  from_location_id uuid references public.stock_locations(id),
  to_location_id uuid references public.stock_locations(id),
  notes text,
  performed_by uuid default auth.uid(),
  occurred_at timestamptz not null default now()
);

grant select, insert, update on public.vehicle_units to authenticated;
grant select, insert, update on public.vehicle_unit_costs to authenticated;
grant select, insert on public.inventory_movements to authenticated;
grant all on public.vehicle_units, public.vehicle_unit_costs, public.inventory_movements to service_role;

alter table public.vehicle_units enable row level security;
alter table public.vehicle_unit_costs enable row level security;
alter table public.inventory_movements enable row level security;

create policy "staff read units" on public.vehicle_units for select to authenticated using (public.is_staff(auth.uid()));
create policy "inv insert units" on public.vehicle_units for insert to authenticated with check (public.can_manage_inventory(auth.uid()));
create policy "inv update units" on public.vehicle_units for update to authenticated using (public.can_manage_inventory(auth.uid())) with check (public.can_manage_inventory(auth.uid()));

create policy "cost roles read costs" on public.vehicle_unit_costs for select to authenticated using (public.can_see_cost(auth.uid()));
create policy "inv insert costs" on public.vehicle_unit_costs for insert to authenticated with check (public.can_manage_inventory(auth.uid()));
create policy "inv update costs" on public.vehicle_unit_costs for update to authenticated using (public.can_manage_inventory(auth.uid())) with check (public.can_manage_inventory(auth.uid()));

create policy "staff read movements" on public.inventory_movements for select to authenticated using (public.is_staff(auth.uid()));
create policy "inv insert movements" on public.inventory_movements for insert to authenticated with check (public.can_manage_inventory(auth.uid()));

create trigger trg_audit_units after insert or update on public.vehicle_units for each row execute function public.audit_row();
create trigger trg_audit_costs after insert or update on public.vehicle_unit_costs for each row execute function public.audit_row();

-- receive vehicle command (atomic)
create or replace function public.receive_vehicle(
  p_variant_id uuid, p_chassis text, p_engine text, p_location_id uuid,
  p_supplier_id uuid, p_entry_source text, p_purchase_cost numeric, p_landed_cost numeric, p_notes text
) returns uuid language plpgsql security invoker set search_path = public as $$
declare v_id uuid;
begin
  if not public.can_manage_inventory(auth.uid()) then raise exception 'غير مصرح لك بإدخال مخزون'; end if;
  if exists (select 1 from public.vehicle_units where chassis_normalized = upper(regexp_replace(p_chassis, '[^A-Za-z0-9]', '', 'g'))) then
    raise exception 'رقم الشاسيه مسجل بالفعل';
  end if;
  insert into public.vehicle_units (variant_id, chassis_number, engine_number, location_id, supplier_id, entry_source, notes)
  values (p_variant_id, trim(p_chassis), nullif(trim(p_engine), ''), p_location_id, p_supplier_id, coalesce(p_entry_source, 'purchase'), p_notes)
  returning id into v_id;
  if p_purchase_cost is not null then
    insert into public.vehicle_unit_costs (vehicle_unit_id, purchase_cost, landed_cost)
    values (v_id, p_purchase_cost, coalesce(p_landed_cost, 0));
  end if;
  insert into public.inventory_movements (vehicle_unit_id, movement_type, to_location_id, notes)
  values (v_id, 'receipt', p_location_id, p_notes);
  return v_id;
end $$;

create or replace function public.pass_unit_inspection(p_unit_id uuid, p_location_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare v_from uuid;
begin
  if not public.can_manage_inventory(auth.uid()) then raise exception 'غير مصرح'; end if;
  select location_id into v_from from public.vehicle_units where id = p_unit_id and lifecycle_status in ('in_inspection','returned');
  if not found then raise exception 'الوحدة ليست في حالة فحص'; end if;
  update public.vehicle_units set lifecycle_status = 'available', location_id = coalesce(p_location_id, location_id) where id = p_unit_id;
  insert into public.inventory_movements (vehicle_unit_id, movement_type, from_location_id, to_location_id, notes)
  values (p_unit_id, 'inspection_pass', v_from, coalesce(p_location_id, v_from), 'اجتياز الفحص وإتاحة للبيع');
end $$;

create or replace function public.transfer_unit(p_unit_id uuid, p_to_location uuid, p_notes text)
returns void language plpgsql security invoker set search_path = public as $$
declare v_from uuid;
begin
  if not public.can_manage_inventory(auth.uid()) then raise exception 'غير مصرح'; end if;
  select location_id into v_from from public.vehicle_units where id = p_unit_id;
  update public.vehicle_units set location_id = p_to_location where id = p_unit_id;
  insert into public.inventory_movements (vehicle_unit_id, movement_type, from_location_id, to_location_id, notes)
  values (p_unit_id, 'transfer', v_from, p_to_location, p_notes);
end $$;

-- ---------- CRM ----------
create sequence public.customer_code_seq;
create sequence public.lead_number_seq;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_code text unique not null default ('C-' || lpad(nextval('public.customer_code_seq')::text, 6, '0')),
  full_name text not null,
  city text,
  area text,
  address text,
  customer_type text not null default 'potential' check (customer_type in ('potential','regular')),
  estimated_budget numeric(14,2),
  interests text,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index customers_name_idx on public.customers (full_name);

create table public.customer_contacts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  contact_type text not null default 'mobile' check (contact_type in ('mobile','whatsapp','landline','messenger','email')),
  contact_value text not null,
  normalized_value text generated always as (public.normalize_phone(contact_value)) stored,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create index customer_contacts_norm_idx on public.customer_contacts (normalized_value);

create table public.lead_lost_reasons (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true
);
insert into public.lead_lost_reasons (name) values
  ('السعر مرتفع'), ('اشترى من مكان آخر'), ('لا يوجد رد'), ('الموديل غير متاح'),
  ('رفض شروط التقسيط'), ('غير جاد / استفسار فقط'), ('أخرى');

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  lead_number text unique not null default ('L-' || lpad(nextval('public.lead_number_seq')::text, 6, '0')),
  customer_id uuid not null references public.customers(id),
  branch_id uuid not null references public.branches(id) default public.main_branch_id(),
  source text not null default 'whatsapp' check (source in ('whatsapp','messenger','facebook','instagram','tiktok','phone','walk_in','referral','other')),
  stage text not null default 'new' check (stage in ('new','contacted','qualified','interested','negotiation','reserved','won','lost')),
  interested_variant_id uuid references public.product_variants(id),
  interest_notes text,
  estimated_budget numeric(14,2),
  payment_preference text check (payment_preference in ('cash','installments','undecided')),
  owner_user_id uuid not null default auth.uid(),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  lost_reason_id uuid references public.lead_lost_reasons(id),
  sale_value numeric(14,2) check (sale_value is null or sale_value >= 0),
  idempotency_key text unique,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  first_contact_at timestamptz
);
create index leads_owner_idx on public.leads (owner_user_id);
create index leads_customer_idx on public.leads (customer_id);
create index leads_stage_idx on public.leads (stage);

create table public.lead_assignments (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  assigned_to uuid not null,
  assigned_by uuid,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  reason text
);
create unique index one_active_assignment_per_lead on public.lead_assignments (lead_id) where ended_at is null;

create table public.lead_stage_history (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  from_stage text,
  to_stage text not null,
  changed_by uuid,
  changed_at timestamptz not null default now()
);

create table public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  actor_user_id uuid default auth.uid(),
  activity_type text not null check (activity_type in ('call','whatsapp','messenger','visit','note','stage_change','assignment','follow_up','created')),
  description text,
  occurred_at timestamptz not null default now()
);
create index lead_activities_lead_idx on public.lead_activities (lead_id, occurred_at desc);

create table public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  customer_id uuid not null references public.customers(id),
  assigned_to uuid not null default auth.uid(),
  due_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','done','cancelled')),
  completed_at timestamptz,
  outcome text,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index follow_ups_due_idx on public.follow_ups (status, due_at);
create index follow_ups_assigned_idx on public.follow_ups (assigned_to);

-- lead visibility helper (security definer to avoid policy recursion)
create or replace function public.can_see_lead(_lead_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.leads l
    where l.id = _lead_id
      and (public.is_manager(auth.uid())
           or public.has_role(auth.uid(), 'viewer')
           or (public.is_crm_user(auth.uid()) and (l.owner_user_id = auth.uid() or l.created_by = auth.uid())))
  )
$$;

grant select, insert, update on public.customers, public.customer_contacts to authenticated;
grant delete on public.customer_contacts to authenticated;
grant select, insert, update on public.lead_lost_reasons to authenticated;
grant select, insert, update on public.leads to authenticated;
grant select on public.lead_assignments, public.lead_stage_history to authenticated;
grant select, insert on public.lead_activities to authenticated;
grant select, insert, update on public.follow_ups to authenticated;
grant all on public.customers, public.customer_contacts, public.lead_lost_reasons, public.leads,
  public.lead_assignments, public.lead_stage_history, public.lead_activities, public.follow_ups to service_role;

alter table public.customers enable row level security;
alter table public.customer_contacts enable row level security;
alter table public.lead_lost_reasons enable row level security;
alter table public.leads enable row level security;
alter table public.lead_assignments enable row level security;
alter table public.lead_stage_history enable row level security;
alter table public.lead_activities enable row level security;
alter table public.follow_ups enable row level security;

create policy "staff read customers" on public.customers for select to authenticated using (public.is_staff(auth.uid()));
create policy "crm insert customers" on public.customers for insert to authenticated with check (public.is_crm_user(auth.uid()));
create policy "crm update customers" on public.customers for update to authenticated using (public.is_crm_user(auth.uid())) with check (public.is_crm_user(auth.uid()));

create policy "staff read contacts" on public.customer_contacts for select to authenticated using (public.is_staff(auth.uid()));
create policy "crm insert contacts" on public.customer_contacts for insert to authenticated with check (public.is_crm_user(auth.uid()));
create policy "crm update contacts" on public.customer_contacts for update to authenticated using (public.is_crm_user(auth.uid())) with check (public.is_crm_user(auth.uid()));
create policy "managers delete contacts" on public.customer_contacts for delete to authenticated using (public.is_manager(auth.uid()));

create policy "staff read lost reasons" on public.lead_lost_reasons for select to authenticated using (public.is_staff(auth.uid()));
create policy "managers write lost reasons" on public.lead_lost_reasons for insert to authenticated with check (public.is_manager(auth.uid()));
create policy "managers update lost reasons" on public.lead_lost_reasons for update to authenticated using (public.is_manager(auth.uid())) with check (public.is_manager(auth.uid()));

create policy "read visible leads" on public.leads for select to authenticated
  using (public.is_manager(auth.uid()) or public.has_role(auth.uid(), 'viewer')
         or (public.is_crm_user(auth.uid()) and (owner_user_id = auth.uid() or created_by = auth.uid())));
create policy "crm insert leads" on public.leads for insert to authenticated with check (public.is_crm_user(auth.uid()));
create policy "owner or manager update leads" on public.leads for update to authenticated
  using (public.is_manager(auth.uid()) or (public.is_crm_user(auth.uid()) and owner_user_id = auth.uid()))
  with check (public.is_crm_user(auth.uid()));

create policy "read assignments of visible leads" on public.lead_assignments for select to authenticated using (public.can_see_lead(lead_id));
create policy "read history of visible leads" on public.lead_stage_history for select to authenticated using (public.can_see_lead(lead_id));
create policy "read activities of visible leads" on public.lead_activities for select to authenticated using (public.can_see_lead(lead_id));
create policy "add activities to visible leads" on public.lead_activities for insert to authenticated
  with check (public.is_crm_user(auth.uid()) and public.can_see_lead(lead_id) and actor_user_id = auth.uid());

create policy "read follow ups" on public.follow_ups for select to authenticated
  using (public.is_manager(auth.uid()) or public.has_role(auth.uid(), 'viewer') or assigned_to = auth.uid() or public.can_see_lead(lead_id));
create policy "crm insert follow ups" on public.follow_ups for insert to authenticated
  with check (public.is_crm_user(auth.uid()) and public.can_see_lead(lead_id));
create policy "update own follow ups" on public.follow_ups for update to authenticated
  using (public.is_manager(auth.uid()) or assigned_to = auth.uid())
  with check (public.is_crm_user(auth.uid()));

-- lead triggers: stage history, closed_at, lost reason, owner protection
create or replace function public.lead_before_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.owner_user_id is distinct from old.owner_user_id
     and coalesce(current_setting('app.assigning', true), '') <> 'on' then
    raise exception 'نقل العميل يتم من خلال إجراء التحويل فقط';
  end if;
  if new.stage is distinct from old.stage then
    if new.stage = 'lost' and new.lost_reason_id is null then
      raise exception 'يجب اختيار سبب الإغلاق';
    end if;
    if new.stage in ('won','lost') then new.closed_at := now(); else new.closed_at := null; end if;
    if old.stage = 'new' and new.first_contact_at is null then new.first_contact_at := now(); end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger trg_lead_before_update before update on public.leads for each row execute function public.lead_before_update();

create or replace function public.lead_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.lead_stage_history (lead_id, from_stage, to_stage, changed_by) values (new.id, null, new.stage, auth.uid());
  elsif new.stage is distinct from old.stage then
    insert into public.lead_stage_history (lead_id, from_stage, to_stage, changed_by) values (new.id, old.stage, new.stage, auth.uid());
    insert into public.lead_activities (lead_id, actor_user_id, activity_type, description)
      values (new.id, auth.uid(), 'stage_change', old.stage || ' → ' || new.stage);
    if new.stage in ('won','lost') then
      update public.follow_ups set status = 'cancelled', notes = coalesce(notes || ' — ', '') || 'إغلاق تلقائي بعد إغلاق الفرصة'
      where lead_id = new.id and status = 'pending';
    end if;
  end if;
  return new;
end $$;
create trigger trg_lead_after_change after insert or update on public.leads for each row execute function public.lead_after_change();
create trigger trg_audit_leads after insert or update on public.leads for each row execute function public.audit_row();
create trigger trg_audit_customers after insert or update on public.customers for each row execute function public.audit_row();

create or replace function public.follow_up_before_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'done' and old.status <> 'done' then new.completed_at := now(); end if;
  if new.status = 'pending' then new.completed_at := null; end if;
  return new;
end $$;
create trigger trg_follow_up_before_update before update on public.follow_ups for each row execute function public.follow_up_before_update();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create trigger trg_customers_touch before update on public.customers for each row execute function public.touch_updated_at();

-- ---------- COMMAND: create_lead (W-01) ----------
create or replace function public.create_lead(
  p_full_name text,
  p_phone text,
  p_source text,
  p_customer_type text default 'potential',
  p_owner_user_id uuid default null,
  p_city text default null,
  p_notes text default null,
  p_follow_up_at timestamptz default null,
  p_interested_variant_id uuid default null,
  p_budget numeric default null,
  p_payment_preference text default null,
  p_idempotency_key text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := public.normalize_phone(p_phone);
  v_customer uuid;
  v_existing boolean := false;
  v_lead uuid;
  v_owner uuid := coalesce(p_owner_user_id, auth.uid());
begin
  if not public.is_crm_user(v_uid) then raise exception 'غير مصرح لك بإضافة عملاء'; end if;
  if coalesce(trim(p_full_name), '') = '' then raise exception 'اسم العميل مطلوب'; end if;
  if v_norm is null or length(v_norm) < 8 then raise exception 'رقم الهاتف غير صحيح'; end if;
  if v_owner <> v_uid and not public.is_manager(v_uid) then raise exception 'لا يمكنك تعيين العميل لموظف آخر'; end if;
  if not public.is_crm_user(v_owner) then raise exception 'الموظف المختار ليس لديه صلاحية CRM'; end if;

  if p_idempotency_key is not null then
    select id, customer_id into v_lead, v_customer from public.leads where idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object('lead_id', v_lead, 'customer_id', v_customer, 'existing_customer', true, 'duplicate_request', true);
    end if;
  end if;

  select c.id into v_customer
  from public.customer_contacts cc join public.customers c on c.id = cc.customer_id
  where cc.normalized_value = v_norm and c.archived_at is null
  order by c.created_at limit 1;

  if v_customer is not null then
    v_existing := true;
    if p_customer_type = 'regular' then
      update public.customers set customer_type = 'regular' where id = v_customer;
    end if;
  else
    insert into public.customers (full_name, city, customer_type, estimated_budget, notes, created_by)
    values (trim(p_full_name), p_city, coalesce(p_customer_type, 'potential'), p_budget, null, v_uid)
    returning id into v_customer;
    insert into public.customer_contacts (customer_id, contact_type, contact_value, is_primary)
    values (v_customer, 'mobile', trim(p_phone), true);
  end if;

  insert into public.leads (customer_id, source, owner_user_id, interested_variant_id, estimated_budget,
                            payment_preference, interest_notes, created_by, idempotency_key)
  values (v_customer, coalesce(p_source, 'other'), v_owner, p_interested_variant_id, p_budget,
          p_payment_preference, p_notes, v_uid, p_idempotency_key)
  returning id into v_lead;

  insert into public.lead_assignments (lead_id, assigned_to, assigned_by, reason)
  values (v_lead, v_owner, v_uid, 'تعيين أولي');

  insert into public.lead_activities (lead_id, actor_user_id, activity_type, description)
  values (v_lead, v_uid, 'created', case when v_existing then 'فرصة جديدة لعميل مسجل مسبقًا' else 'تسجيل عميل جديد' end
          || coalesce(' — ' || p_notes, ''));

  insert into public.follow_ups (lead_id, customer_id, assigned_to, due_at, notes, created_by)
  values (v_lead, v_customer, v_owner, coalesce(p_follow_up_at, now() + interval '2 hours'), 'أول تواصل مع العميل', v_uid);

  return jsonb_build_object('lead_id', v_lead, 'customer_id', v_customer, 'existing_customer', v_existing, 'duplicate_request', false);
end $$;
grant execute on function public.create_lead(text,text,text,text,uuid,text,text,timestamptz,uuid,numeric,text,text) to authenticated;

-- ---------- COMMAND: assign_lead (W-02) ----------
create or replace function public.assign_lead(p_lead_id uuid, p_new_owner uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_old uuid;
begin
  select owner_user_id into v_old from public.leads where id = p_lead_id for update;
  if not found then raise exception 'الفرصة غير موجودة'; end if;
  if not (public.is_manager(v_uid) or (public.is_crm_user(v_uid) and v_old = v_uid)) then
    raise exception 'غير مصرح لك بتحويل هذا العميل';
  end if;
  if not public.is_crm_user(p_new_owner) then raise exception 'الموظف المختار ليس لديه صلاحية CRM'; end if;
  if v_old = p_new_owner then raise exception 'العميل مسند لنفس الموظف بالفعل'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'سبب التحويل مطلوب'; end if;

  update public.lead_assignments set ended_at = now() where lead_id = p_lead_id and ended_at is null;
  insert into public.lead_assignments (lead_id, assigned_to, assigned_by, reason) values (p_lead_id, p_new_owner, v_uid, p_reason);
  perform set_config('app.assigning', 'on', true);
  update public.leads set owner_user_id = p_new_owner where id = p_lead_id;
  perform set_config('app.assigning', 'off', true);
  update public.follow_ups set assigned_to = p_new_owner where lead_id = p_lead_id and status = 'pending';
  insert into public.lead_activities (lead_id, actor_user_id, activity_type, description)
  values (p_lead_id, v_uid, 'assignment', 'تحويل العميل — ' || p_reason);
  perform public.audit_event('ASSIGN', 'leads', p_lead_id::text,
    jsonb_build_object('from', v_old, 'to', p_new_owner), p_reason);
end $$;
grant execute on function public.assign_lead(uuid,uuid,text) to authenticated;

-- ---------- DASHBOARD (RLS-scoped, security invoker) ----------
create or replace function public.crm_dashboard()
returns jsonb language sql stable security invoker set search_path = public as $$
  with l as (select * from public.leads),
  f as (select * from public.follow_ups where status = 'pending')
  select jsonb_build_object(
    'total_leads', (select count(*) from l),
    'open_leads', (select count(*) from l where stage not in ('won','lost')),
    'won', (select count(*) from l where stage = 'won'),
    'lost', (select count(*) from l where stage = 'lost'),
    'revenue', (select coalesce(sum(sale_value), 0) from l where stage = 'won'),
    'new_today', (select count(*) from l where created_at >= date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo'),
    'fu_overdue', (select count(*) from f where due_at < now()),
    'fu_today', (select count(*) from f where (due_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date),
    'fu_upcoming', (select count(*) from f where due_at >= now()),
    'by_stage', (select coalesce(jsonb_object_agg(stage, c), '{}'::jsonb) from (select stage, count(*) c from l group by stage) s),
    'by_source', (select coalesce(jsonb_object_agg(source, c), '{}'::jsonb) from (select source, count(*) c from l group by source) s),
    'by_customer_type', (select coalesce(jsonb_object_agg(customer_type, c), '{}'::jsonb) from (
        select cu.customer_type, count(*) c from l join public.customers cu on cu.id = l.customer_id group by cu.customer_type) s),
    'by_owner', (select coalesce(jsonb_agg(row_to_json(o)), '[]'::jsonb) from (
        select l.owner_user_id, coalesce(p.full_name, '') as full_name,
               count(*) as leads,
               count(*) filter (where l.stage = 'won') as won,
               coalesce(sum(l.sale_value) filter (where l.stage = 'won'), 0) as revenue,
               (select count(*) from f where f.assigned_to = l.owner_user_id and f.due_at <= now()) as due_follow_ups
        from l left join public.profiles p on p.id = l.owner_user_id
        group by l.owner_user_id, p.full_name order by count(*) desc) o),
    'units_available', (select count(*) from public.vehicle_units where lifecycle_status = 'available'),
    'units_inspection', (select count(*) from public.vehicle_units where lifecycle_status in ('in_inspection','returned'))
  )
$$;
grant execute on function public.crm_dashboard() to authenticated;

-- ---------- GLOBAL SEARCH (RLS-scoped) ----------
create or replace function public.global_search(q text)
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare v_q text := trim(coalesce(q, '')); v_norm text := public.normalize_phone(q); v_chassis text;
begin
  if length(v_q) < 2 then return '[]'::jsonb; end if;
  v_chassis := upper(regexp_replace(v_q, '[^A-Za-z0-9]', '', 'g'));
  return coalesce((
    select jsonb_agg(r) from (
      (select 'customer' as kind, c.id::text as id, c.full_name as title,
              c.customer_code || coalesce(' • ' || (select cc.contact_value from public.customer_contacts cc where cc.customer_id = c.id and cc.is_primary limit 1), '') as subtitle
       from public.customers c
       where c.full_name ilike '%' || v_q || '%' or c.customer_code ilike v_q || '%'
          or (v_norm is not null and length(v_norm) >= 4 and exists (
                select 1 from public.customer_contacts cc where cc.customer_id = c.id and cc.normalized_value like '%' || v_norm || '%'))
       limit 15)
      union all
      (select 'lead', l.id::text, l.lead_number, c.full_name
       from public.leads l join public.customers c on c.id = l.customer_id
       where l.lead_number ilike '%' || v_q || '%' limit 10)
      union all
      (select 'unit', u.id::text, u.chassis_number,
              coalesce(b.name || ' ' || m.name, '') || coalesce(' • موتور ' || u.engine_number, '')
       from public.vehicle_units u
       join public.product_variants v on v.id = u.variant_id
       join public.product_models m on m.id = v.product_model_id
       join public.brands b on b.id = m.brand_id
       where length(v_chassis) >= 3 and (u.chassis_normalized like '%' || v_chassis || '%' or upper(u.engine_number) like '%' || upper(v_q) || '%')
       limit 10)
    ) r
  ), '[]'::jsonb);
end $$;
grant execute on function public.global_search(text) to authenticated;
