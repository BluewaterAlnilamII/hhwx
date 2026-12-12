import { hasOurNotesProfileArt } from "@/lib/ournotes/cards/profile-server";
import { ApiRouteError } from "@/lib/api-contracts";
import {
  normalizeAccountAvatarCardServer,
  resolveStoredAccountAvatarCardIdentity,
} from "@/lib/account-avatar-card";
import { jsonRouteError, jsonSuccess } from "@/lib/api-response";
import { type AuthenticatedRequestUser, requireAuthenticatedUser, requireVerifiedAccount } from "@/lib/auth-server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { PROFILES_TABLE, USER_ROLES_TABLE } from "@/lib/supabase-table-names";
import { readBandoriCardApiDetail } from "@/lib/bandori/cards/api-server";
import {
  isKnownBandoriCardEntityCollision,
  materializeBandoriCardForServer,
} from "@/lib/bandori/cards/regional-extensions";
import { hasTrainedCardArt } from "@/lib/bandori/cards/training";
import { type BandoriServer } from "@/lib/bandori-server";
import {
  DEFAULT_ACCOUNT_AVATAR_CARD_ID,
  DEFAULT_ACCOUNT_AVATAR_CARD_TRAIN_TYPE,
  isOurNotesVariant,
  ourNotesKind,
  type AccountAvatarCardTrainType,
} from "@/lib/account-avatar-defaults";
import { normalizeStoredDisplayDegree } from "@/lib/account-display-degree";
import {
  USERNAME_REQUIRED_MESSAGE,
  normalizeUsernameValue,
  validateUsernameValue,
} from "@/lib/username-policy";

type AvatarCardTrainType = AccountAvatarCardTrainType;

type ProfileRow = {
  public_uid: number;
  username: string;
  avatar_card_id: number | null;
  avatar_card_server: number | null;
  avatar_card_train_type: AvatarCardTrainType | null;
  display_degree_server: number | null;
  display_degree_id: number | null;
  display_degree_effect_id: number | null;
  created_at: string | null;
};

const PROFILE_SELECT = "public_uid, username, avatar_card_id, avatar_card_server, avatar_card_train_type, display_degree_server, display_degree_id, display_degree_effect_id, created_at";

function buildFallbackUsername(preferredUsername: string | null, userId: string): string {
  if (preferredUsername) {
    const normalizedPreferredUsername = normalizeUsernameValue(preferredUsername);
    if (!validateUsernameValue(normalizedPreferredUsername)) {
      return normalizedPreferredUsername;
    }
  }

  return `user_${userId.slice(0, 8)}`;
}

function normalizeUsername(value: unknown): string {
  if (typeof value !== "string") {
    throw new ApiRouteError(400, "INVALID_USERNAME", USERNAME_REQUIRED_MESSAGE);
  }

  const username = normalizeUsernameValue(value);
  const validationError = validateUsernameValue(username);
  if (validationError) {
    throw new ApiRouteError(400, "INVALID_USERNAME", validationError);
  }

  return username;
}

function normalizeStoredAvatarCardId(value: number | null | undefined): number {
  return value ?? DEFAULT_ACCOUNT_AVATAR_CARD_ID;
}

function normalizeStoredAvatarTrainType(
  value: AvatarCardTrainType | null | undefined,
  cardId: number,
): AvatarCardTrainType {
  if (isOurNotesVariant(value)) return value;
  if (cardId === DEFAULT_ACCOUNT_AVATAR_CARD_ID) {
    return DEFAULT_ACCOUNT_AVATAR_CARD_TRAIN_TYPE;
  }

  return value === "normal" || value === "after_training" ? value : "after_training";
}

function normalizeAvatarCardId(value: unknown): number {
  if (value === null || value === undefined || value === "") {
    return DEFAULT_ACCOUNT_AVATAR_CARD_ID;
  }

  const cardId = Number(value);
  if (!Number.isInteger(cardId) || cardId <= 0) {
    throw new ApiRouteError(400, "INVALID_AVATAR_CARD_ID", "请选择有效的头像卡牌");
  }

  return cardId;
}

function normalizeRequestedAvatarCardServer(
  value: unknown,
  cardId: number,
): BandoriServer | null {
  if (!isKnownBandoriCardEntityCollision(cardId)) {
    return null;
  }

  const server = normalizeAccountAvatarCardServer(cardId, value);
  if (server === null) {
    throw new ApiRouteError(
      400,
      "ACCOUNT_AVATAR_CARD_SERVER_REQUIRED",
      "This card ID identifies different EN and CN cards and requires an explicit server",
    );
  }
  return server;
}

