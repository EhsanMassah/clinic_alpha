# Staff roles

Defined in `server/platform/permissions.ts`. The server checks them on every request. A snapshot test (`tests/unit/permissions.test.ts`) fails if the matrix in code changes. Whoever updates the snapshot must update this page in the same commit.

A person can hold several roles. Zeinab, for example, could be **owner + clinician**. Being the owner does **not** give access to clinical reasoning; only the clinician role does.

| Capability | Owner | Clinician | Administrator | Finance |
|---|:-:|:-:|:-:|:-:|
| Add staff, change roles, deactivate (`staff.manage`) | ✓ | | | |
| Read the audit log (`audit.read`) | ✓ | | | |
| Change services, prices, policies, booking rules (`settings.manage`) | ✓ | | | |
| Edit hours, leave, blocked time (`availability.manage`) | ✓ | ✓ | ✓ | |
| See requests, administrative details only (`requests.read`) | ✓ | ✓ | ✓ | |
| Assign and follow up requests (`requests.assign`) | ✓ | | ✓ | |
| Record a suitability decision (`requests.review`) | | ✓ | | |
| Read clinical review notes (`clinical.read`) | | ✓ | | |
| Send a booking invitation for an approved request (`invitations.issue`) | | ✓ | ✓ | |
| See calendar and appointments (`appointments.read`) | ✓ | ✓ | ✓ | |
| Book, move, cancel, mark appointments (`appointments.manage`) | ✓ | | ✓ | |
| See patient contact details and visits (`patients.read`) | ✓ | ✓ | ✓ | |
| See payments, refunds, reconciliation (`payments.read`) | ✓ | | | ✓ |
| Issue refunds (`payments.refund`) | | | | ✓ |
| Delivery history, resends, bounces (`communications.manage`) | ✓ | | ✓ | |
| Activity and finance reports (`reports.read`) | ✓ | | | ✓ |
| Download exports (`exports.run`) | ✓ | | | ✓ |

## Rules that sit on top of the matrix

- Every staff account needs an authenticator app (TOTP) before any capability applies.
- Deactivated accounts can't sign in, and their sessions end immediately.
- The last active owner can't be demoted or deactivated.
- Refused access is written to the audit log with the capability that was missing.
- Owners don't hold `payments.refund` by default. Give an owner the finance role if they should refund. This keeps refunds a deliberate, separate permission.
- Planned for later milestones: assignment checks, so a clinician sees only requests assigned to them or unassigned ones. This waits until there is more than one practitioner.
