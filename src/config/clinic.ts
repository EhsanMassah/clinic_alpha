/**
 * Single source of facts about Clinic Alpha.
 *
 * Every fact the site states about the provider, clinician, fees, booking or policies lives
 * here, with its verification status. Pages, metadata, structured data, emails and the
 * release check all read from this file, so a fact is changed in one place.
 *
 * status
 * - 'verified'  confirmed by the owner (record who and when in `source`). Shown everywhere.
 * - 'draft'     a value taken from the old site or proposed wording. Shown only in preview
 *               builds, visibly marked. Never shown in production.
 * - 'missing'   no value yet. Preview builds show a marked gap; production hides it.
 *
 * essential: production release is blocked until the fact is verified
 * (`npm run release-check`, also run by `npm run build` on Vercel production).
 *
 * To verify a fact: set `value`, set `status: 'verified'`, and fill `source` with who
 * confirmed it and the date, e.g. 'Owner email, 12 Dec 2026'.
 *
 * This file must stay free of runtime imports: build scripts load it with esbuild.
 */

export type FactStatus = 'verified' | 'draft' | 'missing'
export type Campaign = 'consultation-ads' | 'report-ads'

export type Fact<T> = {
  value: T | null
  status: FactStatus
  /** Production release fails until verified. */
  essential: boolean
  /** Plain-language label used in preview markers and the owner checklist. */
  label: string
  /** What to ask the clinic. */
  ask: string
  /** Where the answer appears on the site. */
  usedIn: string
  /** What the site does while it is unverified. */
  fallback: string
  /** Campaigns that must be held until this is verified. */
  blocks: Campaign[]
  source?: string
  /** What the owner has said so far about a fact that is still open (shown in the missing-information sheet). */
  ownerAnswer?: string
}

const missing = <T>(f: Omit<Fact<T>, 'value' | 'status'>): Fact<T> => ({ value: null, status: 'missing', ...f })
const draft = <T>(value: T, f: Omit<Fact<T>, 'value' | 'status'>): Fact<T> => ({ value, status: 'draft', ...f })
const verified = <T>(value: T, source: string, f: Omit<Fact<T>, 'value' | 'status' | 'source'>): Fact<T> => ({
  value,
  status: 'verified',
  source,
  ...f,
})

export type Appointment = {
  /** Price in whole pounds. */
  priceGbp: Fact<number>
  durationMinutes: Fact<number>
  format: Fact<string>
  inclusions: Fact<string[]>
  extras: Fact<string[]>
}

export type BookingMode = 'request' | 'direct'

export type FaqItem = { question: string; answer: Fact<string> }

