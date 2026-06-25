const healthAdvicePattern = /(diagnose|diagnosis|what disease|treat my|what medicine should i take|symptom|fever|pain in|headache|infection advice)/i;
const amharicHealthAdvicePattern = /(ምን በሽታ|በሽታ ምልክት|መድሀኒት ምን እውሰድ|ሕክምና ምክር|እንዴት ልታከም)/i;

const hasAny = (text, patterns) => patterns.some((p) => p.test(text));

const mixedPatterns = {
  medicineSearch: [
    /medhanit|medicine|dawa|drug/i,
    /ፈልግ|አሳይ|near me|አቅራቢያ|ቅርብ/i,
  ],
  reserve: [
    /reserve|book medicine|rezerv|ያዝ|መያዝ|አስቀምጥ/i,
  ],
  appointment: [
    /appointment|book doctor|schedule|ቀጠሮ|ዶክተር/i,
  ],
  prescriptions: [
    /prescription|rx|ትእዛዝ ወረቀት|መድሀኒት ዝርዝር/i,
  ],
  inventory: [
    /inventory|stock|እቃ|ስቶክ/i,
  ],
  lowStock: [
    /low stock|ቀርቦታል|ዝቅተኛ እቃ|እቃ አነስ/i,
  ],
  expiring: [
    /expiring|expiry|expire|ጊዜ ያለፈ|ሊያልፍ/i,
  ],
};

const normalizeMessage = (message) => String(message || '').trim();

