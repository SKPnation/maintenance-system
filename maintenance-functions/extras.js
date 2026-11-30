/* eslint-disable require-jsdoc, max-len */

"use strict";

// Pure validation for work-order checklists (PB-21), parts (PB-22),
// audit log entries (PB-25) and account settings (PB-34). No Firestore here.

const {HttpsError} = require("firebase-functions/v2/https");

const MAX_CHECKLIST_ITEMS = 30;
const MAX_PARTS_PER_ORDER = 50;

function invalid(message) {
  return new HttpsError("invalid-argument", message);
}

function cleanText(value, label, max) {
  if (typeof value !== "string" || !value.trim()) throw invalid(`Enter ${label}.`);
  const text = value.trim();
  if (text.length > max) throw invalid(`${label[0].toUpperCase()}${label.slice(1)} is limited to ${max} characters.`);
  return text;
}

function randomId() {
  return Math.random().toString(36).slice(2, 10);
}

// Manager-authored steps. Items keep their done state when their id is kept.
function validateChecklist(items, existing = []) {
  if (!Array.isArray(items)) throw invalid("Checklist items are required.");
  if (items.length > MAX_CHECKLIST_ITEMS) throw invalid(`A checklist can have up to ${MAX_CHECKLIST_ITEMS} steps.`);

  const previous = new Map((Array.isArray(existing) ? existing : []).map((item) => [item.id, item]));
  const seen = new Set();

  return items.map((item) => {
    const text = cleanText(item && item.text, "a checklist step", 200);
    let id = typeof item.id === "string" && previous.has(item.id) ? item.id : randomId();
    while (seen.has(id)) id = randomId();
    seen.add(id);
    const before = previous.get(id);

    return {
      id,
      text,
      required: item.required !== false,
      done: before ? before.done === true : false,
      doneBy: before ? before.doneBy || "" : "",
      doneByName: before ? before.doneByName || "" : "",
      doneAt: before ? before.doneAt || null : null,
    };
  });
}

function incompleteRequiredSteps(checklist) {
  return (Array.isArray(checklist) ? checklist : []).filter((item) => item.required && !item.done);
}

function stockNumber(value, label) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1000000) throw invalid(`${label} must be 0 or more.`);
  if (Math.round(number * 100) !== number * 100) throw invalid(`${label} can have at most 2 decimal places.`);
  return number;
}

// quantityOnHand null means stock isn't tracked for this part (PB-36).
function validatePart(input) {
  if (!input || typeof input !== "object") throw invalid("Part details are required.");
  const unit = typeof input.unit === "string" && input.unit.trim() ? input.unit.trim().slice(0, 20) : "each";
  const partNumber = typeof input.partNumber === "string" ? input.partNumber.trim().slice(0, 60) : "";
  if (input.active !== undefined && typeof input.active !== "boolean") throw invalid("Active must be true or false.");

  return {
    name: cleanText(input.name, "a part name", 120),
    partNumber,
    unit,
    description: typeof input.description === "string" ? input.description.trim().slice(0, 300) : "",
    active: input.active !== false,
    quantityOnHand: stockNumber(input.quantityOnHand, "Quantity on hand"),
    reorderLevel: stockNumber(input.reorderLevel, "Reorder level"),
    storageLocation: typeof input.storageLocation === "string" ? input.storageLocation.trim().slice(0, 120) : "",
  };
}

function validateQuantity(value) {
  const quantity = Number(value);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10000) throw invalid("Enter a quantity greater than 0.");
  if (Math.round(quantity * 100) !== quantity * 100) throw invalid("Quantity can have at most 2 decimal places.");
  return quantity;
}

// Audit entries keep a few readable values, never passwords or long text.
const AUDIT_FIELDS = ["status", "name", "role", "active", "trade", "category", "priority", "technicianId", "tag", "email", "type", "quantity", "done", "assetId"];

