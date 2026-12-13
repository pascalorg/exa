# Keep moved calendar occurrences in the right week

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A repeating meeting moved from Friday to Thursday can reappear twice after import.

## Method

Preserve the original iCalendar file. Use a calendar-aware reader to retain the series UID, recurrence rules, exceptions, time-zone definitions and overrides. [RFC 5545 section 3.8.4.4](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.8.4.4) identifies an overridden occurrence by its original scheduled start.

Join an exception on UID and RECURRENCE-ID. Keep the replacement start as a separate value. Preserve date-only events as dates.

## Verification

Preview a four-Friday series with week two moved to Thursday and week three excluded. Expect three events, one on Thursday and none on either displaced Friday. Compare the next occurrence across a daylight-saving transition.

## Limits

A finite preview cannot prove an unbounded recurrence. Disable invitations and notifications in any separately approved test calendar.
