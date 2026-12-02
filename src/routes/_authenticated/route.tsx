import { useState, useEffect } from "react";
import {
  createFileRoute,
  Outlet,
  Link,
  useRouterState,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  BookOpen,
  Package,
  ArrowLeftRight,
  Activity,
  Newspaper,
  Send,
  Radio,
  LayoutDashboard,
  Maximize2,
  Minimize2,
  Building2,
  Video,
  ShieldCheck,
  LogOut,
  KeyRound,
  Wifi,
  WifiOff,
  Loader2,
  DatabaseBackup,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  type AdminConfigInfo,
  logoutSingleAdmin,
  updateAdminProfileAndPassword,
  verifyCurrentAdminSession,
} from "@/lib/admin-auth";
import { migrateLegacyIndexedDbToSupabase } from "@/lib/db";

import logoImg from "../../../assets/images/logo.png";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const status = await verifyCurrentAdminSession();
    if (!status.authenticated || !status.isAdmin) {
      throw redirect({ to: "/auth" });
    }
    return {
      adminConfig: status.adminConfig,
      adminEmail: status.user?.email || status.adminConfig?.admin_email || "",
    };
  },
  component: Layout,
});

const items = [
  { title: "Tổng quan", url: "/dashboard", icon: LayoutDashboard },
  { title: "Đăng ký sách", url: "/sach", icon: BookOpen },
  { title: "Quản lý vật tư", url: "/vat-tu", icon: Package },
  { title: "Mượn trả sách", url: "/muon-tra", icon: ArrowLeftRight },
  { title: "Hoạt động phòng", url: "/hoat-dong", icon: Activity },
  { title: "Quản lý đơn vị", url: "/don-vi", icon: Building2 },
  { title: "Tên báo", url: "/bao", icon: Newspaper },
  { title: "Cấp phát báo", url: "/cap-phat-bao", icon: Send },
  { title: "Phát thanh nội bộ", url: "/phat-thanh", icon: Radio },
  { title: "Thuyết minh bảng ảnh", url: "/thuyet-minh-bang-anh", icon: Video },
];

function FullscreenToggle() {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.error("Lỗi bật/tắt toàn màn hình:", err);
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggleFullscreen}
      className="gap-2 text-xs font-medium border-muted-foreground/20 hover:bg-accent shrink-0"
      title={isFullscreen ? "Thoát toàn màn hình (Esc)" : "Chuyển sang toàn màn hình (F11)"}
    >
      {isFullscreen ? (
        <Minimize2 className="h-4 w-4 text-primary" />
      ) : (
        <Maximize2 className="h-4 w-4 text-primary" />
      )}
      <span className="hidden md:inline">
        {isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
      </span>
    </Button>
  );
}