const AUDIT_LABELS = {
  createUser: "Created user",
  updateUser: "Updated user",
  saveBuilding: "Saved building",
  deleteBuilding: "Deleted building",
  saveRoom: "Saved room",
  deleteRoom: "Deleted room",
  importPriorityLevels: "Saved priority levels",
  savePriorityLevel: "Saved priority level",
  deletePriorityLevel: "Deleted priority level",
  importTrades: "Saved trades",
  saveTrade: "Saved trade",
  importRouting: "Saved routing rules",
  saveCategory: "Saved category",
  createAsset: "Created asset",
  updateAsset: "Updated asset",
  saveSupportSettings: "Updated support contact",
  saveSystemSettings: "Updated system settings",
  savePart: "Saved part",
  saveMaintenancePlan: "Saved maintenance plan",
  generatePlanWorkOrder: "Created preventive work order",
  submitRequest: "Submitted request",
  updateRequest: "Corrected request",
  rejectRequest: "Rejected request",
  approveRequest: "Approved request",
  assignTechnician: "Assigned technician",
  scheduleWorkOrder: "Scheduled work order",
  linkWorkOrderAsset: "Linked asset",
  saveChecklist: "Updated checklist",
  setChecklistItem: "Checked off step",
  addWorkOrderPart: "Recorded part used",
  removeWorkOrderPart: "Removed part used",
  updateWorkOrderStatus: "Changed work order status",
  addWorkOrderNote: "Added note",
  updateMyProfile: "Updated own profile",
};

function auditTarget(action, payload, result) {
  const p = payload || {};
  const r = result || {};
  if (["submitRequest", "updateRequest", "rejectRequest"].includes(action)) return {type: "request", id: String(r.id || p.requestId || p.id || "")};
  if (action === "approveRequest") return {type: "workOrder", id: String(r.id || ""), requestId: String(p.requestId || "")};
  if (["createUser", "updateUser"].includes(action)) return {type: "user", id: String(r.uid || p.uid || "")};
  if (action === "updateMyProfile") return {type: "user", id: ""};
  if (["createAsset", "updateAsset"].includes(action)) return {type: "asset", id: String(r.id || p.id || "")};
  if (["saveBuilding", "deleteBuilding"].includes(action)) return {type: "building", id: String(r.id || p.id || "")};
  if (["saveRoom", "deleteRoom"].includes(action)) return {type: "room", id: String(r.id || p.id || "")};
  if (["savePriorityLevel", "deletePriorityLevel", "importPriorityLevels"].includes(action)) return {type: "priority", id: String(r.id || p.id || "")};
  if (["saveTrade", "importTrades"].includes(action)) return {type: "trade", id: String(r.id || p.id || "")};
  if (["saveCategory", "importRouting"].includes(action)) return {type: "category", id: String(r.id || p.id || "")};
  if (action === "savePart") return {type: "part", id: String(r.id || p.id || "")};
  if (action === "saveMaintenancePlan") return {type: "plan", id: String(r.id || p.id || "")};
  if (action === "generatePlanWorkOrder") return {type: "workOrder", id: String(r.workOrderId || ""), planId: String(p.id || "")};
  if (["saveSupportSettings", "saveSystemSettings"].includes(action)) return {type: "settings", id: action === "saveSupportSettings" ? "support" : "system"};
  return {type: "workOrder", id: String(p.id || r.id || "")};
}

function auditDetails(payload) {
  const details = {};
  for (const key of AUDIT_FIELDS) {
    const value = payload && payload[key];
    if (typeof value === "boolean" || typeof value === "number") details[key] = value;
    else if (typeof value === "string" && value.length <= 120) details[key] = value;
  }
  return details;
}

function validateProfile(input) {
  if (!input || typeof input !== "object") throw invalid("Profile details are required.");
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  if (phone && (phone.length > 30 || !/^[+()\d\s.-]+$/.test(phone))) throw invalid("Enter a valid phone number.");

  return {
    name: cleanText(input.name, "your name", 100),
    phone,
  };
}

function validateSystemSettings(input) {
  if (!input || typeof input !== "object") throw invalid("Settings are required.");
  const hours = Number(input.defaultDurationHours);
  if (!Number.isFinite(hours) || hours < 0.5 || hours > 24) throw invalid("Default duration must be between 0.5 and 24 hours.");
  if (Math.round(hours * 2) !== hours * 2) throw invalid("Default duration must be in half hours.");

  return {
    organizationName: typeof input.organizationName === "string" ? input.organizationName.trim().slice(0, 100) : "",
    requireChecklist: input.requireChecklist !== false,
    defaultDurationHours: hours,
  };
}

module.exports = {
  AUDIT_LABELS,
  MAX_PARTS_PER_ORDER,
  auditDetails,
  auditTarget,
  incompleteRequiredSteps,
  validateChecklist,
  validatePart,
  validateProfile,
  validateQuantity,
  validateSystemSettings,
};
