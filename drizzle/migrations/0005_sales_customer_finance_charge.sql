-- =========================================================
-- Sales speed-ups: quick customer creation + installment finance charge (interest)
-- =========================================================

insert into public.app_settings (key, value, label) values
  ('installment_interest_max_pct', 50, 'أقصى نسبة فائدة تقسيط (%)')
on conflict (key) do nothing;

-- Finance charge (interest) added to an installment invoice before its contract is created.
-- It is stored on the invoice so the balance, receipts and schedule all include it.
alter table public.sales_invoices
  add column if not exists finance_charge numeric(14,2) not null default 0
  check (finance_charge >= 0);

-- ---------- QUICK CUSTOMER CREATION ----------
-- Same customer/contact rules as create_lead (normalized phone, no duplicates), without a lead.
create or replace function public.create_customer(
  p_full_name text,
  p_phone text,
  p_city text default null,
  p_customer_type text default 'potential',
  p_notes text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := public.normalize_phone(p_phone);
  v_customer uuid;
  v_code text;
  v_existing boolean := false;
begin
  if not public.is_crm_user(v_uid) then raise exception 'غير مصرح لك بإضافة عملاء'; end if;
  if coalesce(trim(p_full_name), '') = '' then raise exception 'اسم العميل مطلوب'; end if;
  if v_norm is null or length(v_norm) < 8 then raise exception 'رقم الهاتف غير صحيح'; end if;
  if coalesce(p_customer_type, 'potential') not in ('potential','regular') then
    raise exception 'نوع عميل غير صحيح';
  end if;

  select c.id, c.customer_code into v_customer, v_code
  from public.customer_contacts cc
  join public.customers c on c.id = cc.customer_id
  where cc.normalized_value = v_norm and c.archived_at is null
  order by c.created_at
  limit 1;

  if v_customer is not null then
    v_existing := true;
    if p_customer_type = 'regular' then
      update public.customers set customer_type = 'regular' where id = v_customer;
    end if;
  else
    insert into public.customers (full_name, city, customer_type, notes, created_by)
    values (trim(p_full_name), nullif(trim(p_city), ''), coalesce(p_customer_type, 'potential'),
            nullif(trim(p_notes), ''), v_uid)
    returning id, customer_code into v_customer, v_code;
    insert into public.customer_contacts (customer_id, contact_type, contact_value, is_primary)
    values (v_customer, 'mobile', trim(p_phone), true);
  end if;

  return jsonb_build_object('customer_id', v_customer, 'customer_code', v_code, 'existing', v_existing);
end $$;

-- ---------- INSTALLMENT FINANCE CHARGE (INTEREST) ----------
-- Adds/replaces the interest percentage on an approved installment invoice.
-- Recomputes the invoice total from its pre-interest base so the call is idempotent.
create or replace function public.set_invoice_finance_pct(p_invoice_id uuid, p_pct numeric)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  i public.sales_invoices;
  v_max numeric := public.get_setting('installment_interest_max_pct');
  v_base numeric;
  v_charge numeric;
begin
  if not (public.can_finance(auth.uid()) or public.is_manager(auth.uid())) then
    raise exception 'إضافة فائدة التقسيط للإدارة أو الحسابات فقط';
  end if;
  if coalesce(p_pct, -1) < 0 or p_pct > v_max then
    raise exception 'نسبة الفائدة يجب أن تكون بين 0 و %', v_max;
  end if;

  select * into i from public.sales_invoices where id = p_invoice_id for update;
  if not found then raise exception 'الفاتورة غير موجودة'; end if;
  if i.status <> 'approved' then raise exception 'الفاتورة يجب أن تكون معتمدة'; end if;
  if i.payment_type <> 'installments' then raise exception 'الفاتورة ليست تقسيط'; end if;
  if i.delivery_status = 'delivered' then raise exception 'لا يمكن تعديل فائدة فاتورة تم تسليمها'; end if;
  if exists (select 1 from public.installment_contracts where invoice_id = i.id) then
    raise exception 'لا يمكن تعديل الفائدة بعد إنشاء عقد التقسيط';
  end if;
  if exists (select 1 from public.payments where invoice_id = i.id and status <> 'void') then
    raise exception 'لا يمكن تعديل الفائدة بعد تسجيل دفعات على الفاتورة';
  end if;

  v_base := greatest(i.total - i.finance_charge - i.deposit_applied, 0);
  v_charge := round(v_base * p_pct / 100.0, 2);
  update public.sales_invoices
  set finance_charge = v_charge, total = (i.total - i.finance_charge) + v_charge
  where id = i.id;
  if i.lead_id is not null then
    update public.leads set sale_value = (i.total - i.finance_charge) + v_charge
    where id = i.lead_id and stage = 'won';
  end if;
  return v_charge;
end $$;

revoke execute on function public.create_customer(text,text,text,text,text) from public, anon;
revoke execute on function public.set_invoice_finance_pct(uuid,numeric) from public, anon;
grant execute on function public.create_customer(text,text,text,text,text) to authenticated;
grant execute on function public.set_invoice_finance_pct(uuid,numeric) to authenticated;

-- ---------- ATOMIC INSTALLMENT SALE ----------
-- One command for «بيع بالتقسيط»: creates the invoice, applies the interest,
-- and builds the installment contract + schedule in a single transaction.
-- When the discount needs manager approval it returns needs_approval = true and
-- creates nothing else, so the contract is made after approval from /installments.
create or replace function public.create_installment_sale(
  p_customer_id uuid,
  p_lead_id uuid,
  p_reservation_id uuid,
  p_unit_ids uuid[],
  p_prices numeric[],
  p_discount_reason text,
  p_notes text,
  p_count integer,
  p_first_due date,
  p_interval_months integer,
  p_interest_pct numeric,
  p_guarantor_name text,
  p_guarantor_phone text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_invoice uuid;
  v_status text;
  v_contract uuid;
  v_charge numeric := 0;
begin
  if not (public.can_finance(auth.uid()) or public.is_manager(auth.uid())) then
    raise exception 'إنشاء عقد التقسيط للإدارة أو الحسابات فقط';
  end if;

  v_invoice := public.create_invoice(
    p_customer_id, p_lead_id, p_reservation_id, p_unit_ids, p_prices,
    'installments', p_discount_reason, p_notes
  );

  select status into v_status from public.sales_invoices where id = v_invoice;
  if v_status <> 'approved' then
    return jsonb_build_object(
      'invoice_id', v_invoice, 'contract_id', null,
      'needs_approval', true, 'finance_charge', 0
    );
  end if;

  if coalesce(p_interest_pct, 0) > 0 then
    v_charge := public.set_invoice_finance_pct(v_invoice, p_interest_pct);
  end if;

  v_contract := public.create_installment_contract(
    v_invoice, p_count, p_first_due, p_interval_months,
    p_guarantor_name, p_guarantor_phone, ''
  );

  return jsonb_build_object(
    'invoice_id', v_invoice, 'contract_id', v_contract,
    'needs_approval', false, 'finance_charge', v_charge
  );
end $$;

revoke execute on function public.create_installment_sale(uuid,uuid,uuid,uuid[],numeric[],text,text,integer,date,integer,numeric,text,text) from public, anon;
grant execute on function public.create_installment_sale(uuid,uuid,uuid,uuid[],numeric[],text,text,integer,date,integer,numeric,text,text) to authenticated;
