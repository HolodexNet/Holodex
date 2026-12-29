/** Takes the reader to the first `data-invalid` field, once it has rendered. */
export function focusFirstProblem(form: HTMLFormElement | null) {
  requestAnimationFrame(() => {
    const field = form?.querySelector<HTMLElement>('[data-invalid="true"]')
    if (!field) return
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches
    field.scrollIntoView({
      block: "center",
      behavior: reduced ? "auto" : "smooth",
    })
    field
      .querySelector<HTMLElement>("input, textarea, button")
      ?.focus({ preventScroll: true })
  })
}
