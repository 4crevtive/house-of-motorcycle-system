-- =========================================================
-- Phases 3-rest, 5, 6: purchases, installments, cashboxes, commissions, after-sales
-- =========================================================

create or replace function public.can_finance(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(_user_id, array['owner','general_manager','accountant']::public.app_role[])
$$;

insert into public.app_settings (key, value, label) values
  ('warranty_months', 12, 'مدة الضمان بعد التسليم (شهور)'),
  ('installment_max_months', 36, 'أقصى عدد أقساط')
on conflict (key) do nothing;

-- ================= PURCHASES =================
create sequence public.po_number_seq;
create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  po_number text unique not null default ('PO-' || lpad(nextval('public.po_number_seq')::text, 6, '0')),
  supplier_id uuid not null references public.suppliers(id),
  status text not null default 'draft' check (status in ('draft','approved','partially_received','received','cancelled')),
  expected_at date,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  approved_by uuid,
  approved_at timestamptz,
  cancel_reason text
);
create table public.purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  po_id uuid not null references public.purchase_orders(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id),
  quantity integer not null check (quantity > 0),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  received_qty integer not null default 0 check (received_qty >= 0)
);
create index po_lines_po_idx on public.purchase_order_lines (po_id);
alter table public.vehicle_units add column purchase_order_line_id uuid references public.purchase_order_lines(id);

grant select on public.purchase_orders, public.purchase_order_lines to authenticated;
grant all on public.purchase_orders, public.purchase_order_lines to service_role;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_lines enable row level security;
create policy "inv or cost read po" on public.purchase_orders for select to authenticated
  using (public.can_manage_inventory(auth.uid()) or public.can_see_cost(auth.uid()));
create policy "inv or cost read po lines" on public.purchase_order_lines for select to authenticated
  using (public.can_manage_inventory(auth.uid()) or public.can_see_cost(auth.uid()));
create trigger trg_audit_po after insert or update on public.purchase_orders for each row execute function public.audit_row();
create trigger trg_audit_po_lines after insert or update on public.purchase_order_lines for each row execute function public.audit_row();

