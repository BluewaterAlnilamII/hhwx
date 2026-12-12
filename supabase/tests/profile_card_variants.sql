begin;
select '1..2';
insert into auth.users(id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, 'authenticated', 'authenticated', id::text || '@example.invalid', '{"provider":"email","providers":["email"]}',
  jsonb_build_object('username', 'picker_' || right(id::text, 4)), now(), now()
from unnest(array['a0000000-0000-4000-8000-000000000001'::uuid,'a0000000-0000-4000-8000-000000000002'::uuid]) id;

set local role service_role;
do $$
declare owner_id uuid := 'a0000000-0000-4000-8000-000000000001';
begin
  update public.profiles set avatar_card_id = 1, avatar_card_train_type = 'ournotes_member' where id = owner_id;
  assert found;
  update public.profiles set avatar_card_id = 10001, avatar_card_train_type = 'ournotes_support' where id = owner_id;
  assert found;
  begin
    update public.profiles set avatar_card_server = 1 where id = owner_id;
    raise exception 'regional OurNotes card accepted';
  exception when check_violation then null;
  end;
  update public.profiles set avatar_card_train_type = 'after_training', avatar_card_server = 3 where id = owner_id;
  assert found;
  begin
    update public.profiles set avatar_card_server = null where id = owner_id;
    raise exception 'ambiguous regional Bandori card accepted';
  exception when check_violation then null;
  end;
end $$;
select 'ok 1 - card identity stays scoped to the selected variant';

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000001';
do $$
begin
  update public.profiles set avatar_card_train_type = 'ournotes_member', avatar_card_server = null where id = auth.uid();
  assert not found;
  update public.profiles set avatar_card_train_type = 'ournotes_support' where id <> auth.uid();
  assert not found;
end $$;
select 'ok 2 - authenticated clients cannot bypass the profile API';
rollback;
