import { create } from "zustand";

type AuthStatusState = {
  authed: boolean;
  // Role surfaced to the client so leaf components (e.g. SupportWidget)
  // can hide themselves for staff/admin without prop-drilling sessions.
  role: "CUSTOMER" | "STAFF" | "ADMIN" | null;
  setStatus: (v: { authed: boolean; role: AuthStatusState["role"] }) => void;
};

export const useAuthStatus = create<AuthStatusState>((set) => ({
  authed: false,
  role: null,
  setStatus: ({ authed, role }) => set({ authed, role }),
}));
