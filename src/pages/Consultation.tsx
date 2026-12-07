import React from 'react';
import { Link } from 'react-router-dom';
import { CLINIC } from '../config/clinic'
import { useAvailableThisWeek } from '../booking/engine';
import { FOLLOW_UP_LABEL, FactText, PreviewNote, canShow, factValue } from '../config/facts';
import { routeMeta, usePageMetadata } from '../hooks/usePageMetadata';
import { useStructuredData } from '../hooks/useStructuredData';
import {
  AfterTapNote,
  BookingButton,
  OfferLine,
} from '../components/site/Offer';
import {
  ClinicianFigure,
  ClinicianLine,
  RegistrationLink,
} from '../components/site/Clinician';
import Appointments, { FactList } from '../components/site/Appointments';
import {
  FaqList,
  NextSteps,
  hasVisibleFaqs,
  SectionHeading,
  TopicList,
  approvedFaqJson,
} from '../components/site/Blocks';
import { URGENT_SHORT } from '../content/safety';

const A = CLINIC.appointments;

function Detail({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-line pt-6">
      <h3 className="font-display text-xl text-navy">{title}</h3>
      <div className="mt-2 max-w-[65ch] text-[1.0625rem] leading-relaxed">
        {children}
      </div>
    </div>
  );
}

export default function Consultation() {
  const availableThisWeek = useAvailableThisWeek()
  usePageMetadata(routeMeta('/menopause-consultation'));
  useStructuredData(approvedFaqJson(), 'ld-faq');

  return (
    <>
      <section
        aria-labelledby="consult-title"
        className="container-site pb-12 pt-8 sm:pt-12 lg:pb-16"
      >
        <div className="grid items-start gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
          <div>
            <p className="eyebrow">Private appointments</p>
            <h1
              id="consult-title"
              className="mt-3 font-display text-[2.2rem] leading-[1.08] text-navy sm:text-[2.75rem] lg:text-[3.4rem]"
            >
              Private online menopause consultations
            </h1>
            <p className="mt-4 max-w-[38rem] text-lg leading-relaxed">
              Talk through your symptoms, medical history and questions with{' '}
              {canShow(CLINIC.clinician.name) ? (
                <ClinicianLine />
              ) : (
                'your clinician'
              )}
              . Together you’ll consider your options and agree what happens
              next.
            </p>
            <p className="mt-5 text-xl font-semibold">
              <OfferLine />
            </p>
            {canShow(CLINIC.clinician.registration) && (
              <p className="mt-2 text-base">
                <RegistrationLink />
              </p>
            )}
            {factValue(CLINIC.booking.availabilityMessage) && availableThisWeek && (
              <p className="mt-5 inline-flex items-center gap-2.5 rounded-full border border-navy/15 bg-white/85 px-4 py-2 text-[1.0625rem] font-semibold text-navy">
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#2f7d4f]" />
                <FactText fact={CLINIC.booking.availabilityMessage} />
              </p>
            )}
            <div className="mt-6">
              <BookingButton id="primary-cta" className="w-full sm:w-auto" />
            </div>
            <AfterTapNote className="mt-4 max-w-[38rem]" />
            <p className="mt-3 text-base text-ink-muted">
              Already a patient?{' '}
              <Link to="/book?type=follow-up" className="text-link font-medium">
                {FOLLOW_UP_LABEL}
              </Link>
            </p>
          </div>
          <ClinicianFigure priority compact />
        </div>
      </section>

      <section
        aria-labelledby="suit-title"
        className="glass-band py-14 lg:py-18"
      >
        <div className="container-site grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading id="suit-title" title="Is this right for me?" />
          <div className="space-y-6">
            <Detail title="Who the service is for">
              <p>
                Adults who want time with a clinician to talk about
                perimenopause or menopause, whether or not they are sure that is
                what is happening.
                {canShow(CLINIC.provider.serviceArea) && (
                  <>
                    {' '}
                    <FactText fact={CLINIC.provider.serviceArea} />.
                  </>
                )}
              </p>
            </Detail>
            <Detail title="What the consultation includes">
              <FactList fact={A.initial.inclusions} />
              {canShow(CLINIC.clinician.scope) && (
                <p className="mt-3">
                  <FactText fact={CLINIC.clinician.scope} />
                </p>
              )}
            </Detail>
            {canShow(CLINIC.clinical.serviceScopeApproved) && (
              <Detail title="What you can discuss">
                <PreviewNote>Topic list awaits clinician approval.</PreviewNote>
                <TopicList />
              </Detail>
            )}
            <Detail title="Tests, prescriptions, medicines and letters">
              <p>
                <FactText
                  fact={A.initial.extras}
                  format={(list) => list.join('; ')}
                />
              </p>
              <p className="mt-2 text-base text-ink-muted">
                Any cost that is not included is explained before you agree to
                it.
              </p>
            </Detail>
            <Detail title="How to prepare">
              <p>
                Think about what has changed and when, the questions you want to
                ask, and any medicines you take. If it helps, complete the{' '}
                <Link to="/menopause-assessment" className="text-link">
                  free symptom report
                </Link>{' '}
                first and bring it along. It is optional, and your report ends
                with a link to book if you decide you’d like to talk it through.
              </p>
            </Detail>
            <Detail title="After the appointment">
              <p>
                <FactText fact={A.afterConsultation} />
              </p>
            </Detail>
            <Detail title="Follow-up">
              <p>
                <FactText fact={A.continuity} />
              </p>
            </Detail>
            <Detail title="If the service isn’t suitable for you">
              <p>
                <FactText fact={A.unsuitableOutcome} />
              </p>
            </Detail>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="cost-title"
        className="container-site py-14 lg:py-18"
      >
        <SectionHeading id="cost-title" title="Costs" />
        <div className="mt-8">
          <Appointments />
        </div>
        <div className="mt-10">
          <BookingButton className="w-full sm:w-auto" />
          <AfterTapNote className="mt-4 max-w-[60ch]" />
        </div>
      </section>

      <section
        aria-labelledby="steps-title"
        className="glass-band py-14 lg:py-18"
      >
        <div className="container-site">
          <SectionHeading id="steps-title" title="What happens next" />
          <div className="mt-8">
            <NextSteps />
          </div>
        </div>
      </section>

      {hasVisibleFaqs() && (
        <section
          aria-labelledby="faq-title"
          className="container-site py-14 lg:py-18"
        >
          <SectionHeading id="faq-title" title="Practical questions" />
          <div className="mt-8">
            <FaqList />
          </div>
          <p className="mt-6 text-base">
            Something else?{' '}
            <Link to="/contact" className="text-link">
              Contact the clinic
            </Link>{' '}
            with an administrative question. Please don’t include medical
            details.
          </p>
        </section>
      )}

      <section aria-labelledby="final-title" className="container-site pb-16">
        <div className="sheen-panel p-7 sm:p-10">
          <h2
            id="final-title"
            className="font-display text-[1.85rem] leading-tight text-navy sm:text-[2.25rem]"
          >
            Book your first consultation
          </h2>
          <p className="mt-3 text-lg font-semibold">
            <OfferLine />
          </p>
          <div className="mt-6">
            <BookingButton className="w-full sm:w-auto" />
          </div>
          <AfterTapNote className="mt-4 max-w-[60ch]" />
          <p className="mt-6 text-base text-ink-muted">{URGENT_SHORT}</p>
        </div>
      </section>
    </>
  );
}
