import { CheckCircle2Icon, CircleAlertIcon } from "lucide-react";
import { Suspense } from "react";
import { PageHeader } from "@/components/admin/page-header";
import { NotificationActions } from "@/components/admin/notifications/notification-actions";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { telegramChannel, telegramChatTitle } from "@/infrastructure/notifications/telegram";

const RULES = [
  { icon: "⚠️", title: "Bajo", body: "Un producto llega a su mínimo en Corpac-Hco o Almacén-Home." },
  { icon: "🟠", title: "Crítico", body: "Queda la mitad del mínimo o menos." },
  { icon: "🔴", title: "Agotado", body: "Llega a 0." },
  { icon: "📅", title: "Por vencer", body: "Un lote entra en el aviso de su categoría (30 días por defecto)." },
  { icon: "⛔", title: "Vencido", body: "El día después de su fecha de vencimiento." },
  { icon: "☀️", title: "Resumen del día", body: "A las 8:00, solo si hay algo pendiente." },
];

async function Status() {
  if (!telegramChannel.isConfigured()) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
        <CircleAlertIcon className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div>
          <p className="font-medium">Falta configurar Telegram</p>
          <p>
            Agrega <code>TELEGRAM_BOT_TOKEN</code> y <code>TELEGRAM_CHAT_ID</code> en las variables de
            entorno (en Vercel y en <code>.env.local</code>) y vuelve a desplegar.
          </p>
        </div>
      </div>
    );
  }
  const title = await telegramChatTitle().catch(() => null);
  return (
    <div className="flex flex-col gap-4">
      {title ? (
        <p className="flex items-center gap-2 text-sm">
          <CheckCircle2Icon className="size-5 text-emerald-600" aria-hidden />
          Conectado al grupo <strong>{title}</strong>
        </p>
      ) : (
        <p className="flex items-center gap-2 text-sm text-destructive">
          <CircleAlertIcon className="size-5" aria-hidden />
          Telegram no responde con estos datos: revisa el token y el id del grupo.
        </p>
      )}
      <NotificationActions disabled={!title} />
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notificaciones"
        description="Avisos al grupo de Telegram cuando algo se acaba o vence."
      />
      <Card>
        <CardHeader>
          <CardTitle>Telegram</CardTitle>
          <CardDescription>
            Cada aviso llega una sola vez por cambio. Si repones el producto, se vuelve a activar para
            la próxima vez.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-16 rounded-lg" />}>
            <Status />
          </Suspense>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Qué avisa y cuándo</CardTitle>
          <CardDescription>
            El stock se revisa justo después de cada venta, traslado, recepción o conteo. Los
            vencimientos y el resumen, cada día a las 8:00.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3 sm:grid-cols-2">
            {RULES.map((rule) => (
              <li key={rule.title} className="flex items-start gap-3 rounded-lg border p-3 text-sm">
                <span className="text-lg leading-none" aria-hidden>
                  {rule.icon}
                </span>
                <span>
                  <span className="font-medium">{rule.title}</span>
                  <span className="block text-muted-foreground">{rule.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
