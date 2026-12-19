/**
 * BULK PHOTO UPLOAD SCRIPT — Maskan e Saifee
 * Usage: node bulk-upload-photos.js
 * Filenames must start with ITS No. (e.g., 30928899.jpg)
 */

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

// ═══════════════════════════════════════════════════════
//  CHANGE THIS TO YOUR PHOTOS FOLDER PATH
// ═══════════════════════════════════════════════════════
const PHOTOS_FOLDER = "C:/Users/Modi's Laptop/Downloads/OneDrive_2026-12-19/Profile Images";

// ═══════════════════════════════════════════════════════
//  SUPABASE CREDENTIALS
// ═══════════════════════════════════════════════════════
const SUPABASE_URL = "https://zrqhybxuebdahwvadqxd.supabase.co";
const SUPABASE_SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpycWh5Ynh1ZWJkYWh3dmFkcXhkIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NzE4MDE0OSwiZXhwIjoyMTEyNzU2MTQ5fQ.Gz2Rn58GYBxlLGHuqZLxSeokiI3thOFXZ8RM6xD66D4";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const ALLOWED_EXT = ['.jpg', '.jpeg', '.png', '.webp'];

async function main() {
  console.log('══════════════════════════════════════════════');
  console.log('  📸  BULK PHOTO UPLOAD — Maskan e Saifee');
  console.log('══════════════════════════════════════════════\n');

  if (!fs.existsSync(PHOTOS_FOLDER)) {
    console.error(`❌ Photos folder not found: ${PHOTOS_FOLDER}`);
    process.exit(1);
  }

  const files = fs.readdirSync(PHOTOS_FOLDER).filter(f => {
    const ext = path.extname(f).toLowerCase();
    return ALLOWED_EXT.includes(ext);
  });

  console.log(`📁 Found ${files.length} image(s) in folder\n`);

  if (files.length === 0) {
    console.error('❌ No image files found');
    process.exit(1);
  }

  const { data: students, error: studentsErr } = await supabase
    .from('students')
    .select('id, its_no, full_name, photo_url')
    .eq('status', 'active');

  if (studentsErr) {
    console.error('❌ Could not load students:', studentsErr.message);
    process.exit(1);
  }

  console.log(`👥 Loaded ${students.length} active student(s)\n`);

  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  const unmatchedFiles = [];
  const failedFiles = [];

  for (let i = 0; i < files.length; i++) {
    const fileName = files[i];
    const filePath = path.join(PHOTOS_FOLDER, fileName);
    const ext = path.extname(fileName).toLowerCase();

    const match = fileName.match(/^(\d+)/);
    if (!match) {
      unmatchedFiles.push({ file: fileName, reason: 'No ITS No at start of filename' });
      skipped++;
      continue;
    }
    const itsNo = match[1];

    const student = students.find(s => s.its_no === itsNo);
    if (!student) {
      unmatchedFiles.push({ file: fileName, its_no: itsNo, reason: 'ITS not found in active students' });
      skipped++;
      continue;
    }

    const fileBuffer = fs.readFileSync(filePath);
    const storageName = `${itsNo}-${Date.now()}${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from('student-photos')
      .upload(storageName, fileBuffer, {
        contentType: ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg',
        upsert: false,
      });

    if (uploadErr) {
      failedFiles.push({ file: fileName, its_no: itsNo, error: uploadErr.message });
      failed++;
      continue;
    }

    const { data: urlData } = supabase.storage
      .from('student-photos')
      .getPublicUrl(storageName);
    const photoUrl = urlData.publicUrl;

    const { error: updateErr } = await supabase
      .from('students')
      .update({ photo_url: photoUrl })
      .eq('id', student.id);

    if (updateErr) {
      failedFiles.push({ file: fileName, its_no: itsNo, error: updateErr.message });
      failed++;
      continue;
    }

    uploaded++;
    console.log(`✅ [${i + 1}/${files.length}] ${student.full_name} (${itsNo}) — uploaded`);
  }

  console.log('\n══════════════════════════════════════════════');
  console.log('  📊  SUMMARY');
  console.log('══════════════════════════════════════════════');
  console.log(`   ✅ Uploaded:      ${uploaded}`);
  console.log(`   ⏭️  Skipped:      ${skipped}`);
  console.log(`   ❌ Failed:        ${failed}`);
  console.log('══════════════════════════════════════════════\n');

  if (unmatchedFiles.length > 0) {
    console.log('⚠️  SKIPPED FILES:');
    unmatchedFiles.forEach(f => console.log(`   • ${f.file} — ${f.reason}`));
    console.log('');
  }

  if (failedFiles.length > 0) {
    console.log('❌ FAILED FILES:');
    failedFiles.forEach(f => console.log(`   • ${f.file} (ITS ${f.its_no}) — ${f.error}`));
    console.log('');
  }

  console.log('Done! Refresh your website to see the new photos.\n');
}

main().catch(err => {
  console.error('💥 Fatal error:', err);
  process.exit(1);
});