function normalizeRequestedAvatarTrainType(value: unknown, cardId: number): AvatarCardTrainType {
  if (value === undefined || value === null || value === "") {
    return cardId === DEFAULT_ACCOUNT_AVATAR_CARD_ID ? DEFAULT_ACCOUNT_AVATAR_CARD_TRAIN_TYPE : "after_training";
  }

  if (value === "normal" || value === "after_training" || isOurNotesVariant(value)) {
    return value;
  }

  throw new ApiRouteError(400, "INVALID_AVATAR_CARD_TRAIN_TYPE", "请选择有效的卡面版本");
}

async function readAvatarCard(
  cardId: number,
  server: BandoriServer | null,
): Promise<{ hasTrainedArt: boolean }> {
  const canonicalCard = await readBandoriCardApiDetail(String(cardId));
  const card = canonicalCard && server !== null
    ? materializeBandoriCardForServer(canonicalCard, server)
    : canonicalCard;
  if (!card || typeof card.resourceSetName !== "string" || !card.resourceSetName.trim()) {
    throw new ApiRouteError(400, "AVATAR_CARD_NOT_FOUND", "所选卡牌不存在或缺少卡面资源");
  }

  return {
    hasTrainedArt: hasTrainedCardArt(card),
  };
}

function resolveAvatarTrainTypeForCard(
  requestedTrainType: AvatarCardTrainType,
  card: { hasTrainedArt: boolean },
): AvatarCardTrainType {
  return card.hasTrainedArt ? requestedTrainType : DEFAULT_ACCOUNT_AVATAR_CARD_TRAIN_TYPE;
}

type AvatarUpdate = {
  avatar_card_id: number;
  avatar_card_server: BandoriServer | null;
  avatar_card_train_type: AvatarCardTrainType;
};

async function resolveProfileRow(
  client: ReturnType<typeof createServerSupabaseClient>,
  user: AuthenticatedRequestUser,
  avatar?: AvatarUpdate,
): Promise<ProfileRow> {
  const query = () => {
    const profiles = client.from(PROFILES_TABLE);
    return avatar
      ? profiles.update(avatar).eq("id", user.id).select(PROFILE_SELECT)
      : profiles.select(PROFILE_SELECT).eq("id", user.id);
  };
  const { data, error } = await query().maybeSingle();

  if (error) {
    if (avatar) throw new ApiRouteError(500, "ACCOUNT_PROFILE_UPDATE_FAILED", "更新头像失败", error.message);
    throw new ApiRouteError(500, "PROFILE_READ_FAILED", "读取账号资料失败", error.message);
  }

  if (data) {
    return data;
  }

  const { data: created, error: createError } = await client
    .from(PROFILES_TABLE)
    .upsert({
      id: user.id,
      username: buildFallbackUsername(user.metadataUsername, user.id),
      ...avatar,
    }, {
      onConflict: "id",
      ignoreDuplicates: true,
    })
    .select(PROFILE_SELECT)
    .maybeSingle();

  if (createError) {
    throw new ApiRouteError(500, "PROFILE_CREATE_FAILED", "创建账号资料失败", createError.message);
  }

  if (created) return created;

  // Another request created the row. Preserve its username and apply only the requested change.
  const result = await query().single();
  if (result.error) {
    throw new ApiRouteError(500, "PROFILE_CREATE_FAILED", "创建账号资料失败", result.error.message);
  }
  return result.data;
}

