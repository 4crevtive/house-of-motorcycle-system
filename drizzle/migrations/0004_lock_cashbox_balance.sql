-- Cash balances are finance-only; internal commands call this as the function owner.
revoke execute on function public.cashbox_balance(uuid) from authenticated;