const extractReservationRef = (message) => {
  const match = message.match(/#?((?:RSV|R)-[A-Z0-9-]+)/i);
  return match ? match[1].toUpperCase() : null;
};

const extractMedicineAndCount = (message) => {
  const reserveMatch = message.match(/reserve\s+(\d+)\s+([a-z0-9\-\s]+)/i);
  if (!reserveMatch) return { quantity: null, medicine: null };
  return {
    quantity: parseInt(reserveMatch[1], 10),
    medicine: reserveMatch[2].trim(),
  };
};

const extractDoctorAppointment = (message) => {
  const hasBook = /book|appointment|schedule/i.test(message);
  if (!hasBook) return null;

  const dateMatch = message.match(/(\d{4}-\d{2}-\d{2}|tomorrow|today)/i);
  const timeMatch = message.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  const doctorIdMatch = message.match(/doctor\s+([0-9a-f-]{36})/i);

  return {
    doctorId: doctorIdMatch ? doctorIdMatch[1] : null,
    dateHint: dateMatch ? dateMatch[1].toLowerCase() : null,
    hour: timeMatch ? parseInt(timeMatch[1], 10) : null,
    minute: timeMatch && timeMatch[2] ? parseInt(timeMatch[2], 10) : 0,
    meridiem: timeMatch && timeMatch[3] ? timeMatch[3].toLowerCase() : null,
  };
};

const extractInventoryAdd = (message) => {
  const match = message.match(
    /add\s+(\d+)\s+([a-z0-9\-\s]+)\s+batch\s+([a-z0-9\-]+)\s+exp\s+(\d{4}-\d{2}-\d{2})\s+price\s+([0-9]+(?:\.[0-9]+)?)/i
  );

  if (!match) return null;

  return {
    quantity: parseInt(match[1], 10),
    medicine: match[2].trim(),
    batch: match[3].trim(),
    expirationDate: match[4],
    unitPrice: parseFloat(match[5]),
  };
};

const extractInventoryUpdate = (message) => {
  const match = message.match(
    /update\s+inventory\s+([0-9a-f-]{36}|[a-z0-9\-\s]+)\s+(?:qty|quantity)\s+(\d+)\s+(?:price\s+([0-9]+(?:\.[0-9]+)?))?/i
  );

  if (!match) return null;

  return {
    inventoryRef: match[1].trim(),
    quantity: parseInt(match[2], 10),
    unitPrice: match[3] ? parseFloat(match[3]) : null,
  };
};

const extractPrescriptionDraft = (message) => {
  const match = message.match(/create\s+prescription\s+for\s+patient\s+([^:]+):\s*(.+)$/i);
  if (!match) return null;
  return {
    patientQuery: match[1].trim(),
    rawInstruction: match[2].trim(),
  };
};

const extractConsultationNote = (message) => {
  const match = message.match(/consultation\s+note(?:\s+for\s+appointment\s+([0-9a-f-]{36}))?\s*:\s*(.+)$/i);
  if (!match) return null;
  return {
    appointmentId: match[1] || null,
    note: match[2].trim(),
  };
};

const extractSlotCreate = (message) => {
  const match = message.match(/create\s+(?:appointment\s+)?slot\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+(\d{1,2}:\d{2})\s*(?:to|-|until)\s*(\d{1,2}:\d{2})/i);
  if (!match) return null;
  return {
    day: match[1].toLowerCase(),
    from: match[2],
    to: match[3],
  };
};

const detectIntent = (rawMessage, role) => {
  const message = normalizeMessage(rawMessage);
  const lc = message.toLowerCase();

  if (!message) return { intent: 'unknown', confidence: 0, entities: {} };

  if (role === 'patient' && (healthAdvicePattern.test(message) || amharicHealthAdvicePattern.test(message))) {
    return { intent: 'safety_health_advice', confidence: 0.95, entities: {} };
  }

  if (role === 'patient' && hasAny(message, mixedPatterns.medicineSearch)) {
    const amMed = (message.match(/(paracetamol|amoxicillin|ibuprofen|metformin|amlodipine|ciprofloxacin|vitamin c|ors|salbutamol|albendazole|መድሀኒት\s+(.+))/i) || [])[0];
    return {
      intent: /near me|አቅራቢያ|ቅርብ/i.test(message) ? 'medicine_search' : 'medicine_search',
      confidence: 0.78,
      entities: { medicine: amMed ? amMed.replace(/^መድሀኒት\s+/i, '').trim() : null },
    };
  }

  if (role === 'patient' && hasAny(message, mixedPatterns.reserve)) {
    return {
      intent: 'reservation_create',
      confidence: 0.8,
      entities: extractMedicineAndCount(message),
    };
  }

  if (role === 'patient' && hasAny(message, mixedPatterns.appointment)) {
    return {
      intent: 'appointment_booking',
      confidence: 0.78,
      entities: extractDoctorAppointment(message) || {},
    };
  }

  if (role === 'patient' && hasAny(message, mixedPatterns.prescriptions)) {
    return { intent: 'prescription_list', confidence: 0.75, entities: {} };
  }

  if (/show\s+my\s+prescriptions|my\s+prescriptions|prescriptions/i.test(lc)) {
    return { intent: 'prescription_list', confidence: 0.9, entities: {} };
  }

  if (/appointment\s+history|my\s+appointments|show\s+appointments/i.test(lc)) {
    return { intent: 'appointment_history', confidence: 0.88, entities: {} };
  }

  if (/find\s+.*near\s+me|nearest\s+pharmacy|nearby\s+pharmacy|guide\s+me\s+to\s+nearest/i.test(lc)) {
    const med = message.match(/find\s+(.+?)\s+near\s+me/i);
    return {
      intent: med ? 'medicine_search' : 'nearest_pharmacy',
      confidence: 0.9,
      entities: { medicine: med ? med[1].trim() : null },
    };
  }

  if (/search\s+medicine|find\s+medicine|find\s+[a-z0-9\-\s]+$/i.test(lc)) {
    const med = message.replace(/^(search|find)\s+(medicine\s+)?/i, '').trim();
    return { intent: 'medicine_search', confidence: 0.82, entities: { medicine: med || null } };
  }

  if (/reserve\s+\d+/i.test(lc)) {
    return {
      intent: 'reservation_create',
      confidence: 0.9,
      entities: extractMedicineAndCount(message),
    };
  }

  const slotCreate = extractSlotCreate(message);
  if (slotCreate) {
    return { intent: 'doctor_slot_create', confidence: 0.95, entities: slotCreate };
  }

  if (/book|appointment|schedule/i.test(lc)) {
    return {
      intent: 'appointment_booking',
      confidence: 0.8,
      entities: extractDoctorAppointment(message) || {},
    };
  }

  if (/explain\s+dosage|explain\s+prescription|what does .* mean/i.test(lc)) {
    return { intent: 'prescription_explain', confidence: 0.85, entities: { text: message } };
  }

  if (/suggest\s+medicine|suggest\s+medicines/i.test(lc)) {
    return { intent: 'medicine_suggest', confidence: 0.8, entities: {} };
  }

  if (/search\s+patient|find\s+patient|patient\s+by\s+(phone|email|name)/i.test(lc)) {
    const q = message.replace(/.*patient\s+(?:by\s+)?/i, '').trim();
    return { intent: 'patient_search', confidence: 0.86, entities: { query: q } };
  }

  if (/show\s+my\s+appointments\s+tomorrow|upcoming\s+appointments|doctor\s+schedule|my\s+schedule/i.test(lc)) {
    return { intent: 'doctor_schedule', confidence: 0.85, entities: {} };
  }

  const draftRx = extractPrescriptionDraft(message);
  if (draftRx) {
    return { intent: 'prescription_draft_create', confidence: 0.95, entities: draftRx };
  }

  const noteDraft = extractConsultationNote(message);
  if (noteDraft) {
    return { intent: 'consultation_note_draft', confidence: 0.95, entities: noteDraft };
  }

  if (/show\s+low\s+stock|low\s+stock/i.test(lc)) {
    return { intent: 'inventory_low_stock', confidence: 0.9, entities: {} };
  }

  if (role === 'pharmacist' && hasAny(message, mixedPatterns.lowStock)) {
    return { intent: 'inventory_low_stock', confidence: 0.82, entities: {} };
  }

  if (/expiring\s+medicines|expiring\s+stock/i.test(lc)) {
    return { intent: 'inventory_expiring', confidence: 0.9, entities: {} };
  }

  if (role === 'pharmacist' && hasAny(message, mixedPatterns.expiring)) {
    return { intent: 'inventory_expiring', confidence: 0.82, entities: {} };
  }

  const addIntent = extractInventoryAdd(message);
  if (addIntent) {
    return { intent: 'inventory_add', confidence: 0.96, entities: addIntent };
  }

  const updateIntent = extractInventoryUpdate(message);
  if (updateIntent) {
    return { intent: 'inventory_update', confidence: 0.9, entities: updateIntent };
  }

  if (/search\s+inventory|find\s+in\s+inventory/i.test(lc)) {
    const q = message.replace(/^(search\s+inventory|find\s+in\s+inventory)\s*/i, '').trim();
    return { intent: 'inventory_search', confidence: 0.83, entities: { query: q } };
  }

  if (role === 'pharmacist' && hasAny(message, mixedPatterns.inventory)) {
    const q = message.replace(/inventory|stock|እቃ|ስቶክ/gi, '').trim();
    return { intent: 'inventory_search', confidence: 0.72, entities: { query: q } };
  }

  const reservationRef = extractReservationRef(message);
  if (/confirm\s+reservation/i.test(lc) && reservationRef) {
    return { intent: 'reservation_confirm', confidence: 0.92, entities: { reservationRef } };
  }
  if (/(mark\s+reservation|set\s+reservation).*(ready|ready\s+for\s+pickup)|ready\s+reservation/i.test(lc) && reservationRef) {
    return { intent: 'reservation_ready', confidence: 0.92, entities: { reservationRef } };
  }
  if (/reject\s+reservation/i.test(lc) && reservationRef) {
    const reason = (message.match(/reason\s+(.+)$/i) || [])[1] || 'Rejected by pharmacy';
    return { intent: 'reservation_reject', confidence: 0.92, entities: { reservationRef, reason: reason.trim() } };
  }
  if (/(mark\s+reservation|complete\s+reservation).*(completed|complete)/i.test(lc) && reservationRef) {
    return { intent: 'reservation_complete', confidence: 0.92, entities: { reservationRef } };
  }

  if (/payment\s+status\s+for\s+reservation/i.test(lc) && reservationRef) {
    return { intent: 'reservation_payment_status', confidence: 0.9, entities: { reservationRef } };
  }

  if (/record\s+manual\s+cash\s+payment|cash\s+payment/i.test(lc) && reservationRef) {
    return { intent: 'manual_cash_payment', confidence: 0.9, entities: { reservationRef } };
  }

  if (/inventory\s+analytics|analytics\s+last\s+\d+\s+days|analytics\s+summary/i.test(lc)) {
    const period = parseInt((message.match(/last\s+(\d+)\s+days/i) || [])[1] || '30', 10);
    return { intent: 'inventory_analytics', confidence: 0.85, entities: { period } };
  }

  return { intent: 'unknown', confidence: 0.2, entities: {} };
};

module.exports = { detectIntent };