async function resolveAccountProfile(user: AuthenticatedRequestUser, avatar?: AvatarUpdate) {
  const { id: userId, email, emailVerified } = user;
  const serviceClient = createServerSupabaseClient();
  const [profile, rolesResult] = await Promise.all([
    resolveProfileRow(serviceClient, user, avatar),
    serviceClient
      .from(USER_ROLES_TABLE)
      .select("role")
      .eq("user_id", userId),
  ]);

  if (rolesResult.error) {
    throw new ApiRouteError(500, "ACCOUNT_ROLES_READ_FAILED", "读取账号权限失败", rolesResult.error.message);
  }

  const storedAvatarCardId = normalizeStoredAvatarCardId(profile.avatar_card_id);
  const avatarIdentity = resolveStoredAccountAvatarCardIdentity(
    storedAvatarCardId,
    profile.avatar_card_server,
    profile.avatar_card_train_type,
  );
  const avatarCardId = avatarIdentity.cardId;
  const avatarCardServer = avatarIdentity.entityServer;
  const displayDegree = normalizeStoredDisplayDegree(
    profile.display_degree_server,
    profile.display_degree_id,
    profile.display_degree_effect_id,
  );

  return {
    userId,
    publicUid: profile.public_uid,
    email,
    emailVerified,
    username: profile.username,
    avatarCardId,
    avatarCardServer,
    avatarCardTrainType: normalizeStoredAvatarTrainType(profile.avatar_card_train_type, avatarCardId),
    displayDegreeServer: displayDegree.server,
    displayDegreeId: displayDegree.degreeId,
    displayDegreeEffectId: displayDegree.degreeEffectId,
    createdAt: profile.created_at,
    updatedAt: profile.created_at,
    roles: (rolesResult.data ?? []).map((row) => row.role),
  };
}

export async function GET(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    return jsonSuccess(await resolveAccountProfile(user));
  } catch (error) {
    console.error("Account profile GET API 错误:", error);
    return jsonRouteError(error, {
      status: 500,
      code: "ACCOUNT_PROFILE_READ_FAILED",
      message: "读取账号资料失败",
    });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireVerifiedAccount(request);

    let body: { username?: unknown };
    try {
      body = await request.json();
    } catch {
      throw new ApiRouteError(400, "INVALID_JSON", "请求体不是有效的 JSON");
    }

    const username = normalizeUsername(body.username);
    const serviceClient = createServerSupabaseClient();
    const { error } = await serviceClient
      .from(PROFILES_TABLE)
      .upsert({
        id: user.id,
        username,
      }, {
        onConflict: "id",
      });

    if (error) {
      throw new ApiRouteError(500, "ACCOUNT_PROFILE_UPDATE_FAILED", "更新账号资料失败", error.message);
    }

    return jsonSuccess(await resolveAccountProfile({ ...user, metadataUsername: username }));
  } catch (error) {
    console.error("Account profile PUT API 错误:", error);
    return jsonRouteError(error, {
      status: 500,
      code: "ACCOUNT_PROFILE_UPDATE_FAILED",
      message: "更新账号资料失败",
    });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireVerifiedAccount(request);

    let body: {
      avatarCardId?: unknown;
      avatarCardServer?: unknown;
      avatarCardTrainType?: unknown;
    };
    try {
      body = await request.json();
    } catch {
      throw new ApiRouteError(400, "INVALID_JSON", "请求体不是有效的 JSON");
    }

    if (!body || typeof body !== "object" || (isOurNotesVariant(body.avatarCardTrainType)
      && (!Number.isSafeInteger(body.avatarCardId) || (body.avatarCardId as number) <= 0 || (body.avatarCardId as number) > 2147483647))) {
      throw new ApiRouteError(400, "INVALID_AVATAR_CARD_ID", "Invalid card ID");
    }
    const avatarCardId = normalizeAvatarCardId(body.avatarCardId);
    const requested = normalizeRequestedAvatarTrainType(body.avatarCardTrainType, avatarCardId);
    const kind = ourNotesKind(requested);
    const avatarCardServer = kind ? null : normalizeRequestedAvatarCardServer(body.avatarCardServer, avatarCardId);
    let avatarCardTrainType = requested;
    if (kind) {
      if (body.avatarCardServer != null || !await hasOurNotesProfileArt(kind, avatarCardId, "square")) {
        throw new ApiRouteError(400, "AVATAR_CARD_NOT_FOUND", "Card is unavailable");
      }
    } else {
      avatarCardTrainType = resolveAvatarTrainTypeForCard(requested, await readAvatarCard(avatarCardId, avatarCardServer));
    }
    return jsonSuccess(await resolveAccountProfile(user, {
      avatar_card_id: avatarCardId,
      avatar_card_server: avatarCardServer,
      avatar_card_train_type: avatarCardTrainType,
    }));
  } catch (error) {
    console.error("Account profile PATCH API error:", error);
    return jsonRouteError(error, {
      status: 500,
      code: "ACCOUNT_PROFILE_UPDATE_FAILED",
      message: "更新头像失败",
    });
  }
}
