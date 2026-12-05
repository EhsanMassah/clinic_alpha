import React from 'react'
import { CLINIC } from '../config/clinic'
import { FactText, IS_PREVIEW, PendingMark, PreviewNote, canShow, factValue, isVerified } from '../config/facts'
import { routeMeta, usePageMetadata } from '../hooks/usePageMetadata'
import { ClinicianFigure, ClinicianLine, RegistrationLink } from '../components/site/Clinician'
import { AfterTapNote, BookingButton } from '../components/site/Offer'

const c = CLINIC.clinician

export default function About() {
  usePageMetadata(routeMeta('/about'))
  const bio = factValue(c.bio)
  const training = factValue(c.training)
  const languages = factValue(c.languages)

  return (
    <div className="container-site py-10 sm:py-14">
      <div className="grid items-start gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
        <div>
          <p className="eyebrow">Meet your clinician</p>
          <h1 className="mt-2 font-display text-[2.15rem] leading-[1.1] text-navy sm:text-[2.6rem] lg:text-[3.25rem]">
            {isVerified(c.name) ? c.name.value : IS_PREVIEW ? <PendingMark fact={c.name as never} /> : 'Meet your clinician'}
          </h1>
          <p className="mt-3 text-xl"><FactText fact={c.role} /></p>
          {canShow(c.registration) && <p className="mt-2 text-base"><RegistrationLink /></p>}

          <div className="prose-site mt-8">
            {bio && isVerified(c.bio) ? (
              bio.map((paragraph) => <p key={paragraph}>{paragraph}</p>)
            ) : (
              <p><PendingMark fact={c.bio as never} /></p>
            )}
          </div>

          {canShow(c.scope) && (
            <section aria-labelledby="scope-title" className="mt-10">
              <h2 id="scope-title" className="font-display text-2xl text-navy">What I can help with</h2>
              <p className="prose-site mt-3"><FactText fact={c.scope} /></p>
            </section>
          )}

          {(training || IS_PREVIEW) && canShow(c.training) && (
            <section aria-labelledby="training-title" className="mt-10">
              <h2 id="training-title" className="font-display text-2xl text-navy">Training</h2>
              <p className="mt-3"><FactText fact={c.training} format={(list) => list.join('; ')} /></p>
            </section>
          )}

          {(languages || IS_PREVIEW) && canShow(c.languages) && (
            <p className="mt-6"><span className="font-semibold">Languages: </span><FactText fact={c.languages} format={(list) => list.join(', ')} /></p>
          )}

          <section aria-labelledby="provider-title" className="mt-10 glass-card p-6">
            <h2 id="provider-title" className="font-display text-2xl text-navy">About the clinic</h2>
            <p className="mt-3 text-[1.0625rem]">
              The clinician’s professional registration is personal to them. The service itself is provided by{' '}
              <FactText fact={CLINIC.provider.legalEntity} />
              {!isVerified(CLINIC.provider.legalEntity) && !IS_PREVIEW && 'Clinic Alpha'}.
            </p>
            {canShow(CLINIC.provider.regulatoryStatus) && (
              <p className="mt-2 text-[1.0625rem]"><FactText fact={CLINIC.provider.regulatoryStatus} /></p>
            )}
            <PreviewNote>Distinguish the clinician’s qualifications from the provider’s status once both are confirmed.</PreviewNote>
          </section>
        </div>
        <div className="space-y-6">
          <ClinicianFigure priority />
          <div className="sheen-panel p-6">
            <p className="text-lg font-semibold"><ClinicianLine /></p>
            <div className="mt-4">
              <BookingButton id="primary-cta" className="w-full" />
            </div>
            <AfterTapNote className="mt-3" />
          </div>
        </div>
      </div>
    </div>
  )
}