function AppSidebar({
  adminConfig,
  adminEmail,
  onOpenSettings,
  onLogout,
}: {
  adminConfig: AdminConfigInfo | null;
  adminEmail: string;
  onOpenSettings: () => void;
  onLogout: () => void;
}) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { state, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed";

  useEffect(() => {
    if (isMobile) {
      setOpenMobile(false);
    }
  }, [path, isMobile, setOpenMobile]);

  const displayName = adminConfig?.display_name || "Quản trị viên";
  const emailText = adminConfig?.admin_email || adminEmail;

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-background p-1 border shadow-xs">
            <img
              src={logoImg}
              alt="Logo Phòng Hồ Chí Minh"
              className="h-full w-full object-contain"
            />
          </div>
          {!collapsed && (
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-bold text-sidebar-foreground truncate">
                Phòng Hồ Chí Minh
              </span>
              <span className="text-[10px] text-sidebar-foreground/60 truncate">
                Hệ thống Quản lý Trực tuyến
              </span>
            </div>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Chức năng</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild isActive={path === item.url}>
                    <Link
                      to={item.url}
                      onClick={() => {
                        if (isMobile) {
                          setOpenMobile(false);
                        }
                      }}
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        {collapsed ? (
          <div className="flex flex-col items-center gap-1.5">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-sidebar-foreground hover:bg-sidebar-accent"
              title="Cài đặt tài khoản Admin"
              onClick={onOpenSettings}
            >
              <KeyRound className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-sidebar-foreground hover:bg-destructive/20 hover:text-red-300"
              title="Đăng xuất"
              onClick={onLogout}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="rounded-lg bg-sidebar-accent/40 border border-sidebar-border p-2.5 space-y-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-sidebar-foreground truncate">
                  {displayName}
                </div>
                <div className="text-[10px] text-sidebar-foreground/70 truncate">{emailText}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-7 text-[11px] px-2 bg-sidebar-accent hover:bg-sidebar-accent/80 text-sidebar-foreground border-0"
                onClick={() => {
                  if (isMobile) setOpenMobile(false);
                  onOpenSettings();
                }}
              >
                <KeyRound className="mr-1 h-3 w-3" />
                Tài khoản
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-[11px] px-2 text-sidebar-foreground/85 hover:bg-destructive/20 hover:text-red-200"
                onClick={onLogout}
              >
                <LogOut className="mr-1 h-3 w-3" />
                Đăng xuất
              </Button>
            </div>
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}

function Layout() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const routeContext = Route.useRouteContext() as {
    adminConfig?: AdminConfigInfo | null;
    adminEmail?: string;
  };

  const [adminConfig, setAdminConfig] = useState<AdminConfigInfo | null>(
    routeContext.adminConfig ?? null,
  );
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  // Account Settings Dialog state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [displayNameInput, setDisplayNameInput] = useState(
    routeContext.adminConfig?.display_name || "Quản trị viên Phòng Hồ Chí Minh",
  );
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [migratingLocal, setMigratingLocal] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      toast.success("Đã khôi phục kết nối Internet. Đang đồng bộ lại dữ liệu...");
      qc.invalidateQueries();
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast.warning("Mất kết nối Internet. Các thao tác đồng bộ với Supabase tạm gián đoạn.");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        navigate({ to: "/auth" });
      }
    });

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      subscription.unsubscribe();
    };
  }, [navigate, qc]);

  const handleLogout = async () => {
    await logoutSingleAdmin();
    toast.success("Đã đăng xuất tài khoản Admin");
    navigate({ to: "/auth" });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword && newPassword !== confirmPassword) {
      toast.error("Mật khẩu mới nhập lại không khớp.");
      return;
    }
    setSavingSettings(true);
    try {
      await updateAdminProfileAndPassword({
        displayName: displayNameInput,
        newPassword: newPassword || undefined,
      });
      setAdminConfig((prev) =>
        prev ? { ...prev, display_name: displayNameInput.trim() || prev.display_name } : prev,
      );
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Đã cập nhật thông tin tài khoản Admin!");
      setSettingsOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể cập nhật thông tin.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleMigrateLegacyLocalDb = async () => {
    setMigratingLocal(true);
    try {
      const result = await migrateLegacyIndexedDbToSupabase();
      if (result.totalMigrated === 0) {
        toast.info("Không tìm thấy dữ liệu cục bộ cũ (IndexedDB) trên trình duyệt này.");
      } else {
        toast.success(`Đã đồng bộ ${result.totalMigrated} bản ghi cục bộ lên Supabase!`);
        qc.invalidateQueries();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lỗi đồng bộ dữ liệu cục bộ.");
    } finally {
      setMigratingLocal(false);
    }
  };

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full overflow-x-hidden">
        <AppSidebar
          adminConfig={adminConfig}
          adminEmail={routeContext.adminEmail || ""}
          onOpenSettings={() => {
            setDisplayNameInput(adminConfig?.display_name || "Quản trị viên Phòng Hồ Chí Minh");
            setSettingsOpen(true);
          }}
          onLogout={handleLogout}
        />
        <div className="flex flex-1 flex-col min-w-0">
          <header className="sticky top-0 z-10 flex h-14 items-center gap-2 sm:gap-3 border-b bg-background/95 px-3 sm:px-4 backdrop-blur">
            <SidebarTrigger className="shrink-0" />
            <img src={logoImg} alt="Logo" className="h-7 w-7 shrink-0 object-contain" />
            <h1 className="text-xs sm:text-sm font-semibold text-foreground truncate min-w-0 flex-1">
              Hệ thống quản lý Phòng Hồ Chí Minh
            </h1>

            <Badge
              variant="outline"
              className={`shrink-0 text-[11px] gap-1.5 py-1 px-2 ${
                isOnline
                  ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30"
                  : "bg-destructive/10 text-destructive border-destructive/30"
              }`}
              title={isOnline ? "Đang kết nối Supabase trực tuyến" : "Không có kết nối Internet"}
            >
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span className="hidden sm:inline">{isOnline ? "Trực tuyến" : "Ngoại tuyến"}</span>
            </Badge>

            <FullscreenToggle />
          </header>

          <main className="flex-1 min-w-0 p-3 sm:p-6">
            {!isOnline && (
              <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <WifiOff className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Thiết bị đang mất kết nối Internet. Hệ thống cần mạng để đồng bộ dữ liệu với
                  Supabase.
                </span>
              </div>
            )}
            <Outlet />
          </main>
        </div>
      </div>

      {/* Admin Settings & Legacy Sync Dialog */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Tài khoản Quản trị viên duy nhất
            </DialogTitle>
            <DialogDescription className="text-xs">
              Email đăng nhập:{" "}
              <strong className="text-foreground">
                {adminConfig?.admin_email || routeContext.adminEmail}
              </strong>
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveSettings} className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Tên hiển thị</Label>
              <Input
                value={displayNameInput}
                onChange={(e) => setDisplayNameInput(e.target.value)}
                placeholder="Quản trị viên Phòng Hồ Chí Minh"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Mật khẩu mới (để trống nếu không đổi)</Label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự..."
                minLength={6}
              />
            </div>

            {newPassword && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Nhập lại mật khẩu mới</Label>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới..."
                  minLength={6}
                />
              </div>
            )}

            <div className="rounded-lg border bg-muted/30 p-3 space-y-2 mt-2">
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <DatabaseBackup className="h-4 w-4 text-primary" />
                <span>Đồng bộ dữ liệu cục bộ cũ lên Supabase</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Nếu trước đây bạn có nhập dữ liệu thử nghiệm trên trình duyệt này (IndexedDB), nhấn
                nút dưới đây để đẩy lên cơ sở dữ liệu trực tuyến Supabase.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full text-xs"
                disabled={migratingLocal}
                onClick={handleMigrateLegacyLocalDb}
              >
                {migratingLocal ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Đang đồng bộ...
                  </>
                ) : (
                  <>
                    <DatabaseBackup className="mr-1.5 h-3.5 w-3.5" />
                    Đẩy dữ liệu cục bộ lên Supabase
                  </>
                )}
              </Button>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setSettingsOpen(false)}>
                Đóng
              </Button>
              <Button type="submit" disabled={savingSettings}>
                {savingSettings ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Đang lưu...
                  </>
                ) : (
                  "Lưu thay đổi"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
  );
}
