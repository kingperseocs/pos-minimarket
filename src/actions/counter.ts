"use server";

import { revalidatePath } from "next/cache";
import { moveCounterUseCase } from "@/application/use-cases/inventory/counter-stock";
import { requirePermission } from "@/infrastructure/auth/guards";
import { counterRepository } from "@/infrastructure/repositories";
import { runDataAction } from "./action-result";

// 🛍️ The cashier puts units out on the counter (mostrador) or back in the
// backroom. Each move lands in the counter's kardex.
export async function moveCounter(input: unknown) {
  return runDataAction(async () => {
    const actorId = (await requirePermission("sell")).id;
    const result = await moveCounterUseCase(counterRepository, input, actorId);
    revalidatePath("/pos", "layout");
    revalidatePath("/admin/inventory", "layout");
    return result;
  });
}
