export {}

declare global {
  /** Injected by vite.config.ts: 'preview' or 'production'. */
  const __SITE_MODE__: string
  /** Injected by vite.config.ts: true only for local non-production builds with BOOKING_ADAPTER=test. */
  const __BOOKING_TEST_ADAPTER__: boolean
}

declare module '*.svg' {
  const src: string
  export default src
}

declare module '*.png' {
  const src: string
  export default src
}

declare module '*.webp' {
  const src: string
  export default src
}

declare module '*.jpeg' {
  const src: string
  export default src
}

declare module '*.avif' {
  const src: string
  export default src
}
