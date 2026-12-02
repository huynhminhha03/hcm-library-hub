import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";

const REMEMBERED_EMAIL_KEY = "phcm_remembered_admin_email";
const REMEMBER_ME_KEY = "phcm_remember_admin_flag";

export interface AdminConfigInfo {
  admin_user_id: string;
  admin_email: string;
  display_name: string;
}

export interface AdminSessionStatus {
  authenticated: boolean;
  isAdmin: boolean;
  user: User | null;
  adminConfig: AdminConfigInfo | null;
  reason?: "no_session" | "not_admin" | "network_error";
  errorMessage?: string;
}

export function getRememberedAdminCredentials(): { email: string; remember: boolean } {
  if (typeof window === "undefined") return { email: "", remember: true };
  const rememberFlag = localStorage.getItem(REMEMBER_ME_KEY);
  const remember = rememberFlag === null ? true : rememberFlag === "true";
  const email = remember ? localStorage.getItem(REMEMBERED_EMAIL_KEY) || "" : "";
  return { email, remember };
}

export function saveRememberedAdminEmail(email: string, remember: boolean): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(REMEMBER_ME_KEY, String(remember));
  if (remember && email.trim()) {
    localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim().toLowerCase());
  } else {
    localStorage.removeItem(REMEMBERED_EMAIL_KEY);
  }
}

export async function checkHasAdminConfigured(): Promise<{
  hasAdmin: boolean | null;
  error?: string;
}> {
  try {
    const { data, error } = await supabase.rpc("has_admin_configured");
    if (!error && typeof data === "boolean") {
      return { hasAdmin: data };
    }

    // Fallback to server API if RPC hasn't been exposed or fails
    const res = await fetch("/api/auth/admin-status");
    if (res.ok) {
      const payload = (await res.json()) as { ok?: boolean; hasAdmin?: boolean; error?: string };
      if (payload.ok && typeof payload.hasAdmin === "boolean") {
        return { hasAdmin: payload.hasAdmin };
      }
      return { hasAdmin: null, error: payload.error || error?.message };
    }

    return { hasAdmin: null, error: error?.message || "Không thể kiểm tra trạng thái Admin." };
  } catch (err) {
    return {
      hasAdmin: null,
      error:
        err instanceof Error
          ? err.message
          : "Không thể kết nối tới Supabase. Vui lòng kiểm tra Internet và cấu hình .env.",
    };
  }
}

export async function verifyCurrentAdminSession(): Promise<AdminSessionStatus> {
  if (typeof window === "undefined") {
    return {
      authenticated: false,
      isAdmin: false,
      user: null,
      adminConfig: null,
      reason: "no_session",
    };
  }

  try {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError) {
      return {
        authenticated: false,
        isAdmin: false,
        user: null,
        adminConfig: null,
        reason: "network_error",
        errorMessage: sessionError.message,
      };
    }

    if (!session?.user) {
      return {
        authenticated: false,
        isAdmin: false,
        user: null,
        adminConfig: null,
        reason: "no_session",
      };
    }

    const { data: adminConfig, error: configError } = await supabase
      .from("admin_config")
      .select("admin_user_id, admin_email, display_name")
      .eq("id", true)
      .maybeSingle();

    if (configError) {
      return {
        authenticated: false,
        isAdmin: false,
        user: session.user,
        adminConfig: null,
        reason: "network_error",
        errorMessage: configError.message,
      };
    }

    if (!adminConfig || adminConfig.admin_user_id !== session.user.id) {
      await supabase.auth.signOut().catch(() => {});
      return {
        authenticated: false,
        isAdmin: false,
        user: null,
        adminConfig: null,
        reason: "not_admin",
        errorMessage: "Tài khoản này không phải Quản trị viên duy nhất của hệ thống.",
      };
    }

    return {
      authenticated: true,
      isAdmin: true,
      user: session.user,
      adminConfig,
    };
  } catch (err) {
    return {
      authenticated: false,
      isAdmin: false,
      user: null,
      adminConfig: null,
      reason: "network_error",
      errorMessage: err instanceof Error ? err.message : "Lỗi kết nối Supabase.",
    };
  }
}

