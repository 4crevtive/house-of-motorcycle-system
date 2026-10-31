-- =========================================================
-- Phase 4: settings, reservations + deposits, payments, sales invoices, approvals, delivery
-- =========================================================
create sequence public.reservation_number_seq;
create sequence public.invoice_number_seq;
create sequence public.receipt_number_seq;

-- ---------- SETTINGS (management-adjustable limits) ----------
create table public.app_settings (
  key text primary key,
  value numeric(14,2) not null check (value >= 0),
  label text not null,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value, label) values
  ('deposit_min_amount', 2000, 'الحد الأدنى للعربون (ج.م)'),
  ('reservation_days', 3, 'مدة الحجز الافتراضية (أيام)'),
  ('discount_limit_sales_manager_pct', 5, 'حد خصم مدير المبيعات (%)'),
  ('discount_limit_sales_pct', 2, 'حد خصم موظف المبيعات (%)'),
  ('discount_limit_moderator_pct', 1, 'حد خصم المودريتور (%)');

grant select, update on public.app_settings to authenticated;
grant all on public.app_settings to service_role;
alter table public.app_settings enable row level security;
create policy "staff read settings" on public.app_settings for select to authenticated using (public.is_staff(auth.uid()));
create policy "owner gm update settings" on public.app_settings for update to authenticated
  using (public.has_any_role(auth.uid(), array['owner','general_manager']::public.app_role[]))
  with check (public.has_any_role(auth.uid(), array['owner','general_manager']::public.app_role[]));

create or replace function public.settings_before_update()
returns trigger language plpgsql set search_path = public as $$
begin
  new.key := old.key;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;
create trigger trg_settings_before_update before update on public.app_settings for each row execute function public.settings_before_update();
create trigger trg_audit_settings after update on public.app_settings for each row execute function public.audit_row();

create or replace function public.get_setting(_key text)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select value from public.app_settings where key = _key), 0)
$$;

-- ---------- ROLE HELPERS ----------
create or replace function public.can_collect(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(_user_id, array['owner','general_manager','sales_manager','moderator','sales','accountant','collections']::public.app_role[])
$$;
create or replace function public.can_verify_payments(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(_user_id, array['owner','general_manager','accountant']::public.app_role[])
$$;
create or replace function public.discount_limit_pct(_user_id uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select case
    when public.has_any_role(_user_id, array['owner','general_manager']::public.app_role[]) then 100
    else greatest(
      case when public.has_role(_user_id, 'sales_manager') then public.get_setting('discount_limit_sales_manager_pct') else 0 end,
      case when public.has_role(_user_id, 'sales') then public.get_setting('discount_limit_sales_pct') else 0 end,
      case when public.has_role(_user_id, 'moderator') then public.get_setting('discount_limit_moderator_pct') else 0 end
    ) end
$$;

-- ---------- RESERVATIONS ----------
create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  reservation_number text unique not null default ('R-' || lpad(nextval('public.reservation_number_seq')::text, 6, '0')),
  branch_id uuid not null references public.branches(id) default public.main_branch_id(),
  customer_id uuid not null references public.customers(id),
  lead_id uuid references public.leads(id),
  vehicle_unit_id uuid not null references public.vehicle_units(id),
  agreed_price numeric(14,2) not null check (agreed_price >= 0),
  deposit_required numeric(14,2) not null check (deposit_required >= 0),
  status text not null default 'draft' check (status in ('draft','confirmed','expired','cancelled','converted')),
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index one_active_reservation_per_unit on public.reservations (vehicle_unit_id) where status in ('draft','confirmed');
create index reservations_customer_idx on public.reservations (customer_id);
create index reservations_status_idx on public.reservations (status, expires_at);

-- ---------- SALES INVOICES ----------
create table public.sales_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique not null default ('INV-' || lpad(nextval('public.invoice_number_seq')::text, 6, '0')),
  branch_id uuid not null references public.branches(id) default public.main_branch_id(),
  customer_id uuid not null references public.customers(id),
  lead_id uuid references public.leads(id),
  reservation_id uuid references public.reservations(id),
  payment_type text not null default 'cash' check (payment_type in ('cash','installments')),
  subtotal numeric(14,2) not null check (subtotal >= 0),
  discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0),
  total numeric(14,2) not null check (total >= 0),
  deposit_applied numeric(14,2) not null default 0 check (deposit_applied >= 0),
  status text not null default 'pending_approval' check (status in ('pending_approval','approved','cancelled')),
  approval_reason text,
  discount_reason text,
  approved_by uuid,
  approved_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  delivery_status text not null default 'pending' check (delivery_status in ('pending','delivered')),
  delivered_at timestamptz,
  delivered_by uuid,
  delivery_checklist jsonb,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index invoice_uses_reservation_once on public.sales_invoices (reservation_id) where reservation_id is not null;
create index sales_invoices_customer_idx on public.sales_invoices (customer_id);

create table public.sales_invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.sales_invoices(id) on delete cascade,
  vehicle_unit_id uuid not null references public.vehicle_units(id),
  list_price numeric(14,2) not null check (list_price >= 0),
  minimum_price numeric(14,2),
  unit_price numeric(14,2) not null check (unit_price >= 0)
);
create index sales_invoice_lines_invoice_idx on public.sales_invoice_lines (invoice_id);
create index sales_invoice_lines_unit_idx on public.sales_invoice_lines (vehicle_unit_id);

-- ---------- PAYMENTS (receipts) ----------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_number text unique not null default ('RC-' || lpad(nextval('public.receipt_number_seq')::text, 6, '0')),
  customer_id uuid not null references public.customers(id),
  reservation_id uuid references public.reservations(id),
  invoice_id uuid references public.sales_invoices(id),
  kind text not null check (kind in ('deposit','invoice')),
  amount numeric(14,2) not null check (amount > 0),
  method text not null default 'cash' check (method in ('cash','bank_transfer','instapay','wallet','card')),
  reference text,
  status text not null default 'pending_verification' check (status in ('pending_verification','verified','void')),
  received_by uuid default auth.uid(),
  received_at timestamptz not null default now(),
  verified_by uuid,
  verified_at timestamptz,
  void_reason text,
  notes text,
  constraint payment_has_target check ((reservation_id is not null) or (invoice_id is not null))
);
create index payments_reservation_idx on public.payments (reservation_id);
create index payments_invoice_idx on public.payments (invoice_id);

