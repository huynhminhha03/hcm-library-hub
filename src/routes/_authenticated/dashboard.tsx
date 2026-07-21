import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BookOpen, Package, ArrowLeftRight, Activity, Newspaper, Radio, Database, Loader2 } from "lucide-react";
import { useState } from "react";
import { seedSampleData } from "@/lib/seedData";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

const stats = [
  { key: "books", label: "Sách đã đăng ký", table: "books", icon: BookOpen, to: "/sach" },
  { key: "vat_tu", label: "Vật tư", table: "vat_tu", icon: Package, to: "/vat-tu" },
  { key: "muon_tra", label: "Lượt mượn trả", table: "muon_tra", icon: ArrowLeftRight, to: "/muon-tra" },
  { key: "hoat_dong", label: "Hoạt động", table: "hoat_dong", icon: Activity, to: "/hoat-dong" },
  { key: "bao", label: "Đầu báo", table: "bao", icon: Newspaper, to: "/bao" },
  { key: "phat_thanh", label: "File phát thanh", table: "phat_thanh", icon: Radio, to: "/phat-thanh" },
] as const;

function Dashboard() {
  const qc = useQueryClient();
  const [seeding, setSeeding] = useState(false);

  const { data } = useQuery({
    queryKey: ["dashboard-counts"],
    queryFn: async () => {
      const result: Record<string, number> = {};
      await Promise.all(
        stats.map(async (s) => {
          const { count } = await supabase.from(s.table).select("*", { count: "exact", head: true });
          result[s.key] = count ?? 0;
        }),
      );
      return result;
    },
  });

  async function handleImportSeed() {
    setSeeding(true);
    try {
      await seedSampleData();
      toast.success("Import dữ liệu mẫu thành công cho tất cả các mục!");
      qc.invalidateQueries();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không thể import dữ liệu mẫu");
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-bold">Tổng quan</h2>
          <p className="text-sm text-muted-foreground">Chào mừng bạn quay lại Phòng Hồ Chí Minh.</p>
        </div>
        <Button onClick={handleImportSeed} disabled={seeding} variant="outline" className="shadow-sm">
          {seeding ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Đang import dữ liệu mẫu…
            </>
          ) : (
            <>
              <Database className="mr-2 h-4 w-4 text-primary" />
              Import dữ liệu mẫu
            </>
          )}
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {stats.map((s) => (
          <Link key={s.key} to={s.to}>
            <Card className="transition hover:border-primary hover:shadow-md">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{s.label}</CardTitle>
                <s.icon className="h-5 w-5 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{data?.[s.key] ?? "…"}</div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
