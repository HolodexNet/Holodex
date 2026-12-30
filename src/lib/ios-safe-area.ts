/**
 * The Duo's native bar measurements are useful only when WebKit exposes the
 * same edges. The cover and flat inner screen both report "continuous".
 * Recheck on return from another app as well as on rotation or folding.
 */
export function installIosSafeArea() {
  const root = document.documentElement
  root.dataset.iosStandalone = ""
  if (!/iPhone/.test(navigator.userAgent)) return

  function update() {
    const style = getComputedStyle(root)
    const top = style.getPropertyValue("--safe-top").trim()
    const right = style.getPropertyValue("--safe-right").trim()
    const left = style.getPropertyValue("--safe-left").trim()
    const width = window.innerWidth

    // Match the whole edge pattern. In split view the app can have two
    // obstructed edges, so keep the ordinary safe insets in that case.
    const portrait = top === "82px" && left === "0px" && right === "0px"
    const side =
      top === "0px" &&
      ((right === "84px" && left === "0px") ||
        (left === "84px" && right === "0px"))
    root.toggleAttribute("data-duo-header", portrait && width === 669)
    root.toggleAttribute("data-duo-nav", side && window.innerHeight >= 350)
  }

  update()
  window.addEventListener("resize", update)
  window.addEventListener("pageshow", update)
  document.addEventListener("visibilitychange", update)
}
