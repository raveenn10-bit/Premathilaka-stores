import { dispatch } from "@/lib/server/http";
import { adminRoutes } from "@/lib/server/routes/admin";
import { catalogRoutes } from "@/lib/server/routes/catalog";
import { loyaltyRoutes } from "@/lib/server/routes/loyalty";
import { publicRoutes } from "@/lib/server/routes/public";
import { reportRoutes } from "@/lib/server/routes/reports";
import { salesRoutes } from "@/lib/server/routes/sales";
import { serviceRoutes } from "@/lib/server/routes/services";
import { stockRoutes } from "@/lib/server/routes/stock";

export const dynamic = "force-dynamic";
const routes = [...publicRoutes, ...adminRoutes, ...salesRoutes, ...catalogRoutes, ...stockRoutes, ...loyaltyRoutes, ...serviceRoutes, ...reportRoutes];
const handler = (req: Request) => dispatch(req, routes);
export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