export const CLINIC = {
  provider: {
    tradingName: verified('Clinic Alpha', 'Existing brand, wordmark and domain clinicalpha.co.uk', {
      essential: true,
      label: 'Trading name',
      ask: 'Confirm the trading name patients see.',
      usedIn: 'Header, footer, titles, emails',
      fallback: 'n/a',
      blocks: [],
    }),
    legalEntity: missing<string>({
      essential: true,
      label: 'Legal entity delivering care',
      ask: 'Which legal entity (company name and number, or sole trader name) delivers and is responsible for care?',
      usedIn: 'Footer, privacy notice, booking terms, complaints, Organization structured data',
      fallback: 'Footer shows trading name only; release blocked',
      blocks: ['consultation-ads', 'report-ads'],
    }),
    address: missing<string>({
      essential: true,
      label: 'Business or correspondence address',
      ask: 'What address should appear for correspondence and complaints? Is any care delivered in person, and where?',
      usedIn: 'Footer, privacy notice, complaints page',
      fallback: 'Hidden; release blocked',
      blocks: ['consultation-ads', 'report-ads'],
    }),
    adminEmail: verified("zeinab@clinicalpha.co.uk", "Owner email update, 7 Dec 2026", {
      essential: true,
      label: 'Administrative email address',
      ask: 'Which monitored inbox handles appointment and general enquiries, and who is responsible for it?',
      usedIn: 'Contact page, footer, privacy notice, error and confirmation states',
      fallback: 'Contact form only; release blocked',
      blocks: ['consultation-ads', 'report-ads'],
    }),
    phone: verified("+44 7774 705901", "Owner answers sheet, 7 Dec 2026", {
      essential: false,
      label: 'Telephone number',
      ask: 'Is there a phone number patients can call for administrative help? Hours?',
      usedIn: 'Contact page, footer',
      fallback: 'Hidden',
      blocks: [],
    }),
    whatsapp: verified('447774705901', 'Owner instruction, 7 Dec 2026: WhatsApp is an additional contact method, not the booking route', {
      essential: false,
      label: 'WhatsApp number (administrative only)',
      ask: 'Confirm the number is current, who monitors it and when.',
      usedIn: 'Booking page and contact page, as an additional route, with a warning not to send health details',
      fallback: 'Hidden',
      blocks: [],
    }),
    openingHours: verified("9am to 6pm, 7 days a week", "Owner answers sheet, 7 Dec 2026", {
      essential: false,
      label: 'Administrative hours',
      ask: 'When are messages read and replied to (days and times)?',
      usedIn: 'Contact page, booking confirmation',
      fallback: 'Hidden',
      blocks: [],
    }),
    serviceArea: verified("Online video appointments for adults aged 18 and over in the UK and the UAE", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'Service area and eligibility',
      ask: 'Which countries or regions do you accept patients from? Any age or other eligibility rules? Is anything in person in London?',
      usedIn: 'Homepage label, consultation page, booking terms, metadata',
      fallback: 'Preview shows a draft; release blocked',
      blocks: ['consultation-ads'],
    }),
    regulatoryStatus: missing<string>({
      essential: true,
      label: 'Provider registration status (e.g. CQC)',
      ask: 'Has the owner (with advice) assessed whether the service must register with CQC in England, and what is the outcome? Indemnity in place?',
      usedIn: 'Footer, About page',
      fallback: 'Nothing stated; release blocked',
      blocks: ['consultation-ads', 'report-ads'],
      ownerAnswer: "CQC registration fee about £5,000 (no decision yet on whether registration is required)",
    }),
  },

  clinician: {
    name: verified("Mrs Zeinab Kalabi", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'Clinician name',
      ask: "Preferred name exactly as patients should see it. It must match the GPhC register entry (the sheet also gives \"Zeinab Kalabizadeh\").",
      usedIn: 'Homepage opening, About, consultation page, report follow-up, article bylines, Person structured data',
      fallback: 'Preview shows "[Clinician name]"; release blocked',
      blocks: ['consultation-ads', 'report-ads'],
    }),
    role: verified("Pharmacist prescriber", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'Exact professional role',
      ask: 'Exact professional title (e.g. "Pharmacist independent prescriber"). Do not infer from logos.',
      usedIn: 'Everywhere the name appears',
      fallback: 'Preview shows "[Professional role]"; release blocked',
      blocks: ['consultation-ads', 'report-ads'],
    }),
    registration: verified({ body: 'GPhC', number: '2216936', url: 'https://www.pharmacyregulation.org/registers/pharmacist/2216936' }, "Owner answers sheet, 7 Dec 2026. Register link not checked automatically (the register refuses automated requests): open it once to confirm.", {
      essential: true,
      label: 'Professional registration (body, number, public register link)',
      ask: 'Regulator, registration number and the public register URL that shows it.',
      usedIn: 'Near every offer, About page, footer',
      fallback: 'Hidden; release blocked',
      blocks: ['consultation-ads', 'report-ads'],
    }),
    scope: missing<string>({
      essential: true,
      label: 'Scope of practice',
      ask: 'What can the clinician assess, advise on, prescribe or refer for in this service? What is outside scope?',
      usedIn: 'Consultation page, About page, FAQ',
      fallback: 'Hidden; release blocked',
      blocks: ['consultation-ads'],
      ownerAnswer: "A scope of practice protocol needs to be written",
    }),
    training: draft(["British Menopause Society (BMS) menopause specialist certificate"], {
      essential: false,
      label: 'Relevant training and memberships',
      ask: 'Relevant menopause training, with dates. Memberships stated exactly as the body allows.',
      usedIn: 'About page',
      fallback: 'Hidden',
      blocks: [],
      source: "Owner answers sheet, 7 Dec 2026: \"BMS menopause specialist certificate\". Confirm the exact certificate title and date as BMS allows it to be stated.",
    }),
    languages: verified(["English"], "Owner answers sheet, 7 Dec 2026", {
      essential: false,
      label: 'Languages',
      ask: 'Languages consultations can be held in.',
      usedIn: 'About page, consultation page',
      fallback: 'Hidden',
      blocks: [],
    }),
    bio: missing<string[]>({
      essential: true,
      label: 'Approved biography',
      ask: 'Short biography in the clinician’s own words: experience, approach, why the clinic was founded.',
      usedIn: 'About page',
      fallback: 'Preview shows marked placeholder; release blocked',
      blocks: ['consultation-ads'],
    }),
    firstPerson: missing<string>({
      essential: false,
      label: 'Two or three first-person sentences',
      ask: 'What would the clinician like a new patient to know about the first conversation?',
      usedIn: 'Homepage "Meet your clinician", consultation page',
      fallback: 'Hidden',
      blocks: [],
    }),
    portrait: missing<{ src: string; alt: string; width: number; height: number }>({
      essential: false,
      label: 'Licensed portrait photograph',
      ask: 'A real, recent photo of the clinician with written permission for web and advertising use.',
      usedIn: 'Homepage opening, About, consultation page',
      fallback: 'Text-first identity panel; never a stock or generated person',
      blocks: [],
    }),
  },

  appointments: {
    initial: {
      priceGbp: verified(195, "Owner answers sheet, 7 Dec 2026", {
        essential: true,
        label: 'First consultation price',
        ask: 'Exact price of the first consultation. Fixed or variable?',
        usedIn: 'Homepage opening, fees, consultation page, booking, structured data',
        fallback: 'Preview shows "£[fee]"; release blocked',
        blocks: ['consultation-ads', 'report-ads'],
      }),
      durationMinutes: verified(45, "Owner answers sheet, 7 Dec 2026", {
        essential: true,
        label: 'First consultation length',
        ask: 'The old site said 45 minutes. Is that still right?',
        usedIn: 'Homepage, fees, consultation page, booking',
        fallback: 'Preview shows draft 45; release blocked',
        blocks: ['consultation-ads'],
      }),
      format: verified("Online video", "Owner answers sheet, 7 Dec 2026", {
        essential: true,
        label: 'First consultation format',
        ask: 'Video, phone, in person? Which video platform?',
        usedIn: 'Homepage, fees, consultation page, booking',
        fallback: 'Preview shows draft; release blocked',
        blocks: ['consultation-ads'],
      }),
      inclusions: verified(["Time to go through your symptoms, history and questions", "Discussion of options and an agreed plan", "A written summary after the appointment, sent to you by email"], "Owner answers sheet, 7 Dec 2026", {
        essential: true,
        label: 'What the first consultation includes',
        ask: 'Confirm exactly what is included (written plan? GP letter? any follow-up messages?).',
        usedIn: 'Fees, consultation page',
        fallback: 'Preview shows draft list; release blocked',
        blocks: ['consultation-ads'],
      }),
      extras: verified(["Blood tests: recommended only if needed, at extra cost", "Prescriptions: no charge for writing a prescription, if one is appropriate", "Medicines: paid to the pharmacy that supplies them, so the cost depends on the pharmacy", "Referral to other professionals when needed"], "Owner answers sheet, 7 Dec 2026", {
        essential: true,
        label: 'Predictable extra costs',
        ask: 'Blood tests, prescriptions, medicines, letters: available? included? separately charged (how much)? outside scope?',
        usedIn: 'Fees, consultation page',
        fallback: 'Preview shows a marked gap; release blocked',
        blocks: ['consultation-ads'],
      }),
    } as Appointment,
    followUp: {
      priceGbp: verified(165, "Owner answers sheet, 7 Dec 2026", {
        essential: true,
        label: 'Follow-up appointment price',
        ask: 'Exact price of a follow-up (review) appointment.',
        usedIn: 'Fees, consultation page, example total',
        fallback: 'Preview shows "£[fee]"; release blocked',
        blocks: ['consultation-ads'],
      }),
      durationMinutes: verified(20, "Owner answers sheet, 7 Dec 2026", {
        essential: true,
        label: 'Follow-up length',
        ask: 'How long is a follow-up?',
        usedIn: 'Fees, consultation page',
        fallback: 'Preview shows a marked gap; release blocked',
        blocks: ['consultation-ads'],
      }),
      format: verified("Online video or telephone", "Owner answers sheet, 7 Dec 2026", {
        essential: false,
        label: 'Follow-up format',
        ask: 'Video, phone?',
        usedIn: 'Fees',
        fallback: 'Hidden',
        blocks: [],
      }),
      inclusions: verified(["A review of your symptoms", "A review of your treatment"], "Owner answers sheet, 7 Dec 2026", {
        essential: false,
        label: 'What a follow-up includes',
        ask: 'What happens at a review?',
        usedIn: 'Fees',
        fallback: 'Hidden',
        blocks: [],
      }),
      extras: verified(["No extra cost, unless a blood test is needed"], "Owner answers sheet, 7 Dec 2026", {
        essential: false,
        label: 'Follow-up extras',
        ask: 'Any extra costs specific to follow-ups?',
        usedIn: 'Fees',
        fallback: 'Hidden',
        blocks: [],
      }),
    } as Appointment,
    introCall: verified({ minutes: 15, priceGbp: 0, purpose: 'administrative' as const, required: false }, "Owner answers sheet, 7 Dec 2026: optional 15-minute call for people unsure whether the service is right for them", {
      essential: false,
      label: 'Free introductory call',
      ask: 'Does the free 15-minute call still exist? Is it administrative or clinical, optional or required?',
      usedIn: 'Fees, consultation page (as a distinct option)',
      fallback: 'Not offered on the site',
      blocks: [],
    }),
    programme: missing<string>({
      essential: false,
      label: 'Three-month programme',
      ask: 'Is a programme still offered? Is it optional? Price and terms?',
      usedIn: 'Fees',
      fallback: 'Not offered on the site; fees page says one appointment can be booked on its own only once confirmed',
      blocks: [],
      ownerAnswer: "An optional programme is offered (price and terms not given yet)",
    }),
    singleAppointmentAllowed: verified(true, "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'Can patients book one appointment without a programme?',
      ask: 'Yes or no.',
      usedIn: 'Fees, FAQ',
      fallback: 'Preview shows a marked gap; release blocked',
      blocks: ['consultation-ads'],
    }),
    continuity: verified("Follow-up appointments are with the same clinician you saw at your first consultation.", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'Who handles follow-up',
      ask: 'Will patients see the same clinician at follow-up? Who covers absence?',
      usedIn: 'Homepage, consultation page, how it works',
      fallback: 'Preview shows a marked gap; release blocked',
      blocks: ['consultation-ads'],
    }),
    paymentTiming: verified("After we’ve checked the service is right for you, we email you a payment link, followed by your booking confirmation.", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'When payment is taken',
      ask: 'When and how is payment taken (at booking, after suitability check, after the appointment)?',
      usedIn: 'Under every booking button, booking page, booking terms',
      fallback: 'Preview shows a marked gap; release blocked',
      blocks: ['consultation-ads'],
    }),
    cancellation: verified("Give at least 24 hours’ notice to cancel or reschedule for a full refund. Missed appointments are not refunded.", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'Cancellation and rescheduling terms',
      ask: 'Notice period, refunds, rescheduling, no-shows.',
      usedIn: 'Booking page, booking terms, FAQ',
      fallback: 'Preview shows a marked gap; release blocked',
      blocks: ['consultation-ads'],
    }),
    unsuitableOutcome: verified("We send you short, personal guidance with other options and support, and refund anything you have paid.", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'What happens if the service is unsuitable',
      ask: 'If the suitability check says no, what does the person get (signposting, refund)?',
      usedIn: 'Consultation page, how it works, booking page',
      fallback: 'Preview shows a marked gap; release blocked',
      blocks: ['consultation-ads'],
    }),
    afterConsultation: verified("Within 48 hours you receive a detailed written summary and plan, including any recommended treatment and blood tests. With your consent, we send it to your GP too.", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'How the plan arrives and GP communication',
      ask: 'What do patients receive after the appointment and when? Do you write to the GP (with consent)?',
      usedIn: 'How it works, consultation page',
      fallback: 'Preview shows a marked gap; release blocked',
      blocks: ['consultation-ads'],
    }),
  },

  booking: {
    mode: verified<BookingMode>('direct', 'Owner instruction, 7 Dec 2026: book online through the Pabau scheduler', {
      essential: true,
      label: 'Booking mode',
      ask: 'Is a suitability check required before booking (request mode), or can people book directly in an approved scheduler?',
      usedIn: 'Every appointment button label and the /book page',
      fallback: 'Request mode',
      blocks: ['consultation-ads'],
    }),
    /**
     * Pabau online booking for the menopause category. Tracking and consent parameters from the
     * copied link (_gl, consent_state) are deliberately left out: the clinic must not pre-grant
     * cookie consent or pass analytics identifiers on a patient's behalf.
     */
    schedulerUrl: verified(
      'https://booking.pabau.com/the-surrey-park-clinic/online-bookings/f0af1253-3b14-400a-8b98-44e3ef8b6f7b/service?category=129972',
      'Owner instruction, 7 Dec 2026',
      {
        essential: false,
        label: 'Approved scheduler link (direct mode only)',
        ask: 'URL of the approved scheduler appointment type, if direct booking is allowed.',
        usedIn: '/book in direct mode',
        fallback: 'Request form',
        blocks: [],
      }
    ),
    schedulerName: verified('Pabau', 'Booking link supplied by the owner, 7 Dec 2026', {
      essential: false,
      label: 'Booking system name',
      ask: 'n/a',
      usedIn: 'Booking page, privacy notice, patient information',
      fallback: 'n/a',
      blocks: [],
    }),
    eligibility: verified(["are 18 or over", "live in the UK or the UAE", "can join a video call from somewhere private", "don’t need urgent or emergency care"], "Owner answers sheet, 7 Dec 2026 (age and countries); the last two points restate the online format and urgent-care signposting", {
      essential: true,
      label: 'Eligibility checks before booking',
      ask: 'Confirm who can book online (age, where they live, anything that means they should not book, e.g. pregnancy or symptoms that need urgent care). Does the Pabau booking form ask its own screening questions?',
      usedIn: '/book (stated beside the booking button; nothing to tick), patient information',
      fallback: 'Preview shows these drafts; release blocked',
      blocks: ['consultation-ads'],
    }),
    /**
     * Availability line on the consultation page. The owner asked for it on 7 Dec 2026.
     * It must stay true: set status to 'missing' (or value to null) whenever the scheduler has no
     * appointments in the current week.
     */
    availabilityMessage: verified('Appointments available this week. Don’t wait to get started.', 'Owner instruction, 7 Dec 2026', {
      essential: false,
      label: 'Availability message',
      ask: 'Is it still true that the scheduler shows appointments this week?',
      usedIn: 'Consultation page, next to the booking button',
      fallback: 'Hidden',
      blocks: [],
    }),
    responseTime: verified("within 1 working day", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'Response time for requests',
      ask: 'How quickly will someone reply to an appointment request (e.g. "within 2 working days")?',
      usedIn: 'Booking page, confirmation, how it works',
      fallback: 'Preview shows a marked gap; release blocked',
      blocks: ['consultation-ads'],
    }),
    responsiblePerson: verified("Clinical screening: Zeinab Kalabizadeh. Administration: the admin team.", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'Person responsible for the request inbox',
      ask: 'Who receives and replies to requests, and who covers absence?',
      usedIn: 'Operating guide (not shown publicly)',
      fallback: 'Release blocked',
      blocks: ['consultation-ads'],
    }),
    timeZone: verified('UK time (Europe/London)', 'UK service', {
      essential: false,
      label: 'Time zone',
      ask: 'n/a',
      usedIn: 'Booking page',
      fallback: 'n/a',
      blocks: [],
    }),
  },

  policies: {
    privacyContact: missing<string>({
      essential: true,
      label: 'Privacy contact and controller',
      ask: 'Who is the data controller and how do people contact them about their data? ICO registration number?',
      usedIn: 'Privacy notice, questionnaire notice, footer',
      fallback: 'Draft privacy page marked for review; release blocked',
      blocks: ['consultation-ads', 'report-ads'],
    }),
    emailProviderRetention: missing<string>({
      essential: true,
      label: 'Email provider retention of sent reports',
      ask: 'How long does the Resend account keep sent email content and logs? Can it be shortened? Processor agreement signed?',
      usedIn: 'Questionnaire privacy notice, privacy page',
      fallback: 'Notice says retention is being confirmed; release blocked',
      blocks: ['report-ads'],
      ownerAnswer: "Unknown",
    }),
    requestRetention: verified("Appointment requests and contact messages are kept for 1 month, then deleted by our admin team.", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'Retention of appointment requests and contact messages',
      ask: 'How long are appointment requests and contact messages kept (inbox and Redis), and who deletes them?',
      usedIn: 'Privacy page, booking and contact forms',
      fallback: 'Release blocked',
      blocks: ['consultation-ads'],
    }),
    replyMonitoring: verified("If you reply to a report email, our admin team reads it and passes it to the right clinician. Replies are not monitored for urgent medical issues.", "Owner answers sheet, 7 Dec 2026", {
      essential: true,
      label: 'Are replies to report emails read?',
      ask: 'If someone replies to their report email, does anyone read it? (Set REPORT_REPLY_TO accordingly.)',
      usedIn: 'Questionnaire notice, report email footer',
      fallback: 'Notice says replies are not monitored for clinical issues; release blocked',
      blocks: ['report-ads'],
    }),
    bookingSystemPrivacy: missing<string>({
      essential: true,
      label: 'Who controls the data people enter in the booking system',
      ask: 'The booking link is on the Pabau account of "The Surrey Park Clinic". Who is the controller of the booking data (Clinic Alpha or The Surrey Park Clinic), is a data processing agreement in place with Pabau, and how long are booking records kept?',
      usedIn: 'Privacy notice, patient information, booking page',
      fallback: 'Bracketed note in the privacy notice; release blocked',
      blocks: ['consultation-ads'],
    }),
    /** Used only when native booking (BOOKING_ENGINE=native) replaces Pabau. */
    nativeBookingRecords: missing<string>({
      essential: false,
      label: 'Online booking records: hosting and retention',
      ask: 'Bookings made on clinicalpha.co.uk are stored in Clinic Alpha’s own database. Which provider and region host it (proposal: London), is the data processing agreement accepted, and how long are booking records kept after the appointment (and for unsuccessful or cancelled bookings)?',
      usedIn: 'Privacy notice and patient information, in native booking mode',
      fallback: 'Marked gap in preview; must be confirmed before native booking goes live',
      blocks: ['consultation-ads'],
    }),
    clinicalRecords: missing<string>({
      essential: true,
      label: 'Clinical records: where they are kept and for how long',
      ask: 'Which system holds consultation notes and plans, who can see them, and the retention period?',
      usedIn: 'Privacy notice, patient information',
      fallback: 'Bracketed note; release blocked',
      blocks: ['consultation-ads'],
    }),
    complaints: draft("Please make your complaint in writing, by email to zeinab@clinicalpha.co.uk or by post. It will be handled under our complaints procedure, including timescales.", {
      essential: true,
      label: 'Complaints process',
      ask: 'How to complain, who handles it, timescales, and the independent body to escalate to.',
      usedIn: 'Complaints page, footer',
      fallback: 'Draft page marked for review; release blocked',
      blocks: ['consultation-ads', 'report-ads'],
      source: "Owner answers sheet, 7 Dec 2026: \"in writing via email or post, timeline as per complaints SOP\". Needs the SOP timescales, postal address and independent escalation body.",
    }),
    policiesApproved: missing<boolean>({
      essential: true,
      label: 'Policy pages approved',
      ask: 'Privacy, cookies, complaints, booking terms and accessibility statements reviewed and approved.',
      usedIn: 'Policy pages',
      fallback: 'Pages show "draft for review" in preview; release blocked',
      blocks: ['consultation-ads', 'report-ads'],
      ownerAnswer: "SOPs need to be written for privacy, cookies, complaints, booking terms and accessibility",
    }),
  },

  clinical: {
    urgentSignpostingApproved: draft(true, {
      essential: true,
      label: 'Urgent-care and escalation wording approved by a clinician',
      ask: 'A clinician to approve the urgent-help wording in the questionnaire, report, footer and booking pages.',
      usedIn: 'Questionnaire, report, footer, booking',
      fallback: 'Current NHS-aligned wording shown, marked as pending clinical review in preview; release blocked',
      blocks: ['consultation-ads', 'report-ads'],
      source: "Owner answers sheet, 7 Dec 2026 names Zeinab Kalabi as the approving clinician. Record her approval (and date) to verify.",
    }),
    questionnaireApproved: missing<boolean>({
      essential: true,
      label: 'Questionnaire, scoring fixtures and sample report approved by a clinician',
      ask: 'A clinician to review questions, MRS scoring against fixtures (tests/fixtures), the sample report and limitations text.',
      usedIn: 'Questionnaire and report',
      fallback: 'Report shows self-reported answers and MRS item scores only; release blocked for report ads',
      blocks: ['report-ads'],
      ownerAnswer: "Question asked: what is the MRS?",
    }),
    mrsPermission: missing<string>({
      essential: true,
      label: 'Menopause Rating Scale version and permission',
      ask: 'Confirm the MRS version used and that the licence/permission allows use on a commercial website with this attribution.',
      usedIn: 'Questionnaire and report attribution',
      fallback: 'Attribution shown; release blocked for report ads',
      blocks: ['report-ads'],
    }),
    /** Interpretive outputs remain off until a clinician approves the rules. */
    showSeverityBands: false,
    showDiscussionPoints: false,
    showCycleStage: false,
    serviceScopeApproved: missing<boolean>({
      essential: true,
      label: 'Topics list and service descriptions approved',
      ask: 'A clinician to approve "What you can discuss" and all service descriptions.',
      usedIn: 'Homepage, consultation page',
      fallback: 'Preview shows marked draft; release blocked',
      blocks: ['consultation-ads'],
    }),
  },

  assessment: {
    estimatedMinutes: verified(5, "Owner answers sheet, 7 Dec 2026", {
      essential: false,
      label: 'Questionnaire completion time',
      ask: 'Time five volunteers completing it on a phone, then confirm the figure.',
      usedIn: 'Questionnaire intro, homepage report panel',
      fallback: 'Hidden in production until tested',
      blocks: [],
    }),
  },

  /** Practical FAQs. Unapproved answers are hidden in production. */
  faqs: [
    {
      question: 'Can I book if I’m not sure whether this is perimenopause?',
      answer: verified(
        'Yes. Many people come because something has changed and they are not sure why. The first appointment is time to talk it through, including other possible causes.',
        'Owner answers sheet, 7 Dec 2026',
        { essential: false, label: 'FAQ: unsure if perimenopause', ask: 'Approve or edit.', usedIn: 'Consultation page FAQ', fallback: 'Hidden', blocks: [] }
      ),
    },
    {
      question: 'Do I need a referral from my GP?',
      answer: verified('No. You don’t need a referral to book a consultation.', 'Owner answers sheet, 7 Dec 2026', { essential: false, label: 'FAQ: referral', ask: 'Is a referral needed? Do you need GP details?', usedIn: 'Consultation page FAQ', fallback: 'Hidden', blocks: [] }),
    },
    {
      question: 'Do I need blood test results beforehand?',
      answer: verified(
        'No. Before your appointment, we ask you to complete a pre-consultation questionnaire. If blood tests would help, your clinician will recommend them.',
        'Owner answers sheet, 7 Dec 2026: "pre-consultation questionnaire"; blood tests are recommended if needed',
        { essential: false, label: 'FAQ: tests beforehand', ask: 'What should people bring or have done first?', usedIn: 'Consultation page FAQ', fallback: 'Hidden', blocks: [] }
      ),
    },
    {
      question: 'Can I discuss care I already have, such as HRT from my GP?',
      answer: missing<string>({ essential: false, label: 'FAQ: existing care', ask: 'Approve an answer.', usedIn: 'Consultation page FAQ', fallback: 'Hidden', blocks: [] }),
    },
    {
      question: 'Who will I see at follow-up?',
      answer: draft('The same clinician you saw at your first consultation.', { essential: false, label: 'FAQ: continuity', ask: 'Approve this answer (written from the continuity answer).', usedIn: 'Consultation page FAQ', fallback: 'Hidden', blocks: [], source: 'Drafted from the owner answer on continuity' }),
    },
    {
      question: 'Can I reschedule?',
      answer: draft('Yes. Give at least 24 hours’ notice to reschedule or cancel for a full refund. Missed appointments are not refunded.', { essential: false, label: 'FAQ: rescheduling', ask: 'Approve this answer (written from the cancellation terms).', usedIn: 'Consultation page FAQ', fallback: 'Hidden', blocks: [], source: 'Drafted from the owner answer on cancellation' }),
    },
  ] as FaqItem[],

  /**
   * Neutral campaign codes the booking form may record (e.g. 'A01'). Empty until the owner
   * approves first-party measurement. Anything else in the URL is stripped.
   */
  campaignCodes: [] as string[],

  features: {
    /** GA4 measurement ID. Loaded only after consent, never on sensitive routes. Off at launch. */
    analyticsId: null as string | null,
    /** Requires a working unsubscribe process before it can be turned on. */
    marketingEmail: false,
  },
}

export type Clinic = typeof CLINIC
