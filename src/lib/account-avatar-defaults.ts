export const DEFAULT_ACCOUNT_AVATAR_CARD_ID = 1;
export const DEFAULT_ACCOUNT_AVATAR_CARD_TRAIN_TYPE = "normal";

// The existing profile, chat and comment contracts carry the card variant in trainType.
export type AccountAvatarCardTrainType = "normal" | "after_training" | "ournotes_member" | "ournotes_support";

export function isOurNotesVariant(value: unknown): value is "ournotes_member" | "ournotes_support" {
  return value === "ournotes_member" || value === "ournotes_support";
}

export function ourNotesKind(value: AccountAvatarCardTrainType | null | undefined) {
  return value === "ournotes_member" ? "member" : value === "ournotes_support" ? "support" : null;
}
