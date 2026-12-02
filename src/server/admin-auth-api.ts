import { supabaseAdmin } from "@/integrations/supabase/client.server";

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function isValidServiceRoleKey(key: string | undefined): { valid: boolean; detectedRole?: string } {
  if (!key) return { valid: false, detectedRole: "missing" };
  if (key.startsWith("sb_secret_")) return { valid: true, detectedRole: "sb_secret" };
  if (key.startsWith("sb_publishable_")) return { valid: false, detectedRole: "sb_publishable" };
  if (key.startsWith("eyJ")) {
    try {
      const payload = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()) as {
        role?: string;
      };
      return {
        valid: payload.role === "service_role",
        detectedRole: payload.role || "unknown",
      };
    } catch {
      return { valid: false, detectedRole: "invalid_jwt" };
    }
  }
  return { valid: false, detectedRole: "unknown" };
}

export async function handleAdminAuthApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;

  if (request.method === "GET" && pathname === "/api/auth/admin-status") {
    try {
      const { data: hasAdmin, error: rpcError } = await supabaseAdmin.rpc("has_admin_configured");
      if (!rpcError && typeof hasAdmin === "boolean") {
        return jsonResponse({
          ok: true,
          hasAdmin,
        });
      }

      const { data, error } = await supabaseAdmin
        .from("admin_config")
        .select("id, display_name")
        .eq("id", true)
        .maybeSingle();

      if (error) {
        return jsonResponse(
          {
            ok: false,
            hasAdmin: false,
            error: error.message,
          },
          500,
        );
      }

      return jsonResponse({
        ok: true,
        hasAdmin: Boolean(data),
        displayName: data?.display_name ?? null,
      });
    } catch (err) {
      return jsonResponse(
        {
          ok: false,
          hasAdmin: false,
          error: err instanceof Error ? err.message : "Không thể kết nối máy chủ Supabase.",
        },
        500,
      );
    }
  }

  if (request.method === "POST" && pathname === "/api/auth/setup-admin") {
    try {
      const body = (await request.json().catch(() => ({}))) as {
        email?: unknown;
        password?: unknown;
        displayName?: unknown;
      };

      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const password = typeof body.password === "string" ? body.password : "";
      const displayName =
        typeof body.displayName === "string" && body.displayName.trim()
          ? body.displayName.trim()
          : "Quản trị viên Phòng Hồ Chí Minh";

      if (!email || !email.includes("@")) {
        return jsonResponse({ ok: false, error: "Vui lòng nhập email Admin hợp lệ." }, 400);
      }
      if (password.length < 6) {
        return jsonResponse({ ok: false, error: "Mật khẩu phải có ít nhất 6 ký tự." }, 400);
      }

      // Check via public RPC first so it works reliably regardless of key role
      const { data: hasAdminRpc } = await supabaseAdmin.rpc("has_admin_configured");
      if (hasAdminRpc === true) {
        return jsonResponse(
          {
            ok: false,
            error: "Hệ thống đã có tài khoản Admin duy nhất. Không thể đăng ký thêm tài khoản.",
          },
          403,
        );
      }

      const keyCheck = isValidServiceRoleKey(process.env.SUPABASE_SERVICE_ROLE_KEY);
      if (!keyCheck.valid) {
        return jsonResponse(
          {
            ok: false,
            code: "INVALID_SERVICE_ROLE_KEY",
            error: `SUPABASE_SERVICE_ROLE_KEY trong .env hiện đang là key "${keyCheck.detectedRole}" (không phải service_role/sb_secret).`,
          },
          403,
        );
      }

      const { data: created, error: createUserError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          display_name: displayName,
          role: "admin",
        },
      });

      if (createUserError || !created?.user) {
        const msg = createUserError?.message || "Không thể tạo tài khoản Admin.";
        const isNotAllowed = msg.toLowerCase().includes("not allowed");
        return jsonResponse(
          {
            ok: false,
            code: isNotAllowed ? "INVALID_SERVICE_ROLE_KEY" : undefined,
            error: msg,
          },
          isNotAllowed ? 403 : 400,
        );
      }

      const { error: insertConfigError } = await supabaseAdmin.from("admin_config").insert({
        id: true,
        admin_user_id: created.user.id,
        admin_email: email,
        display_name: displayName,
      });

      if (insertConfigError) {
        // Roll back created auth user if singleton insert fails (e.g. concurrent setup)
        await supabaseAdmin.auth.admin.deleteUser(created.user.id).catch(() => {});
        return jsonResponse(
          {
            ok: false,
            error: insertConfigError.message,
          },
          409,
        );
      }

      return jsonResponse({
        ok: true,
        email,
        displayName,
      });
    } catch (err) {
      return jsonResponse(
        {
          ok: false,
          error: err instanceof Error ? err.message : "Lỗi khởi tạo tài khoản Admin.",
        },
        500,
      );
    }
  }

  return jsonResponse({ ok: false, error: "Not Found" }, 404);
}
