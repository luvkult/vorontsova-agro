"use client";

import { Star, Trash2 } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  deleteAddressAction,
  setDefaultAddressAction,
} from "./actions";
import { AddressFormDialog } from "./address-form-dialog";

type AddressDefaults = {
  id: string;
  fullName: string;
  phone: string;
  cityName: string;
  region: string | null;
  postalCode: string | null;
  street: string;
  house: string | null;
  apartment: string | null;
  comment: string | null;
  isDefault: boolean;
};

export function AddressActionsRow({ address }: { address: AddressDefaults }) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {!address.isDefault && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await setDefaultAddressAction(address.id);
              if (r.error) toast.error(r.error);
              else toast.success("Адрес по умолчанию обновлён");
            })
          }
          className="rounded-full"
        >
          <Star className="size-3.5" />
          Сделать основным
        </Button>
      )}
      <AddressFormDialog mode="edit" defaults={address} />
      <ConfirmDialog
        title="Удалить адрес?"
        description={`«${address.cityName}, ${address.street}» больше не будет в списке.`}
        confirmLabel="Удалить"
        destructive
        onConfirm={() => {
          startTransition(async () => {
            const r = await deleteAddressAction(address.id);
            if (r.error) toast.error(r.error);
            else toast.success("Адрес удалён");
          });
        }}
        trigger={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="size-3.5" />
            Удалить
          </Button>
        }
      />
    </div>
  );
}
