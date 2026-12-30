import { create } from 'zustand'

type OnboardingState = {
  open: boolean
  show: () => void
  close: () => void
}

/** The first-access tour (components/help/OnboardingDialog.tsx): opens by itself once, then from Ajuda. */
export const useOnboardingStore = create<OnboardingState>()((set) => ({
  open: false,
  show: () => set({ open: true }),
  close: () => set({ open: false }),
}))
