/** The platform's notion of "now". Tests freeze it to check notice periods, clock changes and expiry. */
let frozen: number | null = null

export const now = () => new Date(frozen ?? Date.now())

/** Tests only: freeze the clock at `at`, or return to real time with null. */
export function setClock(at: Date | null) {
  frozen = at ? at.getTime() : null
}
