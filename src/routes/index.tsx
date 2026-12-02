import { createFileRoute, redirect } from "@tanstack/react-router";
import { verifyCurrentAdminSession } from "@/lib/admin-auth";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const status = await verifyCurrentAdminSession();
    if (status.authenticated && status.isAdmin) {
      throw redirect({ to: "/dashboard" });
    }
    throw redirect({ to: "/auth" });
  },
  component: () => null,
});
