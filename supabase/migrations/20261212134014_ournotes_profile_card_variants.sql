-- Preserve the existing variant field used by profile, reaction and chat payloads.
alter table public.profiles
  drop constraint profiles_avatar_card_train_type_check,
  drop constraint profiles_avatar_card_server_check,
  add constraint profiles_avatar_card_train_type_check
    check (avatar_card_train_type in ('normal', 'after_training', 'ournotes_member', 'ournotes_support')),
  add constraint profiles_avatar_card_server_check check (
    case when avatar_card_train_type in ('normal', 'after_training') and avatar_card_id between 10001 and 10010
      then avatar_card_server is not null and avatar_card_server in (1, 3)
      else avatar_card_server is null
    end
  );
