import React from 'react';
import { Link } from 'react-router-dom';
import { CLINIC } from '../config/clinic';
import { FactText, PreviewNote, canShow, isVerified } from '../config/facts';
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
import ReportPanel from '../components/site/ReportPanel';
import Appointments from '../components/site/Appointments';
import {
  FaqList,
  NextSteps,
  hasVisibleFaqs,
  SectionHeading,
  TopicList,
  approvedFaqJson,
} from '../components/site/Blocks';
import ReviewedArticles from '../components/site/ReviewedArticles';

export default function Home() {
  usePageMetadata(routeMeta('/'));
  useStructuredData(approvedFaqJson(), 'ld-faq');
  const c = CLINIC.clinician;

  return (
    <>
      {/* A. Opening */}
      <section
        aria-labelledby="home-title"
        className="container-site pb-14 pt-8 sm:pt-12 lg:pb-20 lg:pt-16"
      >
        <div className="grid items-start gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
          <div>
            <p className="eyebrow">Private online consultations</p>
            <h1
              id="home-title"
              className="mt-3 font-display text-[2.2rem] leading-[1.08] text-navy sm:text-[2.75rem] lg:text-[3.6rem]"
            >
              Perimenopause and menopause care, with time to talk
            </h1>
            <p className="mt-4 max-w-[38rem] text-lg leading-relaxed">
              Discuss what has changed, get answers to your questions and agree
              a plan that fits your life.
            </p>
            <div className="mt-5 space-y-1 text-[1.0625rem]">
              <p className="font-semibold">
                <ClinicianLine />
              </p>
              <p>
                <OfferLine label="First appointment" />
              </p>
            </div>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
              <BookingButton id="primary-cta" />
              <Link
                to="/fees"
                className="text-link inline-flex min-h-[44px] items-center"
              >
                See fees and what’s included
              </Link>
            </div>
            <AfterTapNote className="mt-4 max-w-[38rem]" />
            <p className="mt-3 text-base text-ink-muted">
              Not ready to book?{' '}
              <Link to="/menopause-assessment" className="text-link font-medium">
                Get a free symptom report
              </Link>
            </p>
            <p className="mt-1 text-base text-ink-muted">
              Already a patient?{' '}
              <Link to="/book?type=follow-up" className="text-link font-medium">
                Book a follow-up
              </Link>
            </p>
          </div>
          <div className="lg:pt-2">
            <ClinicianFigure priority />
          </div>
        </div>
      </section>

      {/* E. Appointments and fees */}
      <section
        aria-labelledby="fees-title"
        className="container-site py-14 lg:py-20"
      >
        <SectionHeading id="fees-title" title="Appointments and fees" />
        <div className="mt-8">
          <Appointments />
        </div>
      </section>

      {/* B. Meet the clinician */}
      <section
        aria-labelledby="meet-title"
        className="glass-band py-14 lg:py-20"
      >
        <div className="container-site grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
          <SectionHeading id="meet-title" title="Meet your clinician" />
          <div className="prose-site">
            <p className="text-xl font-semibold">
              <ClinicianLine />
            </p>
            {canShow(c.registration) && (
              <p>
                <RegistrationLink />
              </p>
            )}
            {canShow(c.firstPerson) && (
              <blockquote className="border-l-2 border-peach-deep pl-4 font-display text-xl leading-relaxed text-navy">
                <FactText fact={c.firstPerson} />
              </blockquote>
            )}
            <p>
              Your first appointment is a conversation, not a checklist. There
              is time to explain what has changed, ask questions and decide
              together what happens next.
              {canShow(CLINIC.appointments.continuity) && (
                <>
                  {' '}
                  <FactText fact={CLINIC.appointments.continuity} />
                </>
              )}
            </p>
            <p>
              <Link to="/about" className="text-link">
                Read the full profile
              </Link>
            </p>
          </div>
        </div>
      </section>

      {/* C. What you can discuss */}
      {canShow(CLINIC.clinical.serviceScopeApproved) && (
        <section
          aria-labelledby="discuss-title"
          className="container-site py-14 lg:py-20"
        >
          <SectionHeading
            id="discuss-title"
            title="What you can discuss"
            intro="Bring whatever is on your mind. Common reasons people book include:"
          />
          {!isVerified(CLINIC.clinical.serviceScopeApproved) && (
            <PreviewNote>
              Topic list awaits clinician approval of the service scope.
            </PreviewNote>
          )}
          <div className="mt-8">
            <TopicList />
          </div>
          <p className="mt-6 max-w-[60ch] text-base text-ink-muted">
            Not every change in midlife is hormonal. Your clinician will
            consider other possible causes too, and will explain your options
            without promising a particular treatment.
          </p>
        </section>
      )}

      {/* F. What happens next */}
      <section
        aria-labelledby="next-title"
        className="glass-band py-14 lg:py-20"
      >
        <div className="container-site">
          <SectionHeading id="next-title" title="What happens next" />
          <div className="mt-8">
            <NextSteps />
          </div>
          <p className="mt-6 text-base">
            <Link to="/how-it-works" className="text-link">
              More about how appointments work
            </Link>
          </p>
        </div>
      </section>

      {/* D. Free report: a secondary, optional route */}
      <div className="container-site py-6">
        <ReportPanel />
      </div>

      {/* G. Reassurance and close. Feedback block omitted: no authorised patient feedback yet. */}
      {hasVisibleFaqs() && (
        <section
          aria-labelledby="faq-title"
          className="container-site py-14 lg:py-20"
        >
          <SectionHeading id="faq-title" title="Questions people ask" />
          <div className="mt-8">
            <FaqList />
          </div>
        </section>
      )}

      <ReviewedArticles />

      <section
        aria-labelledby="close-title"
        className="container-site pb-16 pt-6"
      >
        <div className="sheen-panel p-7 sm:p-10">
          <h2
            id="close-title"
            className="font-display text-[1.85rem] leading-tight text-navy sm:text-[2.25rem]"
          >
            Ready to talk it through?
          </h2>
          <p className="mt-3 text-lg">
            <OfferLine label="First appointment" />
          </p>
          <div className="mt-6">
            <BookingButton />
          </div>
          <AfterTapNote className="mt-4 max-w-[60ch]" />
        </div>
      </section>
    </>
  );
}
