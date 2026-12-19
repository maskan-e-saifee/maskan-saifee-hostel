/**
 * BULK UPDATE STUDENTS — Maskan e Saifee
 * Updates: DOB, Email, WhatsApp for each student
 */

const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');

// ═══════════════════════════════════════════════════════
//  CHANGE THIS TO YOUR CSV FILE PATH (forward slashes!)
// ═══════════════════════════════════════════════════════
const CSV_PATH = "C:/Users/Modi's Laptop/Downloads/updated file.csv";

// ═══════════════════════════════════════════════════════
//  SUPABASE CREDENTIALS
// ═══════════════════════════════════════════════════════
const SUPABASE_URL = "https://zrqhybxuebdahwvadqxd.supabase.co";
const SUPABASE_SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpycWh5Ynh1ZWJkYWh3dmFkcXhkIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NzE4MDE0OSwiZXhwIjoyMTEyNzU2MTQ5fQ.Gz2Rn58GYBxlLGHuqZLxSeokiI3thOFXZ8RM6xD66D4";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// ═══════════════════════════════════════════════════════
//  CSV PARSER (handles quoted cells with commas)
// ═══════════════════════════════════════════════════════
function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

// ═══════════════════════════════════════════════════════
//  DATE NORMALIZER
// ═══════════════════════════════════════════════════════
function normalizeDate(input) {
  if (!input) return null;
  const s = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // DD/MM/YYYY or DD-MM-YYYY
  let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    const [_, dd, mm, yyyy] = m;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }

  // YYYY/MM/DD
  m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (m) {
    const [_, yyyy, mm, dd] = m;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }

  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

// ═══════════════════════════════════════════════════════
//  MAIN
// ═══════════════════════════════════════════════════════
async function main() {
  console.log('══════════════════════════════════════════════');
  console.log('  📊  BULK UPDATE — Maskan e Saifee');
  console.log('══════════════════════════════════════════════\n');

  if (!fs.existsSync(CSV_PATH)) {
    console.error(`❌ CSV file not found: ${CSV_PATH}`);
    process.exit(1);
  }

  const content = fs.readFileSync(CSV_PATH, 'utf-8');
  const lines = content.split(/\r?\n/).filter(l => l.trim());

  if (lines.length < 2) {
    console.error('❌ CSV has no data rows');
    process.exit(1);
  }

  // Parse headers
  const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase());
  const itsIdx = headers.findIndex(h => h.includes('its'));
  const dobIdx = headers.findIndex(h => h.includes('dob') || h.includes('birth'));
  const emailIdx = headers.findIndex(h => h.includes('email') || h.includes('mail'));
  const waIdx = headers.findIndex(h => h.includes('whatsapp') || h.includes('whats') || h.includes('mobile'));

  console.log('🔍 Detected columns:');
  console.log(`   ITS:      ${itsIdx >= 0 ? '✅ ' + headers[itsIdx] : '❌ NOT FOUND'}`);
  console.log(`   DOB:      ${dobIdx >= 0 ? '✅ ' + headers[dobIdx] : '❌ NOT FOUND'}`);
  console.log(`   Email:    ${emailIdx >= 0 ? '✅ ' + headers[emailIdx] : '⏭️  NOT FOUND (will skip)'}`);
  console.log(`   WhatsApp: ${waIdx >= 0 ? '✅ ' + headers[waIdx] : '⏭️  NOT FOUND (will skip)'}`);
  console.log('');

  if (itsIdx === -1) {
    console.error('❌ ITS column not found — cannot proceed');
    process.exit(1);
  }

  // Parse rows
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    const its = cols[itsIdx]?.trim();
    if (!its) continue;

    rows.push({
      its,
      dob: dobIdx >= 0 ? normalizeDate(cols[dobIdx]) : null,
      rawDob: dobIdx >= 0 ? cols[dobIdx] : '',
      email: emailIdx >= 0 ? (cols[emailIdx]?.trim() || null) : null,
      whatsapp: waIdx >= 0 ? (cols[waIdx]?.trim() || null) : null,
    });
  }

  console.log(`📄 Loaded ${rows.length} rows from CSV\n`);

  // Load active students
  const { data: students, error: studentsErr } = await supabase
    .from('students')
    .select('id, its_no, full_name')
    .eq('status', 'active');

  if (studentsErr) {
    console.error('❌ Could not load students:', studentsErr.message);
    process.exit(1);
  }

  console.log(`👥 Loaded ${students.length} active student(s)\n`);

  let updated = 0;
  let skipped = 0;
  let failed = 0;
  const issues = [];

  for (let i = 0; i < rows.length; i++) {
    const { its, dob, rawDob, email, whatsapp } = rows[i];

    const student = students.find(s => s.its_no === its);
    if (!student) {
      issues.push({ its, reason: 'ITS not found in active students' });
      skipped++;
      continue;
    }

    const updates = {};
    if (dobIdx >= 0) {
      if (dob) {
        updates.date_of_birth = dob;
      } else if (rawDob && rawDob.trim()) {
        issues.push({ its, reason: `Invalid DOB format: "${rawDob}"` });
      }
    }
    if (emailIdx >= 0 && email) updates.email = email;
    if (waIdx >= 0 && whatsapp) updates.whatsapp = whatsapp;

    if (Object.keys(updates).length === 0) {
      skipped++;
      continue;
    }

    const { error: updateErr } = await supabase
      .from('students')
      .update(updates)
      .eq('id', student.id);

    if (updateErr) {
      issues.push({ its, reason: updateErr.message });
      failed++;
      continue;
    }

    updated++;
    const parts = [];
    if (updates.date_of_birth) parts.push(`DOB:${updates.date_of_birth}`);
    if (updates.email) parts.push(`✉️`);
    if (updates.whatsapp) parts.push(`📱`);
    console.log(`✅ [${i + 1}/${rows.length}] ${student.full_name} (${its}) — ${parts.join(' | ')}`);
  }

  console.log('\n══════════════════════════════════════════════');
  console.log('  📊  SUMMARY');
  console.log('══════════════════════════════════════════════');
  console.log(`   ✅ Updated:     ${updated}`);
  console.log(`   ⏭️  Skipped:     ${skipped}`);
  console.log(`   ❌ Failed:      ${failed}`);
  console.log('══════════════════════════════════════════════\n');

  if (issues.length > 0) {
    console.log('⚠️  ISSUES:');
    issues.forEach(x => console.log(`   • ITS ${x.its} — ${x.reason}`));
    console.log('');
  }

  console.log('Done! Refresh your website to see the updates.\n');
}

main().catch(err => {
  console.error('💥 Fatal error:', err);
  process.exit(1);
});