create or replace function public.create_purchase_order(
  p_supplier_id uuid, p_expected_at date, p_notes text, p_variant_ids uuid[], p_quantities integer[], p_costs numeric[]
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; n integer := coalesce(array_length(p_variant_ids, 1), 0); i integer;
begin
  if not public.can_manage_inventory(auth.uid()) then raise exception 'غير مصرح لك بإنشاء أمر شراء'; end if;
  if not exists (select 1 from public.suppliers where id = p_supplier_id) then raise exception 'اختر المورد'; end if;
  if n = 0 then raise exception 'أضف صنفًا واحدًا على الأقل'; end if;
  if n <> coalesce(array_length(p_quantities, 1), 0) or n <> coalesce(array_length(p_costs, 1), 0) then raise exception 'بيانات الأصناف غير مكتملة'; end if;
  insert into public.purchase_orders (supplier_id, expected_at, notes) values (p_supplier_id, p_expected_at, nullif(trim(p_notes), '')) returning id into v_id;
  for i in 1..n loop
    if coalesce(p_quantities[i], 0) <= 0 or coalesce(p_costs[i], -1) < 0 then raise exception 'كمية أو تكلفة غير صحيحة'; end if;
    insert into public.purchase_order_lines (po_id, variant_id, quantity, unit_cost) values (v_id, p_variant_ids[i], p_quantities[i], p_costs[i]);
  end loop;
  return v_id;
end $$;

create or replace function public.approve_purchase_order(p_po_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_any_role(auth.uid(), array['owner','general_manager']::public.app_role[]) then raise exception 'اعتماد أوامر الشراء للمالك أو المدير العام'; end if;
  update public.purchase_orders set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_po_id and status = 'draft';
  if not found then raise exception 'أمر الشراء ليس مسودة'; end if;
end $$;

create or replace function public.cancel_purchase_order(p_po_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage_inventory(auth.uid()) then raise exception 'غير مصرح'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب سبب الإلغاء'; end if;
  if exists (select 1 from public.purchase_order_lines where po_id = p_po_id and received_qty > 0) then raise exception 'تم استلام وحدات من هذا الأمر ولا يمكن إلغاؤه'; end if;
  update public.purchase_orders set status = 'cancelled', cancel_reason = trim(p_reason) where id = p_po_id and status in ('draft','approved');
  if not found then raise exception 'لا يمكن إلغاء هذا الأمر'; end if;
end $$;

create or replace function public.receive_po_unit(p_line_id uuid, p_chassis text, p_engine text, p_location_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare l public.purchase_order_lines; po public.purchase_orders; v_unit uuid;
begin
  if not public.can_manage_inventory(auth.uid()) then raise exception 'غير مصرح لك بالاستلام'; end if;
  select * into l from public.purchase_order_lines where id = p_line_id for update;
  if not found then raise exception 'بند غير موجود'; end if;
  select * into po from public.purchase_orders where id = l.po_id for update;
  if po.status not in ('approved','partially_received') then raise exception 'أمر الشراء يجب أن يكون معتمدًا'; end if;
  if l.received_qty >= l.quantity then raise exception 'تم استلام كامل كمية هذا البند'; end if;
  v_unit := public.receive_vehicle(l.variant_id, p_chassis, p_engine, p_location_id, po.supplier_id, 'purchase', l.unit_cost, 0, 'استلام من أمر شراء ' || po.po_number);
  update public.vehicle_units set purchase_order_line_id = l.id where id = v_unit;
  update public.purchase_order_lines set received_qty = received_qty + 1 where id = l.id;
  update public.purchase_orders set status = case
      when not exists (select 1 from public.purchase_order_lines where po_id = po.id and received_qty < quantity) then 'received'
      else 'partially_received' end
  where id = po.id;
  return v_unit;
end $$;

-- ================= INSTALLMENTS =================
create sequence public.installment_contract_seq;
create table public.installment_contracts (
  id uuid primary key default gen_random_uuid(),
  contract_number text unique not null default ('IC-' || lpad(nextval('public.installment_contract_seq')::text, 6, '0')),
  invoice_id uuid not null unique references public.sales_invoices(id),
  customer_id uuid not null references public.customers(id),
  current_version integer not null default 1,
  base_paid numeric(14,2) not null default 0,
  financed_amount numeric(14,2) not null check (financed_amount > 0),
  guarantor_name text,
  guarantor_phone text,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create table public.installment_schedule (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.installment_contracts(id) on delete cascade,
  version integer not null,
  seq integer not null,
  due_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  reason text,
  unique (contract_id, version, seq)
);
grant select on public.installment_contracts, public.installment_schedule to authenticated;
grant all on public.installment_contracts, public.installment_schedule to service_role;
alter table public.installment_contracts enable row level security;
alter table public.installment_schedule enable row level security;
create policy "staff read contracts" on public.installment_contracts for select to authenticated using (public.is_staff(auth.uid()));
create policy "staff read schedule" on public.installment_schedule for select to authenticated using (public.is_staff(auth.uid()));
create trigger trg_audit_contracts after insert or update on public.installment_contracts for each row execute function public.audit_row();
create trigger trg_audit_schedule after insert on public.installment_schedule for each row execute function public.audit_row();

create or replace function public.invoice_paid_total(_invoice_id uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0) from public.payments where invoice_id = _invoice_id and status <> 'void'
$$;

create or replace function public.build_installment_schedule(_contract_id uuid, _version integer, _amount numeric, _count integer, _first date, _interval integer, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_per numeric; i integer;
begin
  v_per := floor(_amount / _count);
  for i in 1.._count loop
    insert into public.installment_schedule (contract_id, version, seq, due_date, amount, reason)
    values (_contract_id, _version, i, (_first + make_interval(months => (i - 1) * _interval))::date,
            case when i = _count then _amount - v_per * (_count - 1) else v_per end, _reason);
  end loop;
end $$;

create or replace function public.create_installment_contract(
  p_invoice_id uuid, p_count integer, p_first_due date, p_interval_months integer, p_guarantor_name text, p_guarantor_phone text, p_notes text
) returns uuid language plpgsql security definer set search_path = public as $$
declare i public.sales_invoices; v_id uuid; v_balance numeric; v_max numeric := public.get_setting('installment_max_months');
begin
  if not (public.can_finance(auth.uid()) or public.is_manager(auth.uid())) then raise exception 'إنشاء عقود التقسيط للإدارة أو الحسابات'; end if;
  select * into i from public.sales_invoices where id = p_invoice_id for update;
  if not found or i.status <> 'approved' then raise exception 'الفاتورة يجب أن تكون معتمدة'; end if;
  if i.payment_type <> 'installments' then raise exception 'الفاتورة ليست تقسيط'; end if;
  if exists (select 1 from public.installment_contracts where invoice_id = i.id) then raise exception 'يوجد عقد تقسيط لهذه الفاتورة'; end if;
  v_balance := public.invoice_balance(i.id);
  if v_balance <= 0 then raise exception 'لا يوجد متبقي للتقسيط'; end if;
  if coalesce(p_count, 0) < 1 or p_count > v_max then raise exception 'عدد الأقساط يجب أن يكون بين 1 و %', v_max; end if;
  if coalesce(p_interval_months, 0) < 1 or p_interval_months > 12 then raise exception 'الفاصل بين الأقساط غير صحيح'; end if;
  if p_first_due is null then raise exception 'حدد تاريخ أول قسط'; end if;
  insert into public.installment_contracts (invoice_id, customer_id, base_paid, financed_amount, guarantor_name, guarantor_phone, notes)
  values (i.id, i.customer_id, public.invoice_paid_total(i.id), v_balance, nullif(trim(p_guarantor_name), ''), nullif(trim(p_guarantor_phone), ''), nullif(trim(p_notes), ''))
  returning id into v_id;
  perform public.build_installment_schedule(v_id, 1, v_balance, p_count, p_first_due, p_interval_months, 'الجدول الأصلي');
  return v_id;
end $$;

create or replace function public.reschedule_contract(
  p_contract_id uuid, p_count integer, p_first_due date, p_interval_months integer, p_reason text
) returns void language plpgsql security definer set search_path = public as $$
declare c public.installment_contracts; v_balance numeric; v_max numeric := public.get_setting('installment_max_months');
begin
  if not public.is_manager(auth.uid()) and not public.can_finance(auth.uid()) then raise exception 'إعادة الجدولة للإدارة فقط'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب سبب إعادة الجدولة'; end if;
  select * into c from public.installment_contracts where id = p_contract_id for update;
  if not found then raise exception 'العقد غير موجود'; end if;
  v_balance := public.invoice_balance(c.invoice_id);
  if v_balance <= 0 then raise exception 'العقد مسدد بالكامل'; end if;
  if coalesce(p_count, 0) < 1 or p_count > v_max then raise exception 'عدد الأقساط يجب أن يكون بين 1 و %', v_max; end if;
  if coalesce(p_interval_months, 0) < 1 or p_interval_months > 12 then raise exception 'الفاصل بين الأقساط غير صحيح'; end if;
  update public.installment_contracts set current_version = current_version + 1, base_paid = public.invoice_paid_total(c.invoice_id), financed_amount = v_balance
  where id = c.id;
  perform public.build_installment_schedule(c.id, c.current_version + 1, v_balance, p_count, p_first_due, p_interval_months, trim(p_reason));
end $$;

-- ================= CASHBOXES =================
create table public.cashboxes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  box_type text not null check (box_type in ('cash','bank','wallet')),
  methods text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.cashboxes (name, box_type, methods) values
  ('الخزينة الرئيسية', 'cash', '{cash}'),
  ('الحساب البنكي', 'bank', '{bank_transfer,card}'),
  ('المحافظ وإنستاباي', 'wallet', '{instapay,wallet}');

create table public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  cashbox_id uuid not null references public.cashboxes(id),
  direction text not null check (direction in ('in','out')),
  amount numeric(14,2) not null check (amount > 0),
  kind text not null check (kind in ('expense','transfer','owner_draw','owner_deposit','commission','supplier_payment','adjustment')),
  category text,
  transfer_group uuid,
  notes text,
  created_by uuid default auth.uid(),
  occurred_at timestamptz not null default now()
);
create table public.cash_counts (
  id uuid primary key default gen_random_uuid(),
  cashbox_id uuid not null references public.cashboxes(id),
  expected numeric(14,2) not null,
  counted numeric(14,2) not null check (counted >= 0),
  difference numeric(14,2) generated always as (counted - expected) stored,
  notes text,
  counted_by uuid default auth.uid(),
  counted_at timestamptz not null default now()
);
grant select on public.cashboxes, public.cash_movements, public.cash_counts to authenticated;
grant all on public.cashboxes, public.cash_movements, public.cash_counts to service_role;
alter table public.cashboxes enable row level security;
alter table public.cash_movements enable row level security;
alter table public.cash_counts enable row level security;
create policy "finance read cashboxes" on public.cashboxes for select to authenticated using (public.can_finance(auth.uid()));
create policy "finance read cash movements" on public.cash_movements for select to authenticated using (public.can_finance(auth.uid()));
create policy "finance read cash counts" on public.cash_counts for select to authenticated using (public.can_finance(auth.uid()));
create trigger trg_audit_cash_movements after insert on public.cash_movements for each row execute function public.audit_row();
create trigger trg_audit_cash_counts after insert on public.cash_counts for each row execute function public.audit_row();

create or replace function public.cashbox_balance(_cashbox_id uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select sum(p.amount) from public.payments p join public.cashboxes b on b.id = _cashbox_id
                   where p.status = 'verified' and p.method = any(b.methods)), 0)
       + coalesce((select sum(case when direction = 'in' then amount else -amount end) from public.cash_movements where cashbox_id = _cashbox_id), 0)
$$;

create or replace function public.cashbox_summary()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_finance(auth.uid()) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', b.id, 'name', b.name, 'box_type', b.box_type, 'methods', b.methods,
      'collected', coalesce((select sum(p.amount) from public.payments p where p.status = 'verified' and p.method = any(b.methods)), 0),
      'moved_in', coalesce((select sum(amount) from public.cash_movements where cashbox_id = b.id and direction = 'in'), 0),
      'moved_out', coalesce((select sum(amount) from public.cash_movements where cashbox_id = b.id and direction = 'out'), 0),
      'balance', public.cashbox_balance(b.id)) order by b.created_at)
    from public.cashboxes b where b.is_active), '[]'::jsonb);
