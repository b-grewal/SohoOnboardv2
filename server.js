const express = require('express');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const ImageModule = require('docxtemplater-image-module-free');
const JSZip = require('jszip');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const app = express();
const PORT = process.env.PORT || 3000;
const TEMPLATE_DIR = path.join(__dirname, 'templates');
const WR2_PDF_TEMPLATE = path.join(TEMPLATE_DIR, 'WR-2 - Excluded License Agreement 2.0 (app).pdf');

app.use(express.json({ limit: '80mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const BLANK_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';

const TEMPLATE_FILES = [
  ['WR-1 Initial Needs Assessment', 'WR-1 - Initial Needs Assessment.docx'],
  ['WR-2 Excluded Licence Agreement', 'WR-2 - Excluded License Agreement 2.0.docx'],
  ['WR-3 Fire Safety Induction', 'WR-3 - Fire Safety Induction.docx'],
  ['WR-4 Housing Benefit Authorisation', 'WR-4 - Housing Benefit Authorisation Form.docx'],
  ['WR-5 Missing Person Form', 'WR-5 - Missing Person Form.docx'],
  ['WR-6 Nil Income Form', 'WR-6 - Nil Income Form.docx'],
  ['WR-7 Weekly Service Charge', 'WR-7 - Your Weekly Service Charge.docx'],
  ['WR-22 ID Checklist', 'WR-22 - ID Checklist.docx']
];

function safeName(value) {
  return String(value || 'resident').replace(/[^a-z0-9\-_ ]/gi, '').trim().replace(/\s+/g, '-').toLowerCase();
}
function folderName(value) {
  return String(value || 'Resident').replace(/[^a-z0-9\-_ ]/gi, '').trim().replace(/\s+/g, '_') || 'Resident';
}
function ukDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-GB');
}
function ukDateTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'});
}
function ynTick(value, target) {
  const v = String(value || '').toLowerCase();
  return v === target ? '☑' : '☐';
}
function yesNo(value) { return value ? 'Yes' : 'No'; }
function imgData(value) { return value || BLANK_PNG; }
function stripDataUrl(dataUrl) { return String(dataUrl || BLANK_PNG).replace(/^data:image\/(png|jpeg|jpg);base64,/, ''); }
function dataUrlMime(dataUrl) {
  const m = String(dataUrl || '').match(/^data:image\/(png|jpeg|jpg);base64,/);
  return m ? m[1].toLowerCase() : 'png';
}
async function embedDataUrlImage(pdfDoc, dataUrl) {
  const raw = Buffer.from(stripDataUrl(dataUrl), 'base64');
  const mime = dataUrlMime(dataUrl);
  if (mime === 'jpeg' || mime === 'jpg') return pdfDoc.embedJpg(raw);
  return pdfDoc.embedPng(raw);
}
function drawText(page, text, x, y, opts = {}) {
  if (!text) return;
  page.drawText(String(text), {
    x, y,
    size: opts.size || 10,
    font: opts.font,
    color: opts.color || rgb(0, 0, 0),
    maxWidth: opts.maxWidth || undefined,
    lineHeight: opts.lineHeight || 12
  });
}
async function renderWR2Pdf(data) {
  const pdfBytes = fs.readFileSync(WR2_PDF_TEMPLATE);
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const pages = pdfDoc.getPages();
  const p1 = pages[0];
  const p9 = pages[8];

  // Page 1 fixed overlay fields. Coordinates are fixed against the uploaded PDF template.
  drawText(p1, data.resident_full_name, 185, 582, { font, size: 10, maxWidth: 320 });
  drawText(p1, data.room_number, 185, 536, { font, size: 10, maxWidth: 320 });
  drawText(p1, data.property_address, 185, 491, { font, size: 10, maxWidth: 320 });
  drawText(p1, data.postcode, 185, 446, { font, size: 10, maxWidth: 320 });
  drawText(p1, data.dob, 185, 405, { font, size: 10, maxWidth: 320 });
  drawText(p1, data.ni_number, 185, 364, { font, size: 10, maxWidth: 320 });
  drawText(p1, data.move_in_date, 197, 274, { font, size: 10, maxWidth: 320 });

  // Signature page fixed overlay fields.
  const today = data.today_date || '';
  drawText(p9, data.resident_full_name, 207, 615, { font, size: 10, maxWidth: 165 });
  drawText(p9, today, 415, 615, { font, size: 10, maxWidth: 90 });
  drawText(p9, today, 415, 577, { font, size: 10, maxWidth: 90 });
  drawText(p9, data.support_worker_name, 207, 532, { font, size: 10, maxWidth: 165 });
  drawText(p9, today, 415, 532, { font, size: 10, maxWidth: 90 });
  drawText(p9, today, 415, 480, { font, size: 10, maxWidth: 90 });

  // Subtle timestamp evidence under signature areas.
  drawText(p9, data.resident_signature_WR2_timestamp ? `Signed ${data.resident_signature_WR2_timestamp}` : '', 195, 548, { font, size: 6, maxWidth: 160 });
  drawText(p9, data.staff_signature_timestamp ? `Signed ${data.staff_signature_timestamp}` : '', 195, 450, { font, size: 6, maxWidth: 160 });

  try {
    const resSig = await embedDataUrlImage(pdfDoc, data.resident_signature_WR2);
    p9.drawImage(resSig, { x: 195, y: 555, width: 120, height: 38 });
  } catch (_) {}
  try {
    const staffSig = await embedDataUrlImage(pdfDoc, data.support_worker_signature);
    p9.drawImage(staffSig, { x: 195, y: 455, width: 120, height: 38 });
  } catch (_) {}

  // Mark filled areas lightly in bold by drawing over existing values only; document layout remains fixed.
  drawText(p1, '', 0, 0, { font: bold });
  return Buffer.from(await pdfDoc.save());
}

function moneyNumber(value, fallback) {
  const n = Number(String(value || '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
function money(n) { return `£${Number(n || 0).toFixed(2)}`; }
function tryConvertToPdf(docxBuffer, basename) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bg-docx-'));
  const inFile = path.join(tmp, `${basename}.docx`);
  const outFile = path.join(tmp, `${basename}.pdf`);
  fs.writeFileSync(inFile, docxBuffer);
  const candidates = ['soffice', 'libreoffice'];
  for (const bin of candidates) {
    try {
      execFileSync(bin, ['--headless', '--convert-to', 'pdf', '--outdir', tmp, inFile], { stdio: 'ignore', timeout: 30000 });
      if (fs.existsSync(outFile)) return fs.readFileSync(outFile);
    } catch (_) {}
  }
  return null;
}
function flattenWR1(wr1) {
  const out = {};
  Object.entries(wr1 || {}).forEach(([k, v]) => {
    out[`wr1_${k}`] = Array.isArray(v) ? v.join(', ') : (v || '');
    if (v === 'yes' || v === 'no') {
      out[`wr1_${k}_yes`] = ynTick(v, 'yes');
      out[`wr1_${k}_no`] = ynTick(v, 'no');
    }
  });
  return out;
}
function buildTemplateData(payload) {
  const d = payload.data || {};
  const wr1 = payload.wr1 || {};
  const user = payload.user || {};
  const ids = payload.ids || {};
  const missing = payload.missing || {};
  const sigTimes = payload.signature_times || {};
  const residentSigs = payload.resident_signatures || {};
  const fullName = `${d.fname || ''} ${d.sname || ''}`.trim();
  const today = new Date().toLocaleDateString('en-GB');
  const serviceCharge = moneyNumber(d.weekly_service_charge, 22);
  const eightWeeks = serviceCharge * 8;
  const discussThreshold = moneyNumber(d.service_charge_discuss_threshold, 180);
  const staffRole = user.docRole || 'Support Worker';
  const wr3Sig = imgData(residentSigs['WR-3 Fire Safety Induction']);

  return {
    title: wr1.title || '',
    first_name: d.fname || '',
    surname: d.sname || '',
    resident_full_name: fullName,
    dob: ukDate(d.dob),
    ni_number: d.ni || '',
    phone: d.phone || '',
    email: d.email || '',
    gender: wr1.gender || d.gender || '',
    property_address: d.address || '',
    postcode: d.postcode || '',
    room_number: d.room || '',
    move_in_date: ukDate(d.movein),
    previous_address: wr1.prev_address || d.previous_address || '',
    previous_landlord: d.previous_landlord || '',
    previous_housing_provider: d.previous_housing_provider || '',
    missing_height: missing.height || '',
    missing_shoe_size: missing.shoe || '',
    missing_eye_colour: missing.eye || '',
    missing_clothing_size: missing.clothing || '',
    missing_ethnicity: missing.ethnicity || wr1.ethnic_origin_other || wr1.ethnic_origin || '',
    missing_build: missing.build || '',
    missing_distinguishing_marks: missing.marks || '',
    missing_likely_destinations: missing.destinations || '',

    support_worker_name: user.name || '',
    support_worker_role: staffRole,
    support_worker_signature: imgData(payload.staff_signature),
    profile_photo: imgData(payload.profile_photo),
    today_date: today,
    staff_signature_timestamp: ukDateTime(payload.staff_signature_time),
    resident_signature_WR1_timestamp: ukDateTime(sigTimes['WR-1 Initial Needs Assessment']),
    resident_signature_WR2_timestamp: ukDateTime(sigTimes['WR-2 Excluded Licence Agreement']),
    resident_signature_WR3_timestamp: ukDateTime(sigTimes['WR-3 Fire Safety Induction']),
    resident_signature_WR4_timestamp: ukDateTime(sigTimes['WR-4 Housing Benefit Authorisation']),
    resident_signature_WR5_timestamp: ukDateTime(sigTimes['WR-5 Missing Person Form']),
    resident_signature_WR6_timestamp: ukDateTime(sigTimes['WR-6 Nil Income Form']),
    resident_signature_WR7_timestamp: ukDateTime(sigTimes['WR-7 Weekly Service Charge']),

    resident_signature_WR1: imgData(residentSigs['WR-1 Initial Needs Assessment']),
    resident_signature_WR2: imgData(residentSigs['WR-2 Excluded Licence Agreement']),
    resident_signature_WR3: wr3Sig,
    resident_signature_WR3_1: wr3Sig,
    resident_signature_WR3_2: wr3Sig,
    resident_signature_WR3_3: wr3Sig,
    resident_signature_WR3_4: wr3Sig,
    resident_signature_WR3_5: wr3Sig,
    resident_signature_WR3_6: wr3Sig,
    resident_signature_WR3_7: wr3Sig,
    resident_signature_WR3_8: wr3Sig,
    resident_signature_WR3_9: wr3Sig,
    resident_signature_WR3_10: wr3Sig,
    resident_signature_WR4: imgData(residentSigs['WR-4 Housing Benefit Authorisation']),
    resident_signature_WR5: imgData(residentSigs['WR-5 Missing Person Form']),
    resident_signature_WR6: imgData(residentSigs['WR-6 Nil Income Form']),
    resident_signature_WR7: imgData(residentSigs['WR-7 Weekly Service Charge']),

    core_rent: d.core_rent || '£285.90',
    eligible_service_charge: d.eligible_service_charge || '',
    total_hb_charge: d.total_hb_charge || '£285.90',
    weekly_service_charge: money(serviceCharge),
    service_charge_8_weeks: money(eightWeeks),
    service_charge_discuss_threshold: money(discussThreshold),
    nil_income_from_date: ukDate(d.nil_income_from_date),
    nil_income_to_date: ukDate(d.nil_income_to_date),
    nil_income_support_details: d.nil_income_support_details || '',
    savings_value: d.savings_value || '',
    nil_income_additional_info: d.nil_income_additional_info || '',

    homeless_reason: wr1.homeless_reason || d.homeless_reason || '',
    family_support_details: wr1.family_support_details || '',
    emergency_contact_name: wr1.emergency_contact_name || d.emergency || '',
    emergency_contact_phone: wr1.emergency_contact_phone || '',
    emergency_contact_relationship: wr1.emergency_contact_relationship || '',
    substance_use_details: wr1.substance_use_details || '',
    drug_alcohol_worker_details: wr1.drug_alcohol_worker_details || '',
    physical_health_conditions: wr1.physical_health_conditions || '',
    mental_health_conditions: wr1.mental_health_conditions || '',
    gp_details: wr1.gp_details || '',
    medication: wr1.medication || '',
    benefits_details: wr1.benefits_details || d.benefits_details || '',
    other_income_details: wr1.other_income_details || d.other_income_details || '',
    debts_details: wr1.debts_details || d.debts_details || '',
    identified_risks_details: wr1.identified_risks_details || '',

    passport: yesNo(ids.id0),
    licence: yesNo(ids.id2),
    income: yesNo(ids.id3),
    uc: yesNo(ids.id5),
    ni: yesNo(ids.id4),
    photo: yesNo(ids.id7),
    utility: yesNo(ids.id6),
    birth_cert: yesNo(ids.id8),
    bank_card: yesNo(ids.id9),
    ...flattenWR1(wr1)
  };
}
function renderDocx(templatePath, data) {
  const content = fs.readFileSync(templatePath, 'binary');
  const zip = new PizZip(content);
  const imageModule = new ImageModule({
    centered: false,
    getImage: (tagValue) => Buffer.from(stripDataUrl(tagValue), 'base64'),
    getSize: (img, tagValue, tagName) => {
      if (tagName && tagName.includes('profile_photo')) return [95, 95];
      if (tagName && tagName.includes('WR3')) return [80, 28];
      return [130, 45];
    }
  });
  const doc = new Docxtemplater(zip, { modules: [imageModule], paragraphLoop: true, linebreaks: true, nullGetter: () => '' });
  doc.render(data);
  return doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}
app.get('/health', (req, res) => res.json({ ok: true }));
app.post('/api/generate', async (req, res) => {
  try {
    const payload = req.body || {};
    const data = buildTemplateData(payload);
    const residentFolder = folderName(data.resident_full_name);
    const residentSlug = safeName(data.resident_full_name);
    const outZip = new JSZip();
    const folder = outZip.folder(residentFolder);
    for (const [label, filename] of TEMPLATE_FILES) {
      const base = `${safeName(label)}-${residentSlug}`;
      if (label === 'WR-2 Excluded Licence Agreement') {
        const wr2pdf = await renderWR2Pdf(data);
        folder.file(`${base}.pdf`, wr2pdf);
        continue;
      }
      const templatePath = path.join(TEMPLATE_DIR, filename);
      const docx = renderDocx(templatePath, data);
      const pdf = tryConvertToPdf(docx, base);
      if (pdf) folder.file(`${base}.pdf`, pdf);
      else folder.file(`${base}.docx`, docx);
    }
    if (payload.profile_photo) {
      const ext = String(payload.profile_photo).startsWith('data:image/jpeg') ? 'jpg' : 'png';
      folder.file(`profile-photo.${ext}`, Buffer.from(stripDataUrl(payload.profile_photo), 'base64'));
    }
    folder.file('intake-data.json', JSON.stringify(payload, null, 2));
    const zipBuffer = await outZip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${residentSlug}-windrush-pack.zip"`);
    res.send(zipBuffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate Windrush pack', details: err.message });
  }
});
app.listen(PORT, () => console.log(`BG Housing Windrush intake app running on port ${PORT}`));
