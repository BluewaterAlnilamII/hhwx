import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { createClient } from "@supabase/supabase-js";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { ApiRouteError } = require("@/lib/api-contracts");
const user = { id: "owner", email: "owner@example.invalid", emailVerified: true, metadataUsername: "Initial" };
const profile = { public_uid: 42, username: "Current", avatar_card_id: 1, avatar_card_train_type: "normal",
  avatar_card_server: null, created_at: "2026-12-01T00:00:00Z" };
const { outputText } = ts.transpileModule(
  readFileSync(new URL("../src/app/api/account/profile/route.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
);

function account({ missing = false, race = false, fail = false, verified = true, hasArt = true } = {}) {
  const requests = [];
  const art = [];
  const client = createClient("https://example.invalid", "test", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { async fetch(url, init) {
      const { pathname, searchParams } = new URL(url);
      const table = pathname.split("/").at(-1);
      const body = init.body && JSON.parse(init.body);
      const headers = new Headers(init.headers);
      requests.push({ table, method: init.method, body, searchParams, prefer: headers.get("prefer") });
      if (table === "user_roles") return Response.json([{ role: "moderator" }]);
      if (fail) return Response.json({ message: "write failed" }, { status: 400 });
      if (init.method === "POST") {
        missing = false;
        return Response.json(race ? [] : [{ ...profile, ...body }], { status: 201 });
      }
      if (missing) return Response.json([]);
      const row = { ...profile, ...body };
      return Response.json(headers.get("accept") === "application/vnd.pgrst.object+json" ? row : [row]);
    } },
  });
  const dependencies = {
    "@/lib/supabase-server": { createServerSupabaseClient: () => client },
    "@/lib/auth-server": {
      requireAuthenticatedUser: async () => user,
      requireVerifiedAccount: async () => {
        if (!verified) throw new ApiRouteError(403, "EMAIL_VERIFICATION_REQUIRED", "Unverified");
        return user;
      },
    },
    "@/lib/bandori/cards/api-server": { readBandoriCardApiDetail: async () => ({ resourceSetName: "single" }) },
    "@/lib/ournotes/cards/profile-server": { hasOurNotesProfileArt: async (...args) => {
      art.push(args);
      return hasArt;
    } },
  };
  const route = {};
  runInNewContext(outputText, { exports: route, require: id => dependencies[id] ?? require(id) });
  const patch = (avatarCardTrainType, avatarCardId = 1) => route.PATCH(new Request("https://example.invalid/api/account/profile", {
    method: "PATCH", body: JSON.stringify({ avatarCardId, avatarCardServer: null, avatarCardTrainType }),
  }));
  return { patch, route, requests, art };
}

test("avatar saves return the modified row and roles without a profile read", async () => {
  for (const variant of ["after_training", "ournotes_member", "ournotes_support"]) {
    const { patch, requests, art } = account();
    const bandori = variant === "after_training";
    const expected = bandori ? "normal" : variant;
    const id = bandori ? 25 : 1;
    const response = await patch(variant, id);
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal(data.username, "Current");
    assert.equal(data.avatarCardId, id);
    assert.equal(data.avatarCardTrainType, expected);
    assert.equal(data.avatarCardServer, null);
    assert.deepEqual(data.roles, ["moderator"]);
    assert.deepEqual(art, bandori ? [] : [[variant.slice(9), id, "square"]]);
    assert.equal(requests.length, 2);
    const update = requests.find(r => r.table === "profiles");
    assert.equal(update.method, "PATCH");
    assert.equal(update.searchParams.get("id"), "eq.owner");
    assert.match(update.prefer, /return=representation/u);
    assert.deepEqual(update.body, { avatar_card_id: id, avatar_card_server: null, avatar_card_train_type: expected });
    assert.equal(requests.find(r => r.table === "user_roles").searchParams.get("user_id"), "eq.owner");
  }
});

test("missing profiles are created with the chosen avatar without overwriting a concurrent username", async () => {
  for (const race of [false, true]) {
    const { patch, requests } = account({ missing: true, race });
    const { data } = await (await patch("ournotes_support", 10001)).json();
    assert.equal(data.username, race ? "Current" : "Initial");
    assert.equal(data.avatarCardId, 10001);
    assert.equal(data.avatarCardTrainType, "ournotes_support");
    const writes = requests.filter(r => r.table === "profiles");
    assert.deepEqual(writes.map(r => r.method), race ? ["PATCH", "POST", "PATCH"] : ["PATCH", "POST"]);
    assert.match(writes[1].prefer, /resolution=ignore-duplicates/u);
    assert.deepEqual(writes[1].body, { id: user.id, username: "Initial", ...writes[0].body });
    if (race) assert.deepEqual(writes[2].body, writes[0].body);
  }
});

test("authorization and square artwork are checked before saving, failed writes never trigger creation", async () => {
  const unverified = account({ verified: false });
  assert.equal((await unverified.patch("ournotes_member")).status, 403);
  assert.deepEqual(unverified.requests, []);
  assert.deepEqual(unverified.art, []);
  const unavailable = account({ hasArt: false });
  assert.equal((await unavailable.patch("ournotes_member")).status, 400);
  assert.deepEqual(unavailable.requests, []);
  const failed = account({ fail: true });
  const response = await failed.patch("ournotes_member");
  assert.equal(response.status, 500);
  assert.equal((await response.json()).error.code, "ACCOUNT_PROFILE_UPDATE_FAILED");
  assert.deepEqual(failed.requests.filter(r => r.table === "profiles").map(r => r.method), ["PATCH"]);
});

test("reading an existing profile leaves its avatar and username alone", async () => {
  const { route, requests } = account();
  const { data } = await (await route.GET(new Request("https://example.invalid"))).json();
  assert.equal(data.username, "Current");
  assert.equal(data.avatarCardTrainType, "normal");
  assert.deepEqual(requests.map(r => r.method), ["GET", "GET"]);
});