-- Read-only through the API; all writes go through the commands below.
grant select on public.reservations, public.sales_invoices, public.sales_invoice_lines, public.payments to authenticated;
grant all on public.reservations, public.sales_invoices, public.sales_invoice_lines, public.payments to service_role;
alter table public.reservations enable row level security;
alter table public.sales_invoices enable row level security;
alter table public.sales_invoice_lines enable row level security;
alter table public.payments enable row level security;
create policy "staff read reservations" on public.reservations for select to authenticated using (public.is_staff(auth.uid()));
create policy "staff read invoices" on public.sales_invoices for select to authenticated using (public.is_staff(auth.uid()));
create policy "staff read invoice lines" on public.sales_invoice_lines for select to authenticated using (public.is_staff(auth.uid()));
create policy "staff read payments" on public.payments for select to authenticated using (public.is_staff(auth.uid()));

create trigger trg_audit_reservations after insert or update on public.reservations for each row execute function public.audit_row();
create trigger trg_audit_invoices after insert or update on public.sales_invoices for each row execute function public.audit_row();
create trigger trg_audit_invoice_lines after insert or update on public.sales_invoice_lines for each row execute function public.audit_row();
create trigger trg_audit_payments after insert or update on public.payments for each row execute function public.audit_row();

-- ---------- INTERNAL HELPERS ----------
create or replace function public.invoice_balance(_invoice_id uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select i.total - i.deposit_applied - coalesce((
    select sum(p.amount) from public.payments p where p.invoice_id = i.id and p.status <> 'void'), 0)
  from public.sales_invoices i where i.id = _invoice_id
$$;

create or replace function public.reservation_verified_deposit(_reservation_id uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0) from public.payments
  where reservation_id = _reservation_id and kind = 'deposit' and status = 'verified'
$$;

create or replace function public.refresh_reservation_confirmation(_reservation_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r public.reservations;
begin
  select * into r from public.reservations where id = _reservation_id for update;
  if not found then return; end if;
  if r.status = 'draft' and public.reservation_verified_deposit(r.id) >= r.deposit_required and r.deposit_required > 0 then
    update public.reservations set status = 'confirmed', confirmed_at = now() where id = r.id;
  elsif r.status = 'confirmed' and public.reservation_verified_deposit(r.id) < r.deposit_required then
    update public.reservations set status = 'draft', confirmed_at = null where id = r.id;
  end if;
end $$;

create or replace function public.expire_due_reservations()
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0;
begin
  if not public.is_staff(auth.uid()) then return 0; end if;
  for r in
    update public.reservations set status = 'expired'
    where status in ('draft','confirmed') and expires_at < now()
    returning id, vehicle_unit_id
  loop
    update public.vehicle_units set lifecycle_status = 'available' where id = r.vehicle_unit_id and lifecycle_status = 'reserved';
    insert into public.inventory_movements (vehicle_unit_id, movement_type, notes)
    values (r.vehicle_unit_id, 'adjustment', 'انتهاء مدة الحجز وإتاحة الوحدة');
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.finalize_invoice_approval(_invoice_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare i public.sales_invoices; l record;
begin
  select * into i from public.sales_invoices where id = _invoice_id;
  for l in select vehicle_unit_id from public.sales_invoice_lines where invoice_id = i.id loop
    update public.vehicle_units set lifecycle_status = 'sold' where id = l.vehicle_unit_id;
    insert into public.inventory_movements (vehicle_unit_id, movement_type, notes)
    values (l.vehicle_unit_id, 'sale', 'اعتماد فاتورة ' || i.invoice_number);
  end loop;
  if i.lead_id is not null then
    update public.leads set stage = 'won', sale_value = i.total where id = i.lead_id;
  end if;
end $$;

-- ---------- COMMANDS: reservations ----------
create or replace function public.create_reservation(
  p_customer_id uuid, p_lead_id uuid, p_unit_id uuid, p_agreed_price numeric, p_deposit numeric, p_notes text
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_min numeric := public.get_setting('deposit_min_amount'); v_days numeric := public.get_setting('reservation_days');
begin
  if not public.is_crm_user(auth.uid()) then raise exception 'غير مصرح لك بإنشاء حجز'; end if;
  perform public.expire_due_reservations();
  if p_customer_id is null or not exists (select 1 from public.customers where id = p_customer_id) then raise exception 'اختر العميل'; end if;
  if p_lead_id is not null then
    if not public.can_see_lead(p_lead_id) then raise exception 'لا يمكنك الوصول لهذه الفرصة'; end if;
    if not exists (select 1 from public.leads where id = p_lead_id and customer_id = p_customer_id) then raise exception 'الفرصة لا تخص هذا العميل'; end if;
  end if;
  perform 1 from public.vehicle_units where id = p_unit_id and lifecycle_status = 'available' for update;
  if not found then raise exception 'الوحدة غير متاحة للحجز'; end if;
  if coalesce(p_agreed_price, 0) <= 0 then raise exception 'أدخل السعر المتفق عليه'; end if;
  if coalesce(p_deposit, 0) < v_min then raise exception 'العربون أقل من الحد الأدنى (% ج.م)', v_min; end if;
  if p_deposit > p_agreed_price then raise exception 'العربون أكبر من سعر البيع'; end if;

  insert into public.reservations (customer_id, lead_id, vehicle_unit_id, agreed_price, deposit_required, expires_at, notes)
  values (p_customer_id, p_lead_id, p_unit_id, p_agreed_price, p_deposit, now() + make_interval(days => greatest(v_days, 1)::int), nullif(trim(p_notes), ''))
  returning id into v_id;
  update public.vehicle_units set lifecycle_status = 'reserved' where id = p_unit_id;
  insert into public.inventory_movements (vehicle_unit_id, movement_type, notes) values (p_unit_id, 'reservation', 'حجز');
  if p_lead_id is not null then
    update public.leads set stage = 'reserved' where id = p_lead_id and stage not in ('won','lost','reserved');
  end if;
  return v_id;
end $$;

create or replace function public.extend_reservation(p_reservation_id uuid, p_days integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager(auth.uid()) then raise exception 'تمديد الحجز للمدير فقط'; end if;
  if coalesce(p_days, 0) < 1 or p_days > 60 then raise exception 'عدد أيام غير صحيح'; end if;
  update public.reservations set expires_at = greatest(expires_at, now()) + make_interval(days => p_days)
  where id = p_reservation_id and status in ('draft','confirmed');
  if not found then raise exception 'الحجز غير نشط'; end if;
end $$;

create or replace function public.cancel_reservation(p_reservation_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.reservations;
begin
  select * into r from public.reservations where id = p_reservation_id for update;
  if not found or r.status not in ('draft','confirmed') then raise exception 'الحجز غير نشط'; end if;
  if not (public.is_manager(auth.uid()) or (public.is_crm_user(auth.uid()) and r.created_by = auth.uid())) then
    raise exception 'غير مصرح لك بإلغاء هذا الحجز';
  end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب سبب الإلغاء'; end if;
  update public.reservations set status = 'cancelled', cancelled_at = now(), cancel_reason = trim(p_reason) where id = r.id;
  update public.vehicle_units set lifecycle_status = 'available' where id = r.vehicle_unit_id and lifecycle_status = 'reserved';
  insert into public.inventory_movements (vehicle_unit_id, movement_type, notes) values (r.vehicle_unit_id, 'adjustment', 'إلغاء حجز: ' || trim(p_reason));
  if r.lead_id is not null then
    update public.leads set stage = 'negotiation' where id = r.lead_id and stage = 'reserved';
  end if;
end $$;

-- ---------- COMMANDS: payments ----------
create or replace function public.record_payment(
  p_reservation_id uuid, p_invoice_id uuid, p_amount numeric, p_method text, p_reference text, p_notes text
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_customer uuid; v_kind text; v_status text; v_balance numeric;
begin
  if not public.can_collect(auth.uid()) then raise exception 'غير مصرح لك بتحصيل مبالغ'; end if;
  if (p_reservation_id is null) = (p_invoice_id is null) then raise exception 'حدد الحجز أو الفاتورة'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'أدخل مبلغًا صحيحًا'; end if;
  if p_reservation_id is not null then
    select customer_id into v_customer from public.reservations where id = p_reservation_id and status in ('draft','confirmed') for update;
    if not found then raise exception 'الحجز غير نشط'; end if;
    v_kind := 'deposit';
  else
    select customer_id into v_customer from public.sales_invoices where id = p_invoice_id and status <> 'cancelled' for update;
    if not found then raise exception 'الفاتورة غير موجودة أو ملغاة'; end if;
    v_balance := public.invoice_balance(p_invoice_id);
    if p_amount > v_balance then raise exception 'المبلغ أكبر من المتبقي (% ج.م)', v_balance; end if;
    v_kind := 'invoice';
  end if;
  v_status := case when public.can_verify_payments(auth.uid()) then 'verified' else 'pending_verification' end;
  insert into public.payments (customer_id, reservation_id, invoice_id, kind, amount, method, reference, status, verified_by, verified_at, notes)
  values (v_customer, p_reservation_id, p_invoice_id, v_kind, p_amount, coalesce(p_method, 'cash'), nullif(trim(p_reference), ''), v_status,
          case when v_status = 'verified' then auth.uid() end, case when v_status = 'verified' then now() end, nullif(trim(p_notes), ''))
  returning id into v_id;
  if p_reservation_id is not null then perform public.refresh_reservation_confirmation(p_reservation_id); end if;
  return v_id;
end $$;

create or replace function public.verify_payment(p_payment_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_res uuid;
begin
  if not public.can_verify_payments(auth.uid()) then raise exception 'مراجعة التحصيل للمحاسب أو الإدارة'; end if;
  update public.payments set status = 'verified', verified_by = auth.uid(), verified_at = now()
  where id = p_payment_id and status = 'pending_verification' returning reservation_id into v_res;
  if not found then raise exception 'الإيصال غير قابل للمراجعة'; end if;
  if v_res is not null then perform public.refresh_reservation_confirmation(v_res); end if;
end $$;

create or replace function public.void_payment(p_payment_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare p public.payments;
begin
  if not public.can_verify_payments(auth.uid()) then raise exception 'إلغاء الإيصال للمحاسب أو الإدارة'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب سبب الإلغاء'; end if;
  select * into p from public.payments where id = p_payment_id for update;
  if not found or p.status = 'void' then raise exception 'الإيصال ملغى بالفعل'; end if;
  if p.reservation_id is not null and exists (select 1 from public.reservations where id = p.reservation_id and status = 'converted') then
    raise exception 'العربون تم خصمه في فاتورة ولا يمكن إلغاؤه';
  end if;
  update public.payments set status = 'void', void_reason = trim(p_reason) where id = p.id;
  if p.reservation_id is not null then perform public.refresh_reservation_confirmation(p.reservation_id); end if;
end $$;

-- ---------- COMMANDS: invoices ----------
create or replace function public.create_invoice(
  p_customer_id uuid, p_lead_id uuid, p_reservation_id uuid, p_unit_ids uuid[], p_prices numeric[],
  p_payment_type text, p_discount_reason text, p_notes text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  r public.reservations; v_id uuid; v_lead uuid := p_lead_id; i integer; n integer;
  v_unit record; v_subtotal numeric := 0; v_total numeric := 0; v_discount numeric; v_below_min boolean := false;
  v_limit numeric := public.discount_limit_pct(auth.uid()); v_needs boolean; v_reason text; v_deposit numeric := 0;
  v_is_top boolean := public.has_any_role(auth.uid(), array['owner','general_manager']::public.app_role[]);
begin
  if not public.is_crm_user(auth.uid()) then raise exception 'غير مصرح لك بإنشاء فاتورة'; end if;
  perform public.expire_due_reservations();
  n := coalesce(array_length(p_unit_ids, 1), 0);
  if n = 0 then raise exception 'اختر وحدة واحدة على الأقل'; end if;
  if n <> coalesce(array_length(p_prices, 1), 0) then raise exception 'بيانات الأسعار غير مكتملة'; end if;
  if (select count(distinct x) from unnest(p_unit_ids) x) <> n then raise exception 'وحدة مكررة في الفاتورة'; end if;
  if not exists (select 1 from public.customers where id = p_customer_id) then raise exception 'اختر العميل'; end if;
  if coalesce(p_payment_type, '') not in ('cash','installments') then raise exception 'نوع دفع غير صحيح'; end if;

  if p_reservation_id is not null then
    select * into r from public.reservations where id = p_reservation_id for update;
    if not found or r.status <> 'confirmed' then raise exception 'الحجز يجب أن يكون مؤكدًا بعربون مراجَع'; end if;
    if r.customer_id <> p_customer_id then raise exception 'الحجز لا يخص هذا العميل'; end if;
    if not (r.vehicle_unit_id = any(p_unit_ids)) then raise exception 'الوحدة المحجوزة يجب أن تكون ضمن الفاتورة'; end if;
    v_lead := coalesce(v_lead, r.lead_id);
    v_deposit := public.reservation_verified_deposit(r.id);
  end if;
  if v_lead is not null then
    if not public.can_see_lead(v_lead) then raise exception 'لا يمكنك الوصول لهذه الفرصة'; end if;
    if not exists (select 1 from public.leads where id = v_lead and customer_id = p_customer_id) then raise exception 'الفرصة لا تخص هذا العميل'; end if;
  end if;

  for i in 1..n loop
    select u.id, u.lifecycle_status, v.sale_price, v.minimum_sale_price into v_unit
    from public.vehicle_units u join public.product_variants v on v.id = u.variant_id
    where u.id = p_unit_ids[i] for update of u;
    if not found then raise exception 'وحدة غير موجودة'; end if;
    if not (v_unit.lifecycle_status = 'available' or (v_unit.lifecycle_status = 'reserved' and r.id is not null and r.vehicle_unit_id = v_unit.id)) then
      raise exception 'إحدى الوحدات غير متاحة للبيع';
    end if;
    if coalesce(p_prices[i], -1) < 0 then raise exception 'سعر غير صحيح'; end if;
    v_subtotal := v_subtotal + coalesce(v_unit.sale_price, p_prices[i]);
    v_total := v_total + p_prices[i];
    if v_unit.minimum_sale_price is not null and p_prices[i] < v_unit.minimum_sale_price then v_below_min := true; end if;
  end loop;

  v_discount := greatest(v_subtotal - v_total, 0);
  if v_deposit > v_total then raise exception 'العربون أكبر من إجمالي الفاتورة'; end if;
  v_needs := (not v_is_top) and ((v_subtotal > 0 and v_discount * 100 / v_subtotal > v_limit) or v_below_min);
  if v_needs then
    v_reason := case when v_below_min then 'سعر أقل من الحد الأدنى للبيع' else 'خصم أعلى من حدك (' || v_limit || '%)' end;
    if coalesce(trim(p_discount_reason), '') = '' then raise exception 'الخصم يحتاج موافقة — اكتب سبب الخصم'; end if;
  end if;

  insert into public.sales_invoices (customer_id, lead_id, reservation_id, payment_type, subtotal, discount_amount, total, deposit_applied,
    status, approval_reason, discount_reason, approved_by, approved_at, notes)
  values (p_customer_id, v_lead, p_reservation_id, p_payment_type, v_subtotal, v_discount, v_total, v_deposit,
    case when v_needs then 'pending_approval' else 'approved' end, v_reason, nullif(trim(p_discount_reason), ''),
    case when v_needs then null else auth.uid() end, case when v_needs then null else now() end, nullif(trim(p_notes), ''))
  returning id into v_id;

  for i in 1..n loop
    insert into public.sales_invoice_lines (invoice_id, vehicle_unit_id, list_price, minimum_price, unit_price)
    select v_id, u.id, coalesce(v.sale_price, p_prices[i]), v.minimum_sale_price, p_prices[i]
    from public.vehicle_units u join public.product_variants v on v.id = u.variant_id where u.id = p_unit_ids[i];
    update public.vehicle_units set lifecycle_status = 'reserved' where id = p_unit_ids[i] and lifecycle_status = 'available';
  end loop;

  if p_reservation_id is not null then
    update public.reservations set status = 'converted' where id = p_reservation_id;
  end if;
  if not v_needs then perform public.finalize_invoice_approval(v_id); end if;
  return v_id;
end $$;

create or replace function public.approve_invoice(p_invoice_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager(auth.uid()) then raise exception 'اعتماد الخصومات للمدير فقط'; end if;
  update public.sales_invoices set status = 'approved', approved_by = auth.uid(), approved_at = now()
  where id = p_invoice_id and status = 'pending_approval';
  if not found then raise exception 'الفاتورة ليست بانتظار الموافقة'; end if;
  perform public.finalize_invoice_approval(p_invoice_id);
end $$;

create or replace function public.cancel_invoice(p_invoice_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare i public.sales_invoices; l record;
begin
  if not public.is_manager(auth.uid()) then raise exception 'إلغاء الفاتورة للمدير فقط'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب سبب الإلغاء'; end if;
  select * into i from public.sales_invoices where id = p_invoice_id for update;
  if not found or i.status = 'cancelled' then raise exception 'الفاتورة ملغاة بالفعل'; end if;
  if i.delivery_status = 'delivered' then raise exception 'لا يمكن إلغاء فاتورة تم تسليمها — استخدم المرتجع'; end if;
  if exists (select 1 from public.payments where invoice_id = i.id and status <> 'void') then
    raise exception 'ألغِ إيصالات التحصيل على الفاتورة أولًا';
  end if;
  update public.sales_invoices set status = 'cancelled', cancelled_at = now(), cancel_reason = trim(p_reason) where id = i.id;
  for l in select vehicle_unit_id from public.sales_invoice_lines where invoice_id = i.id loop
    update public.vehicle_units set lifecycle_status = 'available' where id = l.vehicle_unit_id and lifecycle_status in ('reserved','sold');
    insert into public.inventory_movements (vehicle_unit_id, movement_type, notes)
    values (l.vehicle_unit_id, 'adjustment', 'إلغاء فاتورة ' || i.invoice_number || ': ' || trim(p_reason));
  end loop;
  if i.reservation_id is not null then
    update public.reservations set status = 'cancelled', cancelled_at = now(), cancel_reason = 'إلغاء الفاتورة ' || i.invoice_number
    where id = i.reservation_id;
  end if;
  if i.lead_id is not null then
    update public.leads set stage = 'negotiation', sale_value = null where id = i.lead_id and stage = 'won';
  end if;
end $$;

create or replace function public.deliver_invoice(p_invoice_id uuid, p_checklist jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare i public.sales_invoices; l record; k text;
begin
  if not (public.is_crm_user(auth.uid()) or public.can_manage_inventory(auth.uid())) then raise exception 'غير مصرح لك بالتسليم'; end if;
  select * into i from public.sales_invoices where id = p_invoice_id for update;
  if not found or i.status <> 'approved' then raise exception 'الفاتورة يجب أن تكون معتمدة قبل التسليم'; end if;
  if i.delivery_status = 'delivered' then raise exception 'تم التسليم بالفعل'; end if;
  foreach k in array array['identity_checked','unit_inspected','documents_handed','keys_handed','customer_signed'] loop
    if coalesce((p_checklist ->> k)::boolean, false) is not true then raise exception 'أكمل كل بنود قائمة التسليم'; end if;
  end loop;
  if i.payment_type = 'cash' and public.invoice_balance(i.id) > 0 and not public.is_manager(auth.uid()) then
    raise exception 'لا يمكن التسليم قبل سداد كامل المبلغ إلا بموافقة مدير';
  end if;
  update public.sales_invoices set delivery_status = 'delivered', delivered_at = now(), delivered_by = auth.uid(), delivery_checklist = p_checklist
  where id = i.id;
  for l in select vehicle_unit_id from public.sales_invoice_lines where invoice_id = i.id loop
    update public.vehicle_units set lifecycle_status = 'delivered' where id = l.vehicle_unit_id;
    insert into public.inventory_movements (vehicle_unit_id, movement_type, notes) values (l.vehicle_unit_id, 'delivery', 'تسليم فاتورة ' || i.invoice_number);
  end loop;
end $$;

-- ---------- EXECUTE GRANTS ----------
revoke execute on function public.settings_before_update() from public, anon, authenticated;
revoke execute on function public.refresh_reservation_confirmation(uuid) from public, anon, authenticated;
revoke execute on function public.finalize_invoice_approval(uuid) from public, anon, authenticated;

revoke execute on function public.get_setting(text) from public, anon;
revoke execute on function public.can_collect(uuid) from public, anon;
revoke execute on function public.can_verify_payments(uuid) from public, anon;
revoke execute on function public.discount_limit_pct(uuid) from public, anon;
revoke execute on function public.invoice_balance(uuid) from public, anon;
revoke execute on function public.reservation_verified_deposit(uuid) from public, anon;
revoke execute on function public.expire_due_reservations() from public, anon;
revoke execute on function public.create_reservation(uuid,uuid,uuid,numeric,numeric,text) from public, anon;
revoke execute on function public.extend_reservation(uuid,integer) from public, anon;
revoke execute on function public.cancel_reservation(uuid,text) from public, anon;
revoke execute on function public.record_payment(uuid,uuid,numeric,text,text,text) from public, anon;
revoke execute on function public.verify_payment(uuid) from public, anon;
revoke execute on function public.void_payment(uuid,text) from public, anon;
revoke execute on function public.create_invoice(uuid,uuid,uuid,uuid[],numeric[],text,text,text) from public, anon;
revoke execute on function public.approve_invoice(uuid) from public, anon;
revoke execute on function public.cancel_invoice(uuid,text) from public, anon;
revoke execute on function public.deliver_invoice(uuid,jsonb) from public, anon;

grant execute on function public.get_setting(text) to authenticated;
grant execute on function public.can_collect(uuid) to authenticated;
grant execute on function public.can_verify_payments(uuid) to authenticated;
grant execute on function public.discount_limit_pct(uuid) to authenticated;
grant execute on function public.invoice_balance(uuid) to authenticated;
grant execute on function public.reservation_verified_deposit(uuid) to authenticated;
grant execute on function public.expire_due_reservations() to authenticated;
grant execute on function public.create_reservation(uuid,uuid,uuid,numeric,numeric,text) to authenticated;
grant execute on function public.extend_reservation(uuid,integer) to authenticated;
grant execute on function public.cancel_reservation(uuid,text) to authenticated;
grant execute on function public.record_payment(uuid,uuid,numeric,text,text,text) to authenticated;
grant execute on function public.verify_payment(uuid) to authenticated;
grant execute on function public.void_payment(uuid,text) to authenticated;
grant execute on function public.create_invoice(uuid,uuid,uuid,uuid[],numeric[],text,text,text) to authenticated;
grant execute on function public.approve_invoice(uuid) to authenticated;
grant execute on function public.cancel_invoice(uuid,text) to authenticated;
grant execute on function public.deliver_invoice(uuid,jsonb) to authenticated;
