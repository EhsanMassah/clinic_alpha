import React from 'react'
import { Link } from 'react-router-dom'
import { CLINIC } from '../config/clinic'
import { FactText, PendingMark, canShow, factValue, gbp, isVerified, IS_PREVIEW } from '../config/facts'
import { routeMeta, usePageMetadata } from '../hooks/usePageMetadata'
import Appointments from '../components/site/Appointments'
import { PageIntro, SectionHeading } from '../components/site/Blocks'
import { AfterTapNote, BookingButton } from '../components/site/Offer'

const A = CLINIC.appointments

function ExampleTotal() {
  const first = factValue(A.initial.priceGbp)
  const review = factValue(A.followUp.priceGbp)
  const bothVerified = isVerified(A.initial.priceGbp) && isVerified(A.followUp.priceGbp)
  if (!bothVerified && !IS_PREVIEW) return null
  return (
    <section aria-labelledby="example-title" className="mt-12 glass-card p-6 sm:p-8">
      <h2 id="example-title" className="font-display text-2xl text-navy">
        Example: first consultation and one follow-up
      </h2>
      <table className="mt-4 w-full max-w-md text-left text-lg">
        <caption className="sr-only">Example total cost</caption>
        <tbody>
          <tr className="border-b border-line">
            <th scope="row" className="py-2 font-normal">First consultation</th>
            <td className="py-2 text-right font-semibold"><FactText fact={A.initial.priceGbp} format={gbp} /></td>
          </tr>
          <tr className="border-b border-line">
            <th scope="row" className="py-2 font-normal">One follow-up</th>
            <td className="py-2 text-right font-semibold"><FactText fact={A.followUp.priceGbp} format={gbp} /></td>
          </tr>
          <tr>
            <th scope="row" className="py-2">Total</th>
            <td className="py-2 text-right text-xl font-bold">
              {bothVerified && first !== null && review !== null ? (
                gbp(first + review)
              ) : (
                <PendingMark fact={A.followUp.priceGbp as never}>£[total]</PendingMark>
              )}
            </td>
          </tr>
        </tbody>
      </table>
      <p className="mt-3 text-base text-ink-muted">
        This example excludes any tests, prescriptions or medicines, which are listed separately above if they apply.
      </p>
    </section>
  )
}

export default function Fees() {
  usePageMetadata(routeMeta('/fees'))
  return (
    <div className="container-site py-10 sm:py-14">
      <PageIntro eyebrow="Fees" title="Appointment fees">
        <p>Every price, what it includes and what might cost extra, in one place.</p>
      </PageIntro>

      <section aria-labelledby="price-list" className="mt-10">
        <h2 id="price-list" className="sr-only">Price list</h2>
        <Appointments />
      </section>

      <ExampleTotal />

      <section aria-labelledby="terms-title" className="mt-12 grid gap-8 lg:grid-cols-2">
        <div>
          <SectionHeading id="terms-title" title="Good to know" />
          <dl className="mt-6 space-y-5 text-[1.0625rem]">
            <div>
              <dt className="font-semibold">Can I book one appointment on its own?</dt>
              <dd className="mt-1">
                <FactText fact={A.singleAppointmentAllowed} format={(yes) => (yes ? 'Yes. There is no programme or subscription to sign up to.' : 'No. Please see the programme details below.')} />
              </dd>
            </div>
            {canShow(A.programme) && (
              <div>
                <dt className="font-semibold">Programmes</dt>
                <dd className="mt-1"><FactText fact={A.programme} /></dd>
              </div>
            )}
            <div>
              <dt className="font-semibold">When do I pay?</dt>
              <dd className="mt-1"><FactText fact={A.paymentTiming} /></dd>
            </div>
            <div>
              <dt className="font-semibold">Cancelling or rescheduling</dt>
              <dd className="mt-1">
                <FactText fact={A.cancellation} />{' '}
                <Link to="/booking-terms" className="text-link">Booking and cancellation terms</Link>
              </dd>
            </div>
          </dl>
        </div>
        <div className="sheen-panel p-6 sm:p-8">
          <h2 className="font-display text-2xl text-navy">Ready to book?</h2>
          <div className="mt-5">
            <BookingButton id="primary-cta" className="w-full sm:w-auto" />
          </div>
          <AfterTapNote className="mt-4" />
        </div>
      </section>
    </div>
  )
}
