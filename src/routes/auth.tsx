import { useEffect, useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import {
  checkHasAdminConfigured,
  getRememberedAdminCredentials,
  loginSingleAdmin,
  setupInitialSingleAdmin,
  verifyCurrentAdminSession,
} from "@/lib/admin-auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import logoImg from "../../assets/images/logo.png";

export const Route = createFileRoute("/auth")({
  ssr: false,
  beforeLoad: async () => {
    const status = await verifyCurrentAdminSession();
    if (status.authenticated && status.isAdmin) {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const initialCreds = getRememberedAdminCredentials();

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [hasAdmin, setHasAdmin] = useState<boolean | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // Form states
  const [displayName, setDisplayName] = useState("Quản trị viên Phòng Hồ Chí Minh");
  const [email, setEmail] = useState(initialCreds.email);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [remember, setRemember] = useState(initialCreds.remember);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadAdminStatus = async () => {
    setCheckingStatus(true);
    setConnectionError(null);
    const res = await checkHasAdminConfigured();
    if (res.hasAdmin === null) {
      setHasAdmin(null);
      setConnectionError(
        res.error || "Không thể kết nối tới Supabase. Vui lòng kiểm tra Internet và cấu hình.",
      );
    } else {
      setHasAdmin(res.hasAdmin);
    }
    setCheckingStatus(false);
  };

  useEffect(() => {
    loadAdminStatus();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      toast.error("Đang mất kết nối Internet. Vui lòng kết nối mạng để đăng nhập.");
      return;
    }

    setSubmitting(true);
    try {
      await loginSingleAdmin(email, password, remember);
      toast.success("Đăng nhập thành công!");
      navigate({ to: "/dashboard" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Đăng nhập thất bại.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleInitialSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      toast.error("Đang mất kết nối Internet. Vui lòng kết nối mạng để khởi tạo Admin.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Mật khẩu nhập lại không khớp.");
      return;
    }

    setSubmitting(true);
    try {
      await setupInitialSingleAdmin({
        email,
        password,
        displayName,
        remember,
      });
      toast.success("Đã khởi tạo tài khoản Admin duy nhất và đăng nhập thành công!");
      navigate({ to: "/dashboard" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể khởi tạo Admin.");
      await loadAdminStatus();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-4 bg-gradient-to-br from-[#3b0c0c] via-[#5c1616] to-[#260707] text-foreground relative overflow-hidden">
      {/* Subtle decorative glow */}
      <div className="pointer-events-none absolute -top-28 -left-28 h-80 w-80 rounded-full bg-amber-400/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 -right-28 h-80 w-80 rounded-full bg-red-500/15 blur-3xl" />

      <div className="relative z-10 w-full max-w-md space-y-4">
        {/* Top Emblem */}
        <div className="flex flex-col items-center text-center text-white space-y-2">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/95 p-2 shadow-xl border border-amber-300/40">
            <img
              src={logoImg}
              alt="Logo Phòng Hồ Chí Minh"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-amber-50">
              Phòng Hồ Chí Minh
            </h1>
            <p className="text-xs sm:text-sm text-amber-100/80">
              Hệ thống Quản lý Trực tuyến · Đồng bộ Supabase
            </p>
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <Badge
              variant="outline"
              className={`text-[11px] gap-1.5 border ${
                isOnline
                  ? "bg-emerald-500/20 text-emerald-100 border-emerald-400/40"
                  : "bg-red-500/25 text-red-100 border-red-400/50"
              }`}
            >
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {isOnline ? "Kết nối Internet ổn định" : "Không có kết nối Internet"}
            </Badge>
          </div>
        </div>

        {/* Auth Card */}
        <Card className="border-amber-200/20 shadow-2xl bg-card/98 backdrop-blur">
          <CardHeader className="pb-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Badge
                variant="secondary"
                className="bg-primary/10 text-primary border border-primary/20 text-[11px] font-semibold gap-1"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Single-Admin Portal
              </Badge>
            </div>
            <CardTitle className="text-lg sm:text-xl font-bold">
              {hasAdmin === false ? "Khởi tạo Tài khoản Admin Duy nhất" : "Đăng nhập Quản trị viên"}
            </CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              {hasAdmin === false
                ? "Hệ thống chưa có tài khoản quản trị. Hãy tạo 1 tài khoản Admin duy nhất (lưu trên Supabase) để bắt đầu sử dụng."
                : "Hệ thống chỉ cho phép 1 tài khoản Admin duy nhất truy cập. Phiên đăng nhập sẽ được tự động lưu trên thiết bị."}
            </CardDescription>
          </CardHeader>

          <CardContent>
            {checkingStatus ? (
              <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-sm text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
                <span>Đang kiểm tra kết nối máy chủ Supabase...</span>
              </div>
            ) : connectionError ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>Chưa kết nối được với Supabase</span>
                  </div>
                  <p className="leading-relaxed text-foreground/85">{connectionError}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Kiểm tra lại kết nối Internet, biến môi trường <code>VITE_SUPABASE_URL</code> /{" "}
                    <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> trong file <code>.env</code> và đã
                    chạy SQL migration trên Supabase.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={loadAdminStatus}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Thử kết nối lại
                </Button>
              </div>
            ) : hasAdmin === false ? (
              <form onSubmit={handleInitialSetup} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-display-name" className="text-xs font-semibold">
                    Tên hiển thị Admin
                  </Label>
                  <div className="relative">
                    <UserCheck className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="admin-display-name"
                      placeholder="Quản trị viên Phòng Hồ Chí Minh"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="pl-9"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="setup-email" className="text-xs font-semibold">
                    Email tài khoản Admin *
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="setup-email"
                      type="email"
                      autoComplete="email"
                      placeholder="admin@phonghcm.vn"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="setup-password" className="text-xs font-semibold">
                    Mật khẩu (tối thiểu 6 ký tự) *
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="setup-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-9 pr-10"
                      required
                      minLength={6}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="setup-confirm-password" className="text-xs font-semibold">
                    Nhập lại mật khẩu *
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="setup-confirm-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="pl-9"
                      required
                      minLength={6}
                    />
                  </div>
                </div>

                <div className="flex items-center space-x-2 pt-1">
                  <Checkbox
                    id="setup-remember"
                    checked={remember}
                    onCheckedChange={(checked) => setRemember(checked === true)}
                  />
                  <label
                    htmlFor="setup-remember"
                    className="text-xs text-muted-foreground cursor-pointer select-none"
                  >
                    Ghi nhớ tài khoản và duy trì đăng nhập trên thiết bị này
                  </label>
                </div>

                <Button type="submit" className="w-full font-semibold" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Đang khởi tạo Admin...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="mr-2 h-4 w-4" />
                      Khởi tạo Admin duy nhất & Đăng nhập
                    </>
                  )}
                </Button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setHasAdmin(true)}
                    className="text-xs text-primary hover:underline cursor-pointer"
                  >
                    Đã tạo & xác nhận email? Chuyển sang đăng nhập
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="login-email" className="text-xs font-semibold">
                    Email Admin *
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      placeholder="admin@phonghcm.vn"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="login-password" className="text-xs font-semibold">
                    Mật khẩu *
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-9 pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center space-x-2 pt-1">
                  <Checkbox
                    id="login-remember"
                    checked={remember}
                    onCheckedChange={(checked) => setRemember(checked === true)}
                  />
                  <label
                    htmlFor="login-remember"
                    className="text-xs text-muted-foreground cursor-pointer select-none"
                  >
                    Ghi nhớ tài khoản và tự động giữ đăng nhập
                  </label>
                </div>

                <Button type="submit" className="w-full font-semibold" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Đang xác thực...
                    </>
                  ) : (
                    <>
                      <Lock className="mr-2 h-4 w-4" />
                      Đăng nhập hệ thống
                    </>
                  )}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
