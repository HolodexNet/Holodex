import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

interface HomePathStore {
  /** The home last open in this tab, which music pages lead back to. */
  homePath: "/" | "/favorites"
}

export const useHomePath = create<HomePathStore>()(
  persist((): HomePathStore => ({ homePath: "/" }), {
    name: "holodex-v3/home-path",
    version: 1,
    storage: createJSONStorage(() => sessionStorage),
  })
)
