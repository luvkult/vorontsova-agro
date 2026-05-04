"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { USER_ROLE_LABEL } from "@/lib/enum-labels";
import { setUserRoleAction } from "./actions";

type Role = "CUSTOMER" | "STAFF" | "ADMIN";

export function RoleSelect({
  userId,
  currentRole,
  disabled,
}: {
  userId: string;
  currentRole: Role;
  disabled?: boolean;
}) {
  const [pending, startTransition] = useTransition();

  function onChange(next: Role) {
    if (next === currentRole) return;
    startTransition(async () => {
      const r = await setUserRoleAction({ userId, role: next });
      if (r.ok) toast.success("Роль обновлена");
      else toast.error(r.error ?? "Не удалось изменить роль");
    });
  }

  return (
    <Select
      value={currentRole}
      onValueChange={(v) => v && onChange(v as Role)}
      disabled={disabled || pending}
    >
      <SelectTrigger className="h-8 w-[150px] rounded-full text-xs">
        <SelectValue>
          {(v) => USER_ROLE_LABEL[v as Role] ?? String(v)}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="CUSTOMER">{USER_ROLE_LABEL.CUSTOMER}</SelectItem>
        <SelectItem value="STAFF">{USER_ROLE_LABEL.STAFF}</SelectItem>
        <SelectItem value="ADMIN">{USER_ROLE_LABEL.ADMIN}</SelectItem>
      </SelectContent>
    </Select>
  );
}