end $$;

create or replace function public.add_cash_movement(p_cashbox_id uuid, p_direction text, p_amount numeric, p_kind text, p_category text, p_notes text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.can_finance(auth.uid()) then raise exception 'الحركات المالية للحسابات والإدارة فقط'; end if;
  if p_kind not in ('expense','owner_draw','owner_deposit','supplier_payment') then raise exception 'نوع حركة غير مسموح'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'أدخل مبلغًا صحيحًا'; end if;
  if p_direction = 'out' and p_amount > public.cashbox_balance(p_cashbox_id) then raise exception 'رصيد الخزينة لا يكفي'; end if;
  insert into public.cash_movements (cashbox_id, direction, amount, kind, category, notes)
  values (p_cashbox_id, p_direction, p_amount, p_kind, nullif(trim(p_category), ''), nullif(trim(p_notes), ''))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.transfer_cash(p_from uuid, p_to uuid, p_amount numeric, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare g uuid := gen_random_uuid();
begin
  if not public.can_finance(auth.uid()) then raise exception 'التحويلات للحسابات والإدارة فقط'; end if;
  if p_from = p_to then raise exception 'اختر خزينتين مختلفتين'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'أدخل مبلغًا صحيحًا'; end if;
  if p_amount > public.cashbox_balance(p_from) then raise exception 'رصيد الخزينة لا يكفي'; end if;
  insert into public.cash_movements (cashbox_id, direction, amount, kind, transfer_group, notes) values
    (p_from, 'out', p_amount, 'transfer', g, nullif(trim(p_notes), '')),
    (p_to, 'in', p_amount, 'transfer', g, nullif(trim(p_notes), ''));
end $$;

create or replace function public.close_cash_count(p_cashbox_id uuid, p_counted numeric, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare v_expected numeric := public.cashbox_balance(p_cashbox_id); v_diff numeric;
begin
  if not public.can_finance(auth.uid()) then raise exception 'جرد الخزينة للحسابات والإدارة فقط'; end if;
  if p_counted is null or p_counted < 0 then raise exception 'أدخل المبلغ الفعلي'; end if;
  v_diff := p_counted - v_expected;
  if v_diff <> 0 and coalesce(trim(p_notes), '') = '' then raise exception 'يوجد فرق — اكتب سببه'; end if;
  insert into public.cash_counts (cashbox_id, expected, counted, notes) values (p_cashbox_id, v_expected, p_counted, nullif(trim(p_notes), ''));
  if v_diff <> 0 then
    insert into public.cash_movements (cashbox_id, direction, amount, kind, notes)
    values (p_cashbox_id, case when v_diff > 0 then 'in' else 'out' end, abs(v_diff), 'adjustment', 'فرق جرد: ' || trim(p_notes));
  end if;
end $$;

-- ================= COMMISSIONS =================
create table public.commission_rules (
  id uuid primary key default gen_random_uuid(),
  role public.app_role not null,
  pct numeric(6,3) not null default 0 check (pct >= 0 and pct <= 100),
  fixed_per_unit numeric(14,2) not null default 0 check (fixed_per_unit >= 0),
  effective_from timestamptz not null default now(),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
insert into public.commission_rules (role, pct, fixed_per_unit) values ('sales', 1, 0), ('moderator', 0.5, 0), ('sales_manager', 0.5, 0);

create sequence public.commission_payout_seq;
create table public.commission_payouts (
  id uuid primary key default gen_random_uuid(),
  payout_number text unique not null default ('CP-' || lpad(nextval('public.commission_payout_seq')::text, 6, '0')),
  user_id uuid not null,
  amount numeric(14,2) not null,
  cashbox_id uuid references public.cashboxes(id),
  notes text,
  paid_by uuid default auth.uid(),
  paid_at timestamptz not null default now()
);
create table public.commission_entries (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.sales_invoices(id),
  user_id uuid not null,
  rule_id uuid references public.commission_rules(id),
  base_amount numeric(14,2) not null,
  amount numeric(14,2) not null,
  entry_type text not null check (entry_type in ('earned','reversal')),
  status text not null default 'unpaid' check (status in ('unpaid','paid')),
  payout_id uuid references public.commission_payouts(id),
  created_at timestamptz not null default now()
);
create index commission_entries_user_idx on public.commission_entries (user_id, status);

grant select, insert on public.commission_rules to authenticated;
grant select on public.commission_entries, public.commission_payouts to authenticated;
grant all on public.commission_rules, public.commission_entries, public.commission_payouts to service_role;
alter table public.commission_rules enable row level security;
alter table public.commission_entries enable row level security;
alter table public.commission_payouts enable row level security;
create policy "staff read commission rules" on public.commission_rules for select to authenticated using (public.is_staff(auth.uid()));
create policy "top add commission rules" on public.commission_rules for insert to authenticated
  with check (public.has_any_role(auth.uid(), array['owner','general_manager']::public.app_role[]));
create policy "own or finance read commission entries" on public.commission_entries for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()) or public.is_manager(auth.uid()));
create policy "own or finance read payouts" on public.commission_payouts for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()) or public.is_manager(auth.uid()));
create trigger trg_audit_commission_rules after insert on public.commission_rules for each row execute function public.audit_row();
create trigger trg_audit_commission_entries after insert or update on public.commission_entries for each row execute function public.audit_row();
create trigger trg_audit_commission_payouts after insert on public.commission_payouts for each row execute function public.audit_row();