export async function loginSingleAdmin(
  email: string,
  password: string,
  remember: boolean,
): Promise<AdminSessionStatus> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw new Error("Vui lòng nhập đầy đủ Email và Mật khẩu.");
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error || !data.user) {
    throw new Error(
      error?.message === "Invalid login credentials"
        ? "Email hoặc mật khẩu Admin không chính xác."
        : error?.message || "Đăng nhập thất bại.",
    );
  }

  const { data: initialAdminConfig, error: configError } = await supabase
    .from("admin_config")
    .select("admin_user_id, admin_email, display_name")
    .eq("id", true)
    .maybeSingle();

  let adminConfig = initialAdminConfig;

  if (configError) {
    await supabase.auth.signOut().catch(() => {});
    throw new Error(`Không thể xác minh quyền Admin: ${configError.message}`);
  }

  // If no admin has been claimed yet (e.g. user signed up via fallback & just confirmed email),
  // atomically claim the singleton admin slot on first verified login.
  if (!adminConfig) {
    const { data: hasAdmin } = await supabase.rpc("has_admin_configured");
    if (hasAdmin === false) {
      const metaName =
        typeof data.user.user_metadata?.display_name === "string"
          ? data.user.user_metadata.display_name
          : "Quản trị viên Phòng Hồ Chí Minh";
      const { data: claimed, error: claimErr } = await supabase.rpc("claim_initial_admin", {
        p_display_name: metaName,
      });
      if (claimErr) {
        await supabase.auth.signOut().catch(() => {});
        throw new Error(claimErr.message);
      }
      adminConfig = claimed;
    }
  }

  if (!adminConfig || adminConfig.admin_user_id !== data.user.id) {
    await supabase.auth.signOut().catch(() => {});
    throw new Error(
      "Tài khoản này không phải Admin duy nhất của hệ thống. Quyền truy cập đã bị từ chối.",
    );
  }

  saveRememberedAdminEmail(normalizedEmail, remember);

  return {
    authenticated: true,
    isAdmin: true,
    user: data.user,
    adminConfig,
  };
}

export async function setupInitialSingleAdmin(params: {
  email: string;
  password: string;
  displayName: string;
  remember: boolean;
}): Promise<AdminSessionStatus> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const displayName = params.displayName.trim() || "Quản trị viên Phòng Hồ Chí Minh";

  if (!normalizedEmail || !normalizedEmail.includes("@")) {
    throw new Error("Vui lòng nhập địa chỉ email hợp lệ.");
  }
  if (params.password.length < 6) {
    throw new Error("Mật khẩu phải có ít nhất 6 ký tự.");
  }

  // 1. Try server-side admin creation endpoint (supports auto-confirm without email verification)
  let serverSetupSucceeded = false;
  let shouldFallbackToClientSignUp = false;

  try {
    const res = await fetch("/api/auth/setup-admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: normalizedEmail,
        password: params.password,
        displayName,
      }),
    });

    if (res.status === 404) {
      shouldFallbackToClientSignUp = true;
    } else {
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        error?: string;
      };
      if (res.ok && payload.ok) {
        serverSetupSucceeded = true;
      } else if (payload.code === "INVALID_SERVICE_ROLE_KEY") {
        // Server lacks a valid service_role key; fall back to client signUp + claim_initial_admin RPC
        shouldFallbackToClientSignUp = true;
      } else {
        throw new Error(payload.error || "Không thể khởi tạo tài khoản Admin.");
      }
    }
  } catch (err) {
    if (!shouldFallbackToClientSignUp && serverSetupSucceeded === false) {
      if (err instanceof TypeError) {
        shouldFallbackToClientSignUp = true;
      } else {
        throw err;
      }
    }
  }

  // 2. Client signUp fallback + atomic claim_initial_admin RPC
  if (!serverSetupSucceeded && shouldFallbackToClientSignUp) {
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: params.password,
      options: {
        data: {
          display_name: displayName,
          role: "admin",
        },
      },
    });

    if (signUpError) {
      throw new Error(signUpError.message);
    }

    if (!signUpData.session) {
      saveRememberedAdminEmail(normalizedEmail, params.remember);
      throw new Error(
        "Đã tạo tài khoản và gửi email xác nhận. Hãy mở email bấm xác nhận rồi đăng nhập lại (hoặc cập nhật đúng SUPABASE_SERVICE_ROLE_KEY trong .env / tắt 'Confirm email' trong Supabase Auth).",
      );
    }

    const { error: claimError } = await supabase.rpc("claim_initial_admin", {
      p_display_name: displayName,
    });
    if (claimError) {
      await supabase.auth.signOut().catch(() => {});
      throw new Error(claimError.message);
    }

    return verifyCurrentAdminSession();
  }

  return loginSingleAdmin(normalizedEmail, params.password, params.remember);
}

export async function updateAdminProfileAndPassword(params: {
  displayName?: string;
  newPassword?: string;
}): Promise<void> {
  const updates: { password?: string; data?: Record<string, string> } = {};
  if (params.newPassword) {
    if (params.newPassword.length < 6) {
      throw new Error("Mật khẩu mới phải có ít nhất 6 ký tự.");
    }
    updates.password = params.newPassword;
  }
  if (params.displayName?.trim()) {
    updates.data = { display_name: params.displayName.trim() };
  }

  if (updates.password || updates.data) {
    const { error: authErr } = await supabase.auth.updateUser(updates);
    if (authErr) throw new Error(authErr.message);
  }

  if (params.displayName?.trim()) {
    const { error: cfgErr } = await supabase
      .from("admin_config")
      .update({ display_name: params.displayName.trim() })
      .eq("id", true);
    if (cfgErr) throw new Error(cfgErr.message);
  }
}

export async function logoutSingleAdmin(): Promise<void> {
  await supabase.auth.signOut();
}
