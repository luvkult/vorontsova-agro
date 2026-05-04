"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type StoredCity = {
  id: string;
  slug: string;
  name: string;
  region: string | null;
  cdekCode: number | null;
  isFarEast?: boolean;
};

type CityState = {
  city: StoredCity | null;
  confirmed: boolean;
  setCity: (city: StoredCity, confirmed?: boolean) => void;
  confirm: () => void;
  clear: () => void;
};

export const useCity = create<CityState>()(
  persist(
    (set) => ({
      city: null,
      confirmed: false,
      setCity: (city, confirmed = true) => set({ city, confirmed }),
      confirm: () => set({ confirmed: true }),
      clear: () => set({ city: null, confirmed: false }),
    }),
    {
      name: "alex:city",
      // Bumped to 2 after switching to FE-only (2026-05-04). Stored cityIds
      // from earlier seeds may not exist anymore — old persisted state is
      // dropped so checkout never receives stale ids.
      version: 2,
      migrate: () => ({ city: null, confirmed: false }),
    }
  )
);

// Picks a fresh FE city from the server. Used by checkout / pickup-point
// fetchers when an existing cityId comes back stale (re-seed, soft delete,
// localStorage from older versions). Side-effect: writes to the store.
export async function reDetectCity(): Promise<StoredCity | null> {
  try {
    const res = await fetch("/api/geo", { cache: "no-store" });
    const data = (await res.json()) as { city?: StoredCity | null };
    if (data.city) {
      useCity.getState().setCity(data.city, false);
      return data.city;
    }
  } catch {
    /* network — nothing to do */
  }
  return null;
}