create or replace function public.accrue_commission(_invoice_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare i public.sales_invoices; v_units integer; best record;
begin
  select * into i from public.sales_invoices where id = _invoice_id;
  if i.created_by is null then return; end if;
  select count(*) into v_units from public.sales_invoice_lines where invoice_id = i.id;
  select r.id, round(i.total * r.pct / 100 + r.fixed_per_unit * v_units, 2) as amount into best
  from public.user_roles ur
  join lateral (select * from public.commission_rules cr where cr.role = ur.role and cr.effective_from <= now()
                order by cr.effective_from desc, cr.created_at desc limit 1) r on true
  where ur.user_id = i.created_by
  order by 2 desc limit 1;
  if best.id is not null and best.amount > 0 then
    insert into public.commission_entries (invoice_id, user_id, rule_id, base_amount, amount, entry_type)
    values (i.id, i.created_by, best.id, i.total, best.amount, 'earned');
  end if;
end $$;

create or replace function public.pay_commissions(p_user_id uuid, p_cashbox_id uuid, p_notes text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_total numeric; v_payout uuid;
begin
  if not public.can_finance(auth.uid()) then raise exception 'صرف العمولات للحسابات والإدارة فقط'; end if;
  select coalesce(sum(amount), 0) into v_total from public.commission_entries where user_id = p_user_id and status = 'unpaid';
  if v_total <= 0 then raise exception 'لا توجد عمولات مستحقة للصرف'; end if;
  if v_total > public.cashbox_balance(p_cashbox_id) then raise exception 'رصيد الخزينة لا يكفي'; end if;
  insert into public.commission_payouts (user_id, amount, cashbox_id, notes) values (p_user_id, v_total, p_cashbox_id, nullif(trim(p_notes), '')) returning id into v_payout;
  insert into public.cash_movements (cashbox_id, direction, amount, kind, category, notes)
  values (p_cashbox_id, 'out', v_total, 'commission', 'عمولات', 'صرف عمولات — ' || (select payout_number from public.commission_payouts where id = v_payout));
  update public.commission_entries set status = 'paid', payout_id = v_payout where user_id = p_user_id and status = 'unpaid';
  return v_payout;
end $$;

-- ================= AFTER-SALES =================
create table public.unit_paperwork (
  vehicle_unit_id uuid primary key references public.vehicle_units(id),
  invoice_id uuid not null references public.sales_invoices(id),
  status text not null default 'pending' check (status in ('pending','documents_collected','license_submitted','plates_issued','handed_to_customer')),
  notes text,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
create sequence public.service_case_seq;
create table public.service_cases (
  id uuid primary key default gen_random_uuid(),
  case_number text unique not null default ('SC-' || lpad(nextval('public.service_case_seq')::text, 6, '0')),
  customer_id uuid not null references public.customers(id),
  vehicle_unit_id uuid references public.vehicle_units(id),
  invoice_id uuid references public.sales_invoices(id),
  case_type text not null check (case_type in ('complaint','warranty','maintenance','inquiry')),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  description text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  assigned_to uuid,
  resolution text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create table public.customer_feedback (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null unique references public.sales_invoices(id),
  customer_id uuid not null references public.customers(id),
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
grant select, update on public.unit_paperwork to authenticated;
grant select, insert, update on public.service_cases to authenticated;
grant select, insert on public.customer_feedback to authenticated;
grant all on public.unit_paperwork, public.service_cases, public.customer_feedback to service_role;
alter table public.unit_paperwork enable row level security;
alter table public.service_cases enable row level security;
alter table public.customer_feedback enable row level security;
create policy "staff read paperwork" on public.unit_paperwork for select to authenticated using (public.is_staff(auth.uid()));
create policy "crm or inv update paperwork" on public.unit_paperwork for update to authenticated
  using (public.is_crm_user(auth.uid()) or public.can_manage_inventory(auth.uid()))
  with check (public.is_crm_user(auth.uid()) or public.can_manage_inventory(auth.uid()));
create policy "staff read cases" on public.service_cases for select to authenticated using (public.is_staff(auth.uid()));
create policy "crm or inv add cases" on public.service_cases for insert to authenticated
  with check ((public.is_crm_user(auth.uid()) or public.can_manage_inventory(auth.uid())) and created_by = auth.uid());
create policy "crm or inv update cases" on public.service_cases for update to authenticated
  using (public.is_crm_user(auth.uid()) or public.can_manage_inventory(auth.uid()))
  with check (public.is_crm_user(auth.uid()) or public.can_manage_inventory(auth.uid()));
create policy "staff read feedback" on public.customer_feedback for select to authenticated using (public.is_staff(auth.uid()));
create policy "crm add feedback" on public.customer_feedback for insert to authenticated
  with check (public.is_crm_user(auth.uid()) and created_by = auth.uid());

create or replace function public.paperwork_before_update()
returns trigger language plpgsql set search_path = public as $$
begin
  new.vehicle_unit_id := old.vehicle_unit_id; new.invoice_id := old.invoice_id;
  new.updated_by := auth.uid(); new.updated_at := now();
  return new;
end $$;
create trigger trg_paperwork_before_update before update on public.unit_paperwork for each row execute function public.paperwork_before_update();
create or replace function public.case_before_update()
returns trigger language plpgsql set search_path = public as $$
begin
  new.case_number := old.case_number; new.created_by := old.created_by; new.created_at := old.created_at;
  new.updated_at := now();
  if new.status in ('resolved','closed') and old.status not in ('resolved','closed') then new.resolved_at := now(); end if;
  if new.status in ('open','in_progress') then new.resolved_at := null; end if;
  return new;
end $$;
create trigger trg_case_before_update before update on public.service_cases for each row execute function public.case_before_update();
create trigger trg_audit_paperwork after insert or update on public.unit_paperwork for each row execute function public.audit_row();
create trigger trg_audit_cases after insert or update on public.service_cases for each row execute function public.audit_row();
create trigger trg_audit_feedback after insert on public.customer_feedback for each row execute function public.audit_row();

-- ================= HOOKS INTO SALES COMMANDS =================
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
  perform public.accrue_commission(i.id);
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
  if exists (select 1 from public.installment_contracts where invoice_id = i.id) then
    raise exception 'الفاتورة عليها عقد تقسيط ولا يمكن إلغاؤها';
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
  insert into public.commission_entries (invoice_id, user_id, rule_id, base_amount, amount, entry_type)
  select e.invoice_id, e.user_id, e.rule_id, e.base_amount, -e.amount, 'reversal'
  from public.commission_entries e
  where e.invoice_id = i.id and e.entry_type = 'earned'
    and not exists (select 1 from public.commission_entries r where r.invoice_id = i.id and r.user_id = e.user_id and r.entry_type = 'reversal');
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
    insert into public.unit_paperwork (vehicle_unit_id, invoice_id) values (l.vehicle_unit_id, i.id) on conflict (vehicle_unit_id) do nothing;
  end loop;
end $$;

insert into public.unit_paperwork (vehicle_unit_id, invoice_id)
select l.vehicle_unit_id, l.invoice_id from public.sales_invoice_lines l join public.sales_invoices i on i.id = l.invoice_id
where i.delivery_status = 'delivered' on conflict do nothing;

-- ================= EXECUTE GRANTS =================
revoke execute on function public.paperwork_before_update() from public, anon, authenticated;
revoke execute on function public.case_before_update() from public, anon, authenticated;
revoke execute on function public.build_installment_schedule(uuid,integer,numeric,integer,date,integer,text) from public, anon, authenticated;
revoke execute on function public.accrue_commission(uuid) from public, anon, authenticated;

revoke execute on function public.can_finance(uuid) from public, anon;
revoke execute on function public.create_purchase_order(uuid,date,text,uuid[],integer[],numeric[]) from public, anon;
revoke execute on function public.approve_purchase_order(uuid) from public, anon;
revoke execute on function public.cancel_purchase_order(uuid,text) from public, anon;
revoke execute on function public.receive_po_unit(uuid,text,text,uuid) from public, anon;
revoke execute on function public.invoice_paid_total(uuid) from public, anon;
revoke execute on function public.create_installment_contract(uuid,integer,date,integer,text,text,text) from public, anon;
revoke execute on function public.reschedule_contract(uuid,integer,date,integer,text) from public, anon;
revoke execute on function public.cashbox_balance(uuid) from public, anon;
revoke execute on function public.cashbox_summary() from public, anon;
revoke execute on function public.add_cash_movement(uuid,text,numeric,text,text,text) from public, anon;
revoke execute on function public.transfer_cash(uuid,uuid,numeric,text) from public, anon;
revoke execute on function public.close_cash_count(uuid,numeric,text) from public, anon;
revoke execute on function public.pay_commissions(uuid,uuid,text) from public, anon;

grant execute on function public.can_finance(uuid) to authenticated;
grant execute on function public.create_purchase_order(uuid,date,text,uuid[],integer[],numeric[]) to authenticated;
grant execute on function public.approve_purchase_order(uuid) to authenticated;
grant execute on function public.cancel_purchase_order(uuid,text) to authenticated;
grant execute on function public.receive_po_unit(uuid,text,text,uuid) to authenticated;
grant execute on function public.invoice_paid_total(uuid) to authenticated;
grant execute on function public.create_installment_contract(uuid,integer,date,integer,text,text,text) to authenticated;
grant execute on function public.reschedule_contract(uuid,integer,date,integer,text) to authenticated;
grant execute on function public.cashbox_balance(uuid) to authenticated;
grant execute on function public.cashbox_summary() to authenticated;
grant execute on function public.add_cash_movement(uuid,text,numeric,text,text,text) to authenticated;
grant execute on function public.transfer_cash(uuid,uuid,numeric,text) to authenticated;
grant execute on function public.close_cash_count(uuid,numeric,text) to authenticated;
grant execute on function public.pay_commissions(uuid,uuid,text) to authenticated;
