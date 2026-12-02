import { useState, useEffect } from "react";
import { createFileRoute, Outlet, Link, useRouterState } from "@tanstack/react-router";
import {
  Sidebar,
  SidebarContent,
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
} from "lucide-react";

import logoImg from "../../../assets/images/logo.png";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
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
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        }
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
      className="ml-auto gap-2 text-xs font-medium border-muted-foreground/20 hover:bg-accent"
      title={isFullscreen ? "Thoát toàn màn hình (Esc)" : "Chuyển sang toàn màn hình (F11)"}
    >
      {isFullscreen ? (
        <Minimize2 className="h-4 w-4 text-primary" />
      ) : (
        <Maximize2 className="h-4 w-4 text-primary" />
      )}
      <span className="hidden sm:inline">
        {isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
      </span>
    </Button>
  );
}

function AppSidebar() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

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
                Hệ thống Quản lý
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
                    <Link to={item.url}>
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
    </Sidebar>
  );
}

function Layout() {
  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <div className="flex flex-1 flex-col">
          <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur">
            <SidebarTrigger />
            <img src={logoImg} alt="Logo" className="h-7 w-7 object-contain" />
            <h1 className="text-sm font-semibold text-foreground">
              Hệ thống quản lý Phòng Hồ Chí Minh
            </h1>
            <FullscreenToggle />
          </header>
          <main className="flex-1 p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
