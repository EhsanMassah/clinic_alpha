import React from 'react'
import logo160 from '../../images/clinicalpha-logo-160.png'
import logo128 from '../../images/clinicalpha-logo-128.png'

/** The Clinic Alpha wordmark, displayed at 56–64px (128px and 160px sources for sharp 2x screens). */
export default function Logo({ className = 'h-14 w-14 lg:h-16 lg:w-16' }: { className?: string }) {
  return (
    <img
      src={logo128}
      srcSet={`${logo128} 128w, ${logo160} 160w`}
      sizes="(min-width: 1024px) 64px, 56px"
      alt="Clinic Alpha"
      width={160}
      height={160}
      className={className}
      decoding="async"
    />
  )
}
