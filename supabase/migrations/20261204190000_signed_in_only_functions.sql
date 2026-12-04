-- Supabase grants new public functions to anon by default. These need a signed-in user.
revoke execute on function public.browse_public_lists(text, text, integer), public.copy_public_list(uuid),
  public.record_drink_signals(text[], text, text, text, text, integer), public.trending_drinks(text, integer, integer),
  public.top_hosts(text, integer) from anon;
