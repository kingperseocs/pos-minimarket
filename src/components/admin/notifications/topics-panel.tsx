"use client";

import { CheckCircle2Icon, CircleDashedIcon, MessagesSquareIcon, SendIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { createNotificationTopics, testNotificationTopic } from "@/actions/notifications";
import { Button } from "@/components/ui/button";
import type { NoticeTopic } from "@/domain/repositories/notification-repository";
import { safeAction } from "@/lib/safe-action";

interface TopicRow {
  key: NoticeTopic;
  name: string;
  what: string;
  ready: boolean;
}

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      {ok ? (
        <CheckCircle2Icon className="size-4 text-emerald-600" aria-hidden />
      ) : (
        <CircleDashedIcon className="size-4 text-amber-600" aria-hidden />
      )}
      <span className={ok ? "" : "text-amber-800 dark:text-amber-300"}>{children}</span>
    </li>
  );
}

// The group's topics: what must be ready in Telegram, "Crear temas" and a
// "Probar" per topic.
export function TopicsPanel({
  isForum,
  botCanManageTopics,
  topics,
}: {
  isForum: boolean;
  botCanManageTopics: boolean;
  topics: TopicRow[];
}) {
  const [creating, startCreate] = useTransition();
  const [testing, startTest] = useTransition();
  const allReady = topics.every((t) => t.ready);
  const canCreate = isForum && botCanManageTopics;

  function create(again: boolean) {
    startCreate(async () => {
      const result = await safeAction(() => createNotificationTopics(again));
      if (!result.ok) toast.error(result.error);
      else if (result.data.created === 0) toast.info("Los temas ya estaban creados.");
      else toast.success("Temas creados. Míralos en el grupo de Telegram.");
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-center gap-2 font-medium">
        <MessagesSquareIcon className="size-5" aria-hidden />
        Temas del grupo
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        <Check ok={isForum}>
          {isForum ? "Temas activados en el grupo" : "Activa los Temas: nombre del grupo → Editar → Temas"}
        </Check>
        <Check ok={botCanManageTopics}>
          {botCanManageTopics
            ? "El bot es administrador y puede gestionar temas"
            : "Haz administrador al bot con el permiso «Gestionar temas»"}
        </Check>
      </ul>

      <ul className="grid gap-2 sm:grid-cols-2">
        {topics.map((topic) => (
          <li key={topic.key} className="flex items-start justify-between gap-2 rounded-lg border p-3 text-sm">
            <span>
              <span className="flex items-center gap-1.5 font-medium">
                {topic.name}
                {topic.ready ? (
                  <CheckCircle2Icon className="size-4 text-emerald-600" aria-label="listo" />
                ) : (
                  <span className="text-xs font-normal text-muted-foreground">(sin crear)</span>
                )}
              </span>
              <span className="block text-muted-foreground">{topic.what}</span>
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={!topic.ready || testing}
              onClick={() =>
                startTest(async () => {
                  const result = await safeAction(() => testNotificationTopic(topic.key));
                  if (result.ok) toast.success(`Prueba enviada a ${topic.name}.`);
                  else toast.error(result.error);
                })
              }
            >
              <SendIcon data-icon="inline-start" />
              Probar
            </Button>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2">
        {!allReady && (
          <Button disabled={!canCreate || creating} onClick={() => create(false)}>
            {creating ? "Creando..." : "Crear temas"}
          </Button>
        )}
        {allReady && (
          <Button variant="ghost" size="sm" disabled={!canCreate || creating} onClick={() => create(true)}>
            {creating ? "Creando..." : "Volver a crear los temas"}
          </Button>
        )}
      </div>
      {!allReady && (
        <p className="text-xs text-muted-foreground">
          Mientras no existan los temas, los mensajes llegan al chat general del grupo.
        </p>
      )}
    </div>
  );
}
