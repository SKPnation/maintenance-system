/* eslint-disable require-jsdoc, max-len */

"use strict";

// Preventive maintenance plans (PB-37). Pure: no Firestore.

const {HttpsError} = require("firebase-functions/v2/https");

const UNITS = ["days", "weeks", "months", "years"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function invalid(message) {
  return new HttpsError("invalid-argument", message);
}

function validDate(value) {
  return typeof value === "string" && DATE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

// Adds an interval to a YYYY-MM-DD date. Month/year steps keep the day of
// month where possible (Jan 31 + 1 month = Feb 28/29).
function addInterval(dateStr, value, unit) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (unit === "days" || unit === "weeks") {
    d.setUTCDate(d.getUTCDate() + value * (unit === "weeks" ? 7 : 1));
    return d.toISOString().slice(0, 10);
  }
  const months = value * (unit === "years" ? 12 : 1);
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

function subtractDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

// After a work order is created, move to the next due date. Occurrences that
// were missed are skipped, so an overdue plan creates one catch-up job, not many.
function nextDueAfter(plan, today) {
  let next = addInterval(plan.nextDue, plan.intervalValue, plan.intervalUnit);
  let guard = 0;
  while (next <= today && guard < 1000) {
    next = addInterval(next, plan.intervalValue, plan.intervalUnit);
    guard += 1;
  }
  return next;
}

// The day the work order should be created: the due date minus the lead time.
function createOn(plan) {
  return subtractDays(plan.nextDue, plan.leadDays || 0);
}

function todayIn(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone, year: "numeric", month: "2-digit", day: "2-digit"}).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function text(value, label, {required = false, max = 200} = {}) {
  if (value == null || value === "") {
    if (required) throw invalid(`Enter ${label}.`);
    return "";
  }
  if (typeof value !== "string") throw invalid(`Invalid ${label}.`);
  const trimmed = value.trim();
  if (required && !trimmed) throw invalid(`Enter ${label}.`);
  if (trimmed.length > max) throw invalid(`${label[0].toUpperCase()}${label.slice(1)} is limited to ${max} characters.`);
  return trimmed;
}

function validatePlanFields(input) {
  if (!input || typeof input !== "object") throw invalid("Plan details are required.");

  const intervalValue = Number(input.intervalValue);
  if (!Number.isInteger(intervalValue) || intervalValue < 1 || intervalValue > 365) throw invalid("Repeat every 1–365 days, weeks, months or years.");
  if (!UNITS.includes(input.intervalUnit)) throw invalid(`Repeat unit must be one of: ${UNITS.join(", ")}.`);

  if (!validDate(input.nextDue)) throw invalid("Enter a valid next due date.");

  const leadDays = input.leadDays === undefined || input.leadDays === "" ? 7 : Number(input.leadDays);
  if (!Number.isInteger(leadDays) || leadDays < 0 || leadDays > 90) throw invalid("Create the work order 0–90 days before it's due.");

  let durationHours = null;
  if (input.durationHours !== undefined && input.durationHours !== null && input.durationHours !== "") {
    durationHours = Number(input.durationHours);
    if (!Number.isFinite(durationHours) || durationHours <= 0 || durationHours > 24) throw invalid("Estimated hours must be between 0 and 24.");
  }

  if (input.active !== undefined && typeof input.active !== "boolean") throw invalid("Active must be true or false.");

  return {
    title: text(input.title, "a plan title", {required: true, max: 120}),
    description: text(input.description, "a description", {max: 1000}),
    intervalValue,
    intervalUnit: input.intervalUnit,
    nextDue: input.nextDue,
    leadDays,
    durationHours,
    active: input.active !== false,
  };
}

function describeInterval(value, unit) {
  return value === 1 ? `Every ${unit.slice(0, -1)}` : `Every ${value} ${unit}`;
}

module.exports = {UNITS, addInterval, createOn, describeInterval, nextDueAfter, todayIn, validDate, validatePlanFields};
