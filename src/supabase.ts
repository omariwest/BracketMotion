import { createClient, isAuthRetryableFetchError, type Session, type User } from "@supabase/supabase-js";
import { readAccountLink, withoutAccountLink } from "./appEntry";

const SUPABASE_URL = "https://hlvkbqpesiqjxbastxux.supabase.co";
const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_Ua-32KrYhA63EESjA0RxsQ_fytQcdE4";

// Read before the client, which takes the address apart as soon as it exists.
export const accountLink = readAccountLink(window.location.href);

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export type AccountOutcome = "ready" | "failed" | "unreachable";

// How the account link of this page load ended. Whatever happened, nothing it
// carried stays in the address or the history.
export async function finishAccountLink(): Promise<AccountOutcome> {
  const { error } = await supabase.auth.initialize();
  const { data } = await supabase.auth.getSession();
  window.history.replaceState(null, "", withoutAccountLink(window.location.href));
  if (error) return isAuthRetryableFetchError(error) ? "unreachable" : "failed";
  return data.session ? "ready" : "failed";
}
if (accountLink) void finishAccountLink();

export type BracketMotionSession = Session;
export type BracketMotionUser = User;

export type BracketMotionCaseSummary = {
  id: string;
  label: string;
  plan_approved: boolean;
  setup_approved: boolean;
  updated_at: string;
  last_opened_at: string;
  records?: unknown;
  scope_issue?: string;
};

export type BracketMotionCaseRow = BracketMotionCaseSummary & {
  user_id: string;
  records: unknown;
  scope_issue: string;
  plan: unknown;
  scan_state: unknown;
  stage_state: unknown;
  created_at: string;
};

export async function listBracketMotionCases(userId: string) {
  const { data, error } = await supabase
    .from("bracketmotion_cases")
    .select(
      "id,label,plan_approved,setup_approved,updated_at,last_opened_at,records,scope_issue",
    )
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as BracketMotionCaseSummary[];
}

export async function loadBracketMotionCase(caseId: string) {
  const { data, error } = await supabase
    .from("bracketmotion_cases")
    .select(
      "id,user_id,label,records,scope_issue,plan,plan_approved,setup_approved,scan_state,stage_state,created_at,updated_at,last_opened_at",
    )
    .eq("id", caseId)
    .single();

  if (error) throw error;

  await supabase
    .from("bracketmotion_cases")
    .update({ last_opened_at: new Date().toISOString() })
    .eq("id", caseId);

  return data as BracketMotionCaseRow;
}

export async function createBracketMotionCase(userId: string, label = "Untitled Case") {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("bracketmotion_cases")
    .insert({
      user_id: userId,
      label,
      records: {},
      plan: {},
      scan_state: {},
      stage_state: {},
      updated_at: now,
      last_opened_at: now,
    })
    .select(
      "id,user_id,label,records,scope_issue,plan,plan_approved,setup_approved,scan_state,stage_state,created_at,updated_at,last_opened_at",
    )
    .single();

  if (error) throw error;
  return data as BracketMotionCaseRow;
}

// A save that hangs is a failed save, and so is one that reached no row of this
// account: the clinician is told instead of being shown "Saved".
const SAVE_TIMEOUT_MS = 30_000;

export async function saveBracketMotionCase(
  userId: string,
  caseId: string,
  patch: {
    label: string;
    records: unknown;
    scope_issue: string;
    plan: unknown;
    plan_approved: boolean;
    setup_approved: boolean;
    // Historical columns remain in existing rows. Photo-first saves never
    // overwrite retired data or expose its former upload workflow.
    scan_state?: unknown;
    stage_state?: unknown;
  },
) {
  const { data, error } = await supabase
    .from("bracketmotion_cases")
    .update({
      ...patch,
      updated_at: new Date().toISOString(),
    })
    .eq("id", caseId)
    .eq("user_id", userId)
    .select("id")
    .abortSignal(AbortSignal.timeout(SAVE_TIMEOUT_MS));

  if (error) throw error;
  if (!data?.length) throw new Error("CASE_NOT_FOUND");
}

const CLINICIAN_AVATAR_BUCKET = "bracketmotion-profiles";

export async function downloadBracketMotionAvatar(userId: string): Promise<Blob | null> {
  const { data, error } = await supabase.storage
    .from(CLINICIAN_AVATAR_BUCKET)
    .download(`${userId}/avatar`);

  if (error) {
    if (/not found|does not exist/i.test(error.message)) return null;
    throw error;
  }
  return data;
}

export async function uploadBracketMotionAvatar(userId: string, file: File) {
  const { error } = await supabase.storage
    .from(CLINICIAN_AVATAR_BUCKET)
    .upload(`${userId}/avatar`, file, {
      upsert: true,
      cacheControl: "0",
      contentType: file.type,
    });

  if (error) throw error;
}

export async function removeBracketMotionAvatar(userId: string) {
  const { error } = await supabase.storage
    .from(CLINICIAN_AVATAR_BUCKET)
    .remove([`${userId}/avatar`]);

  if (error) throw error;
}

export async function invokeBracketMotionClinicalReview(
  payload: Record<string, unknown>,
) {
  const { data, error } = await supabase.functions.invoke(
    "bracketmotion-clinical-reasoning",
    { body: payload },
  );

  if (error) throw error;
  return data;
}
