'use client';

import { useEffect, useState, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Cropper, { Area } from 'react-easy-crop';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://zrqhybxuebdahwvadqxd.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpycWh5Ynh1ZWJkYWh3dmFkcXhkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxODAxNDksImV4cCI6MjExMjc1NjE0OX0.ZXpRInE0LDMa76nSDb08Y68p-5le6O0UOrDG3hyCknk";
const supabase = createClient(supabaseUrl, supabaseAnonKey);

type Bed = { id: string; building: string; flat_no: string; room_no: string; bed_no: string; status: string; student_its: string | null; };
type Student = { id: string; its_no: string; full_name: string; laundry_no: number; building: string; room_no: string; bed_no: string; phone: string; parent_name: string; parent_phone: string; city: string; photo_url?: string; date_of_birth?: string; status: string; };
type AppUser = { id: string; username: string; password: string; role: 'admin' | 'user'; };

// ============== HELPERS ==============
function calculateAge(dob?: string): { years: number; months: number; text: string } | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (isNaN(birth.getTime())) return null;
  const today = new Date();
  let years = today.getFullYear() - birth.getFullYear();
  let months = today.getMonth() - birth.getMonth();
  if (today.getDate() < birth.getDate()) months -= 1;
  if (months < 0) { years -= 1; months += 12; }
  const text = years > 0 ? `${years} yr${years > 1 ? 's' : ''}` : `${months} mo`;
  return { years, months, text };
}

function isBirthdayThisMonth(dob?: string): { isThisMonth: boolean; day: number; turningAge: number } {
  if (!dob) return { isThisMonth: false, day: 0, turningAge: 0 };
  const birth = new Date(dob);
  if (isNaN(birth.getTime())) return { isThisMonth: false, day: 0, turningAge: 0 };
  const today = new Date();
  if (birth.getMonth() !== today.getMonth()) return { isThisMonth: false, day: 0, turningAge: 0 };
  const turningAge = today.getFullYear() - birth.getFullYear();
  return { isThisMonth: true, day: birth.getDate(), turningAge };
}

function formatDate(d?: string): string {
  if (!d) return 'N/A';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return 'N/A';
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ============== CROP HELPER ==============
async function getCroppedImg(imageSrc: string, pixelCrop: Area): Promise<File> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = imageSrc;
  });

  const canvas = document.createElement('canvas');
  const size = 400; // Final square size (400x400)
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.drawImage(
    image,
    pixelCrop.x, pixelCrop.y, pixelCrop.width, pixelCrop.height,
    0, 0, size, size
  );

  return new Promise<File>((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(new File([blob], 'cropped.jpg', { type: 'image/jpeg' }));
      }
    }, 'image/jpeg', 0.9);
  });
}

export default function Dashboard() {
  const [currentTab, setCurrentTab] = useState<'dashboard' | 'students' | 'users'>('dashboard');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [beds, setBeds] = useState<Bed[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [studentBuildingFilter, setStudentBuildingFilter] = useState<'ALL' | 'B5' | 'C2' | 'B6'>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ its_no: '', full_name: '', phone: '', parent_name: '', parent_phone: '', city: '', selected_bed: '', date_of_birth: '' });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>('');
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [profileBed, setProfileBed] = useState<Bed | null>(null);
  const [profileStudent, setProfileStudent] = useState<Student | null>(null);
  const [showBirthdays, setShowBirthdays] = useState(true);

  // Crop modal states
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [rawImageUrl, setRawImageUrl] = useState<string>('');

  const [role, setRole] = useState<'public' | 'user' | 'admin'>('public');
  const [username, setUsername] = useState<string>('');
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');

  const [users, setUsers] = useState<AppUser[]>([]);
  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'user' });

  useEffect(() => {
    const savedRole = localStorage.getItem('maskan_role') as 'public' | 'user' | 'admin' | null;
    const savedUser = localStorage.getItem('maskan_username');
    if (savedRole) setRole(savedRole);
    if (savedUser) setUsername(savedUser);
  }, []);

  async function fetchData() {
    const { data: bedsData } = await supabase.from('beds').select('*').order('room_no');
    if (bedsData) setBeds(bedsData);
    const { data: studentsData } = await supabase.from('students').select('*').eq('status', 'active').order('laundry_no', { ascending: false });
    if (studentsData) setStudents(studentsData);
    setLoading(false);
  }

  async function fetchUsers() {
    const { data } = await supabase.from('app_users').select('*').order('username');
    if (data) setUsers(data as AppUser[]);
  }

  useEffect(() => { fetchData(); }, []);
  useEffect(() => { if (role === 'admin') fetchUsers(); }, [role]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    const { data, error } = await supabase
      .from('app_users')
      .select('username, role')
      .eq('username', loginUser.trim().toLowerCase())
      .eq('password', loginPass)
      .single();

    if (error || !data) {
      setLoginError('Invalid username or password.');
      return;
    }

    setRole(data.role);
    setUsername(data.username);
    localStorage.setItem('maskan_role', data.role);
    localStorage.setItem('maskan_username', data.username);
    setIsLoginModalOpen(false);
    setLoginUser(''); setLoginPass('');
  }

  function handleLogout() {
    setRole('public'); setUsername('');
    localStorage.removeItem('maskan_role');
    localStorage.removeItem('maskan_username');
    setProfileBed(null); setProfileStudent(null);
    setCurrentTab('dashboard');
  }

  const canAdd = role === 'admin' || role === 'user';
  const canEdit = role === 'admin';
  const canVacate = role === 'admin';

  function openAddModal() {
    if (!canAdd) return;
    setEditingStudentId(null);
    setFormData({ its_no: '', full_name: '', phone: '', parent_name: '', parent_phone: '', city: '', selected_bed: '', date_of_birth: '' });
    setPhotoFile(null); setPhotoPreviewUrl(''); setExistingPhotoUrl(''); setErrorMsg('');
    setIsModalOpen(true);
  }

  function openEditModal(student: Student) {
    if (!canEdit) return;
    setEditingStudentId(student.id);
    setFormData({
      its_no: student.its_no, full_name: student.full_name, phone: student.phone || '',
      parent_name: student.parent_name || '', parent_phone: student.parent_phone || '', city: student.city || '',
      selected_bed: '',
      date_of_birth: student.date_of_birth ? student.date_of_birth.slice(0, 10) : ''
    });
    setPhotoFile(null); setPhotoPreviewUrl(''); setExistingPhotoUrl(student.photo_url || ''); setErrorMsg('');
    setIsModalOpen(true); setProfileBed(null); setProfileStudent(null);
  }

  // When user picks a photo, open crop modal
  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setRawImageUrl(url);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setIsCropModalOpen(true);
  }

  function onCropComplete(_: Area, croppedPixels: Area) {
    setCroppedAreaPixels(croppedPixels);
  }

  async function applyCrop() {
    if (!croppedAreaPixels) return;
    const croppedFile = await getCroppedImg(rawImageUrl, croppedAreaPixels);
    setPhotoFile(croppedFile);
    setPhotoPreviewUrl(URL.createObjectURL(croppedFile));
    setIsCropModalOpen(false);
    URL.revokeObjectURL(rawImageUrl);
    setRawImageUrl('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true); setErrorMsg(''); setSuccessMsg('');
    try {
      let photoUrl = existingPhotoUrl;
      if (photoFile) {
        const fileName = `${formData.its_no}-${Date.now()}.jpg`;
        const { error: uploadError } = await supabase.storage.from('student-photos').upload(fileName, photoFile);
        if (uploadError) throw uploadError;
        const { data: publicUrlData } = supabase.storage.from('student-photos').getPublicUrl(fileName);
        photoUrl = publicUrlData.publicUrl;
      }

      const dobValue = formData.date_of_birth || null;

      if (editingStudentId) {
        const { error: updateError } = await supabase.from('students').update({
          its_no: formData.its_no, full_name: formData.full_name, phone: formData.phone,
          parent_name: formData.parent_name, parent_phone: formData.parent_phone, city: formData.city,
          photo_url: photoUrl, date_of_birth: dobValue
        }).eq('id', editingStudentId);
        if (updateError) throw updateError;
        setSuccessMsg(`Student profile updated!`);
      } else {
        const selectedBed = beds.find((b) => b.id === formData.selected_bed);
        if (!selectedBed) throw new Error("Please select a bed.");
        const gender = selectedBed.building === 'B6' ? 'girls' : 'boys';
        const { data: nextNoData, error: nextNoError } = await supabase.rpc('get_next_laundry_no', { p_gender: gender });
        if (nextNoError) throw nextNoError;
        const nextLaundryNo = nextNoData as number;

        const { error: studentError } = await supabase.from('students').insert([{
          its_no: formData.its_no, full_name: formData.full_name, phone: formData.phone,
          parent_name: formData.parent_name, parent_phone: formData.parent_phone, city: formData.city,
          building: selectedBed.building, room_no: selectedBed.room_no, bed_no: selectedBed.bed_no,
          laundry_no: nextLaundryNo, joining_date: new Date().toISOString(), photo_url: photoUrl,
          date_of_birth: dobValue
        }]);
        if (studentError) throw studentError;

        await supabase.from('laundry_registry').insert([{
          laundry_no: nextLaundryNo.toString(), gender, its_no: formData.its_no, name: formData.full_name, status: 'active'
        }]);

        await supabase.from('beds').update({ status: 'occupied', student_its: formData.its_no }).eq('id', selectedBed.id);
        setSuccessMsg(`Student added! Laundry No: ${nextLaundryNo}`);
      }
      await fetchData();
      setIsModalOpen(false);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (error: any) {
      setErrorMsg(error?.message || error?.error_description || "An unknown error occurred.");
    } finally { setIsSubmitting(false); }
  }

  function openProfileModal(bed: Bed) {
    if (bed.status !== 'occupied') return;
    setProfileBed(bed);
    setProfileStudent(students.find(s => s.its_no === bed.student_its) || null);
  }

  async function handleVacate() {
    if (!canVacate || !profileBed || !profileStudent) return;
    setIsSubmitting(true);
    try {
      await supabase.from('students').update({ status: 'left' }).eq('id', profileStudent.id);
      await supabase.from('beds').update({ status: 'empty', student_its: null }).eq('id', profileBed.id);
      await supabase.from('laundry_registry').update({ status: 'used' }).eq('its_no', profileStudent.its_no);
      await fetchData();
      setProfileBed(null); setProfileStudent(null);
      setSuccessMsg(`Bed is now empty.`);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (error) { alert("Failed to vacate bed."); } finally { setIsSubmitting(false); }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (role !== 'admin') return;
    const { error } = await supabase.from('app_users').insert([{
      username: newUser.username.trim().toLowerCase(),
      password: newUser.password,
      role: newUser.role
    }]);
    if (error) { alert("Could not create user: " + error.message); return; }
    setNewUser({ username: '', password: '', role: 'user' });
    fetchUsers();
    setSuccessMsg('User created!');
    setTimeout(() => setSuccessMsg(''), 4000);
  }

  async function handleDeleteUser(userId: string, userUsername: string) {
    if (role !== 'admin') return;
    if (userUsername === username) { alert("You cannot delete your own account."); return; }
    if (!confirm(`Delete user "${userUsername}"?`)) return;
    await supabase.from('app_users').delete().eq('id', userId);
    fetchUsers();
  }

  // ============ EXPORT FUNCTIONS ============
  const filteredStudents = students.filter(s => {
    const matchesSearch =
      s.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.its_no.includes(searchQuery) ||
      s.laundry_no.toString() === searchQuery;
    const matchesBuilding = studentBuildingFilter === 'ALL' || s.building === studentBuildingFilter;
    return matchesSearch && matchesBuilding;
  });

  const exportFileNameBase = () =>
    `maskan-saifee-students-${studentBuildingFilter === 'ALL' ? 'all' : studentBuildingFilter}-${new Date().toISOString().slice(0, 10)}`;

  function handleExportCSV() {
    const headers = ['Laundry No', 'ITS No', 'Full Name', 'DOB', 'Age', 'Building', 'Room No', 'Bed No', 'Phone', 'Parent Name', 'Parent Phone', 'City'];
    const rows = filteredStudents.map(s => {
      const age = calculateAge(s.date_of_birth);
      return [
        s.laundry_no, s.its_no, `"${(s.full_name || '').replace(/"/g, '""')}"`,
        s.date_of_birth || '', age?.text || '',
        s.building, s.room_no, s.bed_no, s.phone || '', s.parent_name || '', s.parent_phone || '', s.city || ''
      ];
    });
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportFileNameBase()}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleExportExcel() {
    const headers = ['Laundry No', 'ITS No', 'Full Name', 'DOB', 'Age', 'Building', 'Room No', 'Bed No', 'Phone', 'Parent Name', 'Parent Phone', 'City'];
    const rows = filteredStudents.map(s => {
      const age = calculateAge(s.date_of_birth);
      return [
        s.laundry_no, s.its_no, s.full_name, s.date_of_birth || '', age?.text || '',
        s.building, s.room_no, s.bed_no, s.phone || '', s.parent_name || '', s.parent_phone || '', s.city || ''
      ];
    });
    const html = `
      <html><head><meta charset="UTF-8"></head><body>
      <table border="1" cellspacing="0" cellpadding="4">
        <thead><tr>${headers.map(h => `<th><b>${h}</b></th>`).join('')}</tr></thead>
        <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></body></html>`;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportFileNameBase()}.xls`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleExportPDF() {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(16);
    doc.text('Maskan e Saifee — Active Students Report', 14, 14);
    doc.setFontSize(9);
    doc.text(
      `Building: ${studentBuildingFilter === 'ALL' ? 'All Buildings' : studentBuildingFilter}  |  Total: ${filteredStudents.length}  |  Generated: ${new Date().toLocaleString()}`,
      14, 20
    );

    const tableData = filteredStudents.map(s => {
      const age = calculateAge(s.date_of_birth);
      return [
        s.laundry_no, s.its_no, s.full_name, s.date_of_birth || '-',
        age?.text || '-', s.building, s.room_no, s.bed_no, s.phone || '-'
      ];
    });

    autoTable(doc, {
      head: [['Laundry #', 'ITS No', 'Full Name', 'DOB', 'Age', 'Bldg', 'Room', 'Bed', 'Phone']],
      body: tableData,
      startY: 25,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [6, 78, 59] },
      margin: { top: 25, left: 10, right: 10, bottom: 10 },
    });

    doc.save(`${exportFileNameBase()}.pdf`);
  }

  if (loading) return <div className="p-10 text-center text-xl font-light text-slate-500">Loading Maskan e Saifee...</div>;

  const totalBeds = beds.length;
  const occupiedBeds = beds.filter((b) => b.status === 'occupied').length;
  const emptyBeds = totalBeds - occupiedBeds;
  const buildings = ['B5', 'C2', 'B6'];
  const emptyBedsList = beds.filter(b => b.status === 'empty');

  const monthBirthdays = students
    .map(s => ({ student: s, ...isBirthdayThisMonth(s.date_of_birth) }))
    .filter(x => x.isThisMonth)
    .sort((a, b) => a.day - b.day);
  const currentMonthName = new Date().toLocaleString('default', { month: 'long' });

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 text-slate-800 pb-10 relative">
      
      <div className="fixed inset-0 pointer-events-none z-0 flex flex-col items-center justify-center overflow-hidden">
        <img src="/maskan-calligraphy.png" alt="" className="w-[600px] max-w-[85vw] h-auto opacity-[0.12] select-none mb-8" />
        <img src="/institute-logo.png" alt="" className="w-[260px] max-w-[50vw] h-auto opacity-[0.12] select-none" />
      </div>

      <div className="relative z-10">
        
        <header className="bg-white/75 backdrop-blur-md border-b border-slate-200/60 sticky top-0 z-20 shadow-sm">
          <div className="max-w-6xl mx-auto px-4 py-3 flex justify-between items-center flex-wrap gap-2">
            <div className="flex items-center space-x-3">
              <div className="w-11 h-11 rounded-lg bg-white shadow-sm border border-slate-100 flex items-center justify-center overflow-hidden">
                <img src="/maskan-logo.png" alt="Maskan e Saifee" className="w-10 h-10 object-contain" />
              </div>
              <div>
                <h1 className="text-lg font-light tracking-wide text-emerald-900">Maskan e Saifee</h1>
                <p className="text-[9px] font-light tracking-[0.2em] text-slate-400 uppercase">Hostel Management</p>
              </div>
            </div>
            
            <div className="flex bg-slate-100/80 p-1 rounded-lg">
              <button onClick={() => setCurrentTab('dashboard')} className={`px-4 py-1.5 rounded-md text-xs font-medium tracking-wide transition ${currentTab === 'dashboard' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Occupancy</button>
              <button onClick={() => setCurrentTab('students')} className={`px-4 py-1.5 rounded-md text-xs font-medium tracking-wide transition ${currentTab === 'students' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Students</button>
              {role === 'admin' && (
                <button onClick={() => setCurrentTab('users')} className={`px-4 py-1.5 rounded-md text-xs font-medium tracking-wide transition ${currentTab === 'users' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Users</button>
              )}
            </div>

            <div className="flex items-center space-x-2">
              {role !== 'public' ? (
                <>
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-1 rounded">{role}: {username}</span>
                  {canAdd && (
                    <button onClick={openAddModal} className="bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-medium tracking-wide shadow hover:bg-emerald-600 transition">
                      + Add Student
                    </button>
                  )}
                  <button onClick={handleLogout} className="bg-red-50 text-red-600 px-3 py-2 rounded-lg text-xs font-medium border border-red-200 hover:bg-red-100 transition">
                    Logout
                  </button>
                </>
              ) : (
                <button onClick={() => { setLoginError(''); setLoginUser(''); setLoginPass(''); setIsLoginModalOpen(true); }} className="bg-slate-800 text-white px-4 py-2 rounded-lg text-xs font-medium tracking-wide shadow hover:bg-slate-700 transition">
                  Login
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto p-4 mt-6 space-y-6">
          
          {monthBirthdays.length > 0 && (
            <div className="bg-gradient-to-r from-amber-50 to-pink-50 border-2 border-amber-300 rounded-2xl shadow-sm overflow-hidden">
              <div className="px-5 py-3 flex justify-between items-center bg-gradient-to-r from-amber-100/70 to-pink-100/70 border-b border-amber-200">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🎂</span>
                  <h3 className="text-sm font-bold text-amber-900 tracking-wide">
                    Birthdays in {currentMonthName} ({monthBirthdays.length})
                  </h3>
                </div>
                <button onClick={() => setShowBirthdays(!showBirthdays)} className="text-xs font-semibold text-amber-800 hover:text-amber-950 underline">
                  {showBirthdays ? 'Hide' : 'Show'}
                </button>
              </div>
              {showBirthdays && (
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {monthBirthdays.map(({ student, day, turningAge }) => {
                    const today = new Date();
                    const isToday = day === today.getDate();
                    return (
                      <div
                        key={student.id}
                        className={`flex items-center space-x-2.5 p-2.5 rounded-xl border ${
                          isToday ? 'bg-pink-100 border-pink-400 shadow-md' : 'bg-white/80 border-amber-200'
                        }`}
                      >
                        {student.photo_url ? (
                          <img src={student.photo_url} alt={student.full_name} className="w-9 h-9 rounded-full object-cover border-2 border-pink-300 shrink-0" />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-pink-200 text-pink-800 flex items-center justify-center font-bold text-sm border-2 border-pink-300 shrink-0">
                            {student.full_name.charAt(0)}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-800 truncate">{student.full_name}</p>
                          <p className="text-[11px] text-slate-600 font-light">
                            <span className="font-bold text-pink-700">{day} {currentMonthName}</span> • Turns <span className="font-bold text-amber-800">{turningAge}</span>
                            {isToday && <span className="ml-1.5 text-[9px] font-black text-pink-700 bg-pink-200 px-1.5 py-0.5 rounded">TODAY 🎉</span>}
                          </p>
                          <p className="text-[10px] text-slate-400">{student.room_no} • {student.building}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {successMsg && (
            <div className="bg-emerald-50/90 backdrop-blur-sm border-l-4 border-emerald-500 text-emerald-800 p-4 rounded-md shadow-sm font-light">
              {successMsg}
            </div>
          )}

          {currentTab === 'dashboard' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white/65 backdrop-blur-md p-6 rounded-2xl shadow-sm border border-slate-200/60">
                  <p className="text-slate-400 text-[10px] font-light uppercase tracking-widest mb-2">Total Capacity</p>
                  <p className="text-4xl font-light text-slate-800">{totalBeds} <span className="text-sm font-light text-slate-400">beds</span></p>
                </div>
                <div className="bg-white/65 backdrop-blur-md p-6 rounded-2xl shadow-sm border border-slate-200/60 border-l-2 border-l-red-400">
                  <p className="text-slate-400 text-[10px] font-light uppercase tracking-widest mb-2">Occupied</p>
                  <p className="text-4xl font-light text-red-500">{occupiedBeds} <span className="text-sm font-light text-slate-400">beds</span></p>
                </div>
                <div className="bg-white/65 backdrop-blur-md p-6 rounded-2xl shadow-sm border border-slate-200/60 border-l-2 border-l-emerald-500">
                  <p className="text-slate-400 text-[10px] font-light uppercase tracking-widest mb-2">Available</p>
                  <p className="text-4xl font-light text-emerald-600">{emptyBeds} <span className="text-sm font-light text-slate-400">beds</span></p>
                </div>
              </div>

              <div className="flex justify-between items-center pt-4">
                <h2 className="text-xl font-light tracking-wide text-slate-700">Building Layout</h2>
                <div className="flex bg-slate-200/60 backdrop-blur-sm p-1 rounded-lg">
                  <button onClick={() => setViewMode('list')} className={`px-4 py-1.5 rounded-md text-xs font-medium tracking-wide transition ${viewMode === 'list' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-800'}`}>Occupants Grid</button>
                  <button onClick={() => setViewMode('grid')} className={`px-4 py-1.5 rounded-md text-xs font-medium tracking-wide transition ${viewMode === 'grid' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-800'}`}>Room Details</button>
                </div>
              </div>

              {/* OCCUPANTS GRID */}
              {viewMode === 'list' && buildings.map((building) => {
                const buildingBeds = beds.filter((b) => b.building === building);
                if (buildingBeds.length === 0) return null;
                const flats = Array.from(new Set(buildingBeds.map((b) => b.flat_no))).sort();

                return (
                  <div key={building} className="bg-white/45 backdrop-blur-[2px] p-6 rounded-2xl shadow-sm border-2 border-emerald-900/40 mb-6">
                    <h3 className="text-xl font-bold tracking-wide mb-5 text-emerald-900 border-b pb-2 flex items-center">
                      {building} Occupants 
                      <span className="ml-2 text-[10px] font-semibold uppercase tracking-widest text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                        {building === 'B6' ? 'Girls Maskan' : 'Boys Maskan'}
                      </span>
                    </h3>

                    <div className="space-y-6">
                      {flats.map(flatNo => {
                        const flatBeds = buildingBeds.filter(b => b.flat_no === flatNo);
                        const roomsInFlat = Array.from(new Set(flatBeds.map(b => b.room_no))).sort();
                        const flatOccupied = flatBeds.filter(b => b.status === 'occupied').length;

                        return (
                          <div key={flatNo} className="border-2 border-emerald-900/50 rounded-xl overflow-hidden bg-white/50">
                            <div className="bg-emerald-900 text-white px-4 py-2.5 flex justify-between items-center">
                              <h4 className="text-base font-bold tracking-wide">Flat {flatNo}</h4>
                              <span className="text-[11px] font-bold bg-white text-emerald-950 px-2.5 py-0.5 rounded-full">
                                {flatOccupied}/{flatBeds.length} Occupied
                              </span>
                            </div>

                            <div className="p-3 space-y-3">
                              {roomsInFlat.map(roomNo => {
                                const roomBeds = flatBeds.filter(b => b.room_no === roomNo);
                                const occupiedCount = roomBeds.filter(b => b.status === 'occupied').length;
                                const isEmptyRoom = occupiedCount === 0;
                                const isFullRoom = occupiedCount === roomBeds.length;
                                const isSingle = roomBeds.length === 1;

                                const enrichedBeds = roomBeds.map(bed => ({
                                  ...bed,
                                  student: students.find(s => s.its_no === bed.student_its) || null
                                }));

                                return (
                                  <div key={roomNo} className={`p-3 rounded-lg border-2 ${isSingle ? 'border-blue-300 bg-blue-50/30' : 'border-slate-300 bg-white/70'}`}>
                                    <div className="flex justify-between items-center mb-2">
                                      <div className="flex items-center space-x-2">
                                        <span className="text-sm font-extrabold text-slate-800">{roomNo}</span>
                                        {isSingle && (
                                          <span className="text-[9px] font-bold uppercase tracking-wider text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                                            Single
                                          </span>
                                        )}
                                      </div>
                                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                        isFullRoom 
                                          ? 'bg-red-100 text-red-700' 
                                          : isEmptyRoom 
                                            ? 'bg-emerald-100 text-emerald-700' 
                                            : 'bg-amber-100 text-amber-700'
                                      }`}>
                                        {occupiedCount}/{roomBeds.length}
                                      </span>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                      {enrichedBeds.map(bed => {
                                        const s = bed.student;
                                        if (bed.status === 'occupied' && s) {
                                          const age = calculateAge(s.date_of_birth);
                                          return (
                                            <div
                                              key={bed.id}
                                              onClick={() => openProfileModal(bed)}
                                              className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-white border border-red-300 shadow-sm cursor-pointer transition hover:shadow"
                                            >
                                              <div className="flex items-start space-x-2 min-w-0 flex-1">
                                                {s.photo_url ? (
                                                  <img src={s.photo_url} alt={s.full_name} className="w-8 h-8 rounded-full object-cover border border-red-300 shrink-0 mt-0.5" />
                                                ) : (
                                                  <div className="w-8 h-8 rounded-full bg-red-100 text-red-600 flex items-center justify-center font-bold text-xs border border-red-200 shrink-0 mt-0.5">
                                                    {s.full_name.charAt(0)}
                                                  </div>
                                                )}
                                                <div className="min-w-0 flex-1">
                                                  <p className="text-xs font-semibold text-slate-900 break-words leading-snug">{s.full_name}</p>
                                                  <p className="text-[10px] text-slate-500 font-light mt-0.5">
                                                    Laundry: <span className="font-bold text-emerald-700">#{s.laundry_no}</span>
                                                    {age && <span className="ml-1.5 text-amber-700 font-bold">• {age.text}</span>}
                                                  </p>
                                                </div>
                                              </div>
                                              <span className="px-1.5 py-0.5 bg-red-500 text-white text-[9px] font-bold rounded shrink-0">
                                                {bed.bed_no}
                                              </span>
                                            </div>
                                          );
                                        } else {
                                          return (
                                            <div
                                              key={bed.id}
                                              className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50/70 border border-dashed border-emerald-400 min-h-[52px]"
                                            >
                                              <span className="text-[11px] text-emerald-800 font-medium">Empty Space</span>
                                              <span className="px-2 py-0.5 bg-white border border-emerald-500 text-emerald-800 text-[10px] font-bold rounded">
                                                {bed.bed_no}
                                              </span>
                                            </div>
                                          );
                                        }
                                      })}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* ROOM DETAILS GRID VIEW */}
              {viewMode === 'grid' && buildings.map((building) => {
                const buildingBeds = beds.filter((b) => b.building === building);
                if (buildingBeds.length === 0) return null;
                const flats = Array.from(new Set(buildingBeds.map((b) => b.flat_no))).sort();

                return (
                  <div key={building} className="bg-white/35 backdrop-blur-[2px] p-6 rounded-2xl shadow-sm border border-slate-200/60 mb-6">
                    <h3 className="text-2xl font-bold tracking-wide mb-6 text-emerald-950 border-b-2 border-emerald-900/20 pb-3 flex items-center">
                      {building} 
                      <span className="ml-3 text-xs font-semibold uppercase tracking-widest text-emerald-800 bg-emerald-100/80 px-3 py-1 rounded-full">
                        {building === 'B6' ? 'Girls Maskan' : 'Boys Maskan'}
                      </span>
                    </h3>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {flats.map((flatNo) => {
                        const flatBeds = buildingBeds.filter((b) => b.flat_no === flatNo);
                        const roomsInFlat = Array.from(new Set(flatBeds.map((b) => b.room_no))).sort();
                        const flatOccupied = flatBeds.filter(b => b.status === 'occupied').length;

                        return (
                          <div key={flatNo} className="border-2 border-emerald-900/50 rounded-2xl overflow-hidden bg-white/45 shadow-md backdrop-blur-[2px]">
                            <div className="bg-emerald-900 text-white px-5 py-3.5 border-b-2 border-emerald-950 flex justify-between items-center">
                              <h4 className="text-xl font-bold tracking-wide text-white">Flat {flatNo}</h4>
                              <span className="text-xs font-bold text-emerald-950 bg-white px-3 py-1 rounded-full shadow-sm">
                                {flatOccupied}/{flatBeds.length} Occupied
                              </span>
                            </div>

                            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
                              {roomsInFlat.map((roomNo, roomIndex) => {
                                const roomBeds = flatBeds.filter((b) => b.room_no === roomNo);
                                const isSingle = roomBeds.length === 1;
                                const isLastOddRoom = roomsInFlat.length === 3 && roomIndex === 2;
                                const occupiedCount = roomBeds.filter(b => b.status === 'occupied').length;
                                const isEmptyRoom = occupiedCount === 0;
                                const isFullRoom = occupiedCount === roomBeds.length;

                                const enrichedBeds = roomBeds.map(bed => ({
                                  ...bed,
                                  student: students.find(s => s.its_no === bed.student_its) || null
                                }));

                                return (
                                  <div 
                                    key={roomNo} 
                                    className={`p-3.5 rounded-xl border-2 flex flex-col shadow-sm ${
                                      isLastOddRoom ? 'sm:col-span-2' : ''
                                    } ${
                                      isSingle ? 'border-blue-500/70 bg-blue-50/40' : 'border-slate-500/60 bg-white/50'
                                    }`}
                                  >
                                    <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-300/70">
                                      <span className="text-base font-extrabold text-slate-900 tracking-wide">
                                        {roomNo}
                                      </span>
                                      <div className="flex items-center space-x-2">
                                        {isSingle && (
                                          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                                            Single
                                          </span>
                                        )}
                                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                          isFullRoom 
                                            ? 'bg-red-100 text-red-700' 
                                            : isEmptyRoom 
                                              ? 'bg-emerald-100 text-emerald-700' 
                                              : 'bg-amber-100 text-amber-700'
                                        }`}>
                                          {occupiedCount}/{roomBeds.length}
                                        </span>
                                      </div>
                                    </div>

                                    <div className={`space-y-2.5 flex-1 flex flex-col justify-start ${isSingle && isLastOddRoom ? 'sm:max-w-md' : ''}`}>
                                      {enrichedBeds.map((bed) => {
                                        const s = bed.student;
                                        if (bed.status === 'occupied' && s) {
                                          const age = calculateAge(s.date_of_birth);
                                          return (
                                            <div 
                                              key={bed.id}
                                              onClick={() => openProfileModal(bed)}
                                              className="flex items-start justify-between gap-2.5 p-2.5 rounded-lg bg-white hover:bg-white border border-red-300 shadow-sm cursor-pointer transition hover:shadow min-h-[64px]"
                                            >
                                              <div className="flex items-start space-x-2.5 min-w-0 flex-1">
                                                {s.photo_url ? (
                                                  <img src={s.photo_url} alt={s.full_name} className="w-9 h-9 rounded-full object-cover border border-red-300 shrink-0 mt-0.5" />
                                                ) : (
                                                  <div className="w-9 h-9 rounded-full bg-red-100 text-red-600 flex items-center justify-center font-bold text-sm border border-red-200 shrink-0 mt-0.5">
                                                    {s.full_name.charAt(0)}
                                                  </div>
                                                )}
                                                <div className="min-w-0 flex-1">
                                                  <p className="text-xs font-semibold text-slate-900 whitespace-normal break-words leading-snug">
                                                    {s.full_name}
                                                  </p>
                                                  <p className="text-[11px] text-slate-500 font-light mt-1">
                                                    Laundry: <span className="font-bold text-emerald-700">#{s.laundry_no}</span>
                                                    {age && <span className="ml-1.5 text-amber-700 font-bold">• {age.text}</span>}
                                                  </p>
                                                </div>
                                              </div>
                                              <span className="px-2 py-0.5 bg-red-500 text-white text-[10px] font-bold rounded shrink-0 mt-0.5">
                                                Bed {bed.bed_no}
                                              </span>
                                            </div>
                                          );
                                        } else {
                                          return (
                                            <div 
                                              key={bed.id}
                                              className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50/70 border border-dashed border-emerald-400 min-h-[64px]"
                                            >
                                              <span className="text-xs text-emerald-800 font-medium">Empty Space</span>
                                              <span className="px-2.5 py-0.5 bg-white border border-emerald-500 text-emerald-800 text-[11px] font-bold rounded">
                                                Bed {bed.bed_no}
                                              </span>
                                            </div>
                                          );
                                        }
                                      })}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {currentTab === 'students' && (
            <div className="bg-white/60 backdrop-blur-md rounded-2xl shadow-sm border-2 border-emerald-900/40 overflow-hidden">
              <div className="p-5 border-b border-slate-200/80 bg-emerald-900/90 text-white flex flex-col md:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-bold tracking-wide text-white">
                    Active Students
                    <span className="text-xs font-bold bg-white text-emerald-900 px-2.5 py-1 rounded-full ml-2">
                      {filteredStudents.length}
                    </span>
                  </h2>
                </div>
                
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
                  <div className="flex bg-emerald-950/60 p-1 rounded-lg">
                    {(['ALL', 'B5', 'C2', 'B6'] as const).map(b => (
                      <button
                        key={b}
                        onClick={() => setStudentBuildingFilter(b)}
                        className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                          studentBuildingFilter === b
                            ? 'bg-white text-emerald-900 shadow-sm'
                            : 'text-emerald-100 hover:text-white'
                        }`}
                      >
                        {b === 'ALL' ? 'All' : b === 'B6' ? 'B6 (Girls)' : `${b} (Boys)`}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    placeholder="Search Name, ITS, or Laundry No..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="border border-slate-300 rounded-lg px-4 py-2 text-sm font-light w-full md:w-64 focus:ring-2 focus:ring-emerald-400 focus:outline-none bg-white text-slate-800"
                  />
                </div>
              </div>

              <div className="px-5 py-3 border-b border-slate-200/80 bg-white/50 flex justify-between items-center flex-wrap gap-2">
                <span className="text-xs text-slate-500 font-medium">
                  Exporting <span className="font-bold text-emerald-800">{filteredStudents.length}</span> students ({studentBuildingFilter === 'ALL' ? 'All Buildings' : studentBuildingFilter})
                </span>
                <div className="flex gap-2">
                  <button onClick={handleExportCSV} className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold hover:bg-emerald-100 transition">
                    ⬇ Export CSV
                  </button>
                  <button onClick={handleExportExcel} className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold hover:bg-emerald-100 transition">
                    ⬇ Export Excel
                  </button>
                  <button onClick={handleExportPDF} className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold hover:bg-emerald-100 transition">
                    ⬇ Export PDF
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-white/70 text-slate-600 text-[10px] uppercase tracking-widest border-b border-slate-300">
                      <th className="p-4 font-bold">Student</th>
                      <th className="p-4 font-bold">ITS No</th>
                      <th className="p-4 font-bold">Laundry No</th>
                      <th className="p-4 font-bold">DOB / Age</th>
                      <th className="p-4 font-bold">Room / Bed</th>
                      <th className="p-4 font-bold">Phone</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {filteredStudents.map(s => {
                      const age = calculateAge(s.date_of_birth);
                      return (
                        <tr key={s.id} className="hover:bg-white/80 transition">
                          <td className="p-4 flex items-center space-x-3">
                            {s.photo_url ? <img src={s.photo_url} alt={s.full_name} className="w-9 h-9 rounded-full object-cover border border-slate-300" /> : <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-sm border border-emerald-200">{s.full_name.charAt(0)}</div>}
                            <span className="font-semibold text-slate-800 text-sm tracking-wide">{s.full_name}</span>
                          </td>
                          <td className="p-4 text-slate-600 font-medium text-sm">{s.its_no}</td>
                          <td className="p-4"><span className="bg-emerald-50 text-emerald-800 px-2.5 py-1 rounded-md font-bold text-xs border border-emerald-200">#{s.laundry_no}</span></td>
                          <td className="p-4 text-slate-600 font-light text-sm">
                            {s.date_of_birth ? (
                              <>
                                <span>{formatDate(s.date_of_birth)}</span>
                                {age && <span className="block text-[11px] text-amber-700 font-bold mt-0.5">{age.text} old</span>}
                              </>
                            ) : <span className="text-slate-300">-</span>}
                          </td>
                          <td className="p-4 text-slate-600 font-medium text-sm">{s.room_no} <span className="text-slate-400">•</span> Bed {s.bed_no}</td>
                          <td className="p-4 text-slate-600 font-light text-sm">{s.phone || '-'}</td>
                        </tr>
                      );
                    })}
                    {filteredStudents.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-10 text-center text-slate-400 font-light">
                          No students found matching your filter/search.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {currentTab === 'users' && role === 'admin' && (
            <div className="bg-white/60 backdrop-blur-md rounded-2xl shadow-sm border-2 border-emerald-900/40 overflow-hidden">
              <div className="p-5 border-b border-slate-200/80 bg-emerald-900/90 text-white">
                <h2 className="text-lg font-bold tracking-wide text-white">Manage Users</h2>
              </div>

              <div className="p-5 border-b border-slate-200/80 bg-white/60">
                <h3 className="text-sm font-bold text-slate-700 mb-3">Create New User</h3>
                <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <input required type="text" placeholder="Username" value={newUser.username} onChange={e => setNewUser({...newUser, username: e.target.value})} className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" />
                  <input required type="password" placeholder="Password" value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})} className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" />
                  <select value={newUser.role} onChange={e => setNewUser({...newUser, role: e.target.value})} className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                    <option value="user">User (Add bed only)</option>
                    <option value="admin">Admin (Full access)</option>
                  </select>
                  <button type="submit" className="bg-emerald-700 text-white font-semibold text-sm rounded-lg hover:bg-emerald-600 px-4 py-2 shadow">+ Create</button>
                </form>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-white/70 text-slate-600 text-[10px] uppercase tracking-widest border-b border-slate-300">
                      <th className="p-4 font-bold">Username</th>
                      <th className="p-4 font-bold">Role</th>
                      <th className="p-4 font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {users.map(u => (
                      <tr key={u.id} className="hover:bg-white/80">
                        <td className="p-4 font-semibold text-slate-800 text-sm">{u.username}</td>
                        <td className="p-4"><span className={`px-2 py-1 rounded text-xs font-bold ${u.role === 'admin' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}`}>{u.role}</span></td>
                        <td className="p-4">
                          <button onClick={() => handleDeleteUser(u.id, u.username)} className="text-xs text-red-600 hover:text-red-800 font-semibold">Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>

        {/* ADD/EDIT MODAL */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto border-2 border-emerald-900/40">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold tracking-wide text-emerald-950">{editingStudentId ? 'Edit Student Profile' : 'Add New Student'}</h2>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 text-2xl font-light">&times;</button>
              </div>
              {errorMsg && <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-4 text-sm font-medium border border-red-200">{errorMsg}</div>}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex justify-center mb-4">
                  <div className="w-24 h-24 rounded-full border-2 border-dashed border-emerald-400 flex items-center justify-center bg-emerald-50/50 relative overflow-hidden">
                    {photoPreviewUrl ? (
                      <img src={photoPreviewUrl} className="w-full h-full object-cover" />
                    ) : existingPhotoUrl ? (
                      <img src={existingPhotoUrl} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-[10px] text-emerald-700 font-medium text-center px-2">Upload Photo</span>
                    )}
                    <input type="file" accept="image/*" onChange={handlePhotoSelect} className="absolute inset-0 opacity-0 cursor-pointer" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">ITS Number</label>
                    <input required type="text" value={formData.its_no} onChange={e => setFormData({...formData, its_no: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">Full Name</label>
                    <input required type="text" value={formData.full_name} onChange={e => setFormData({...formData, full_name: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">Date of Birth</label>
                    <input
                      type="date"
                      value={formData.date_of_birth}
                      onChange={e => setFormData({...formData, date_of_birth: e.target.value})}
                      className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                    {formData.date_of_birth && (
                      <p className="text-[11px] text-amber-700 font-bold mt-1">
                        Age: {calculateAge(formData.date_of_birth)?.text} old
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">City</label>
                    <input type="text" value={formData.city} onChange={e => setFormData({...formData, city: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">Phone</label>
                    <input type="tel" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">Parent Name</label>
                    <input type="text" value={formData.parent_name} onChange={e => setFormData({...formData, parent_name: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">Parent Phone</label>
                  <input type="tel" value={formData.parent_phone} onChange={e => setFormData({...formData, parent_phone: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" />
                </div>
                {!editingStudentId && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">Allot Bed</label>
                    <select required value={formData.selected_bed} onChange={e => setFormData({...formData, selected_bed: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white">
                      <option value="">-- Select an empty bed --</option>
                      {emptyBedsList.map(bed => (
                        <option key={bed.id} value={bed.id}>{bed.flat_no} - {bed.room_no} - Bed {bed.bed_no}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="pt-6 flex justify-end space-x-3">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="px-5 py-2.5 border border-slate-300 rounded-lg text-slate-700 font-medium text-sm hover:bg-slate-50 transition">Cancel</button>
                  <button type="submit" disabled={isSubmitting} className="px-5 py-2.5 bg-emerald-700 text-white font-semibold text-sm tracking-wide rounded-lg hover:bg-emerald-600 disabled:opacity-50 transition shadow">
                    {isSubmitting ? 'Saving...' : (editingStudentId ? 'Update Profile' : 'Save & Allot Bed')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* CROP MODAL */}
        {isCropModalOpen && rawImageUrl && (
          <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border-2 border-emerald-900/40">
              <div className="p-4 border-b border-slate-200 flex justify-between items-center">
                <h3 className="text-base font-bold text-emerald-950">Adjust Photo</h3>
                <button onClick={() => { setIsCropModalOpen(false); URL.revokeObjectURL(rawImageUrl); setRawImageUrl(''); }} className="text-slate-400 hover:text-slate-600 text-2xl font-light">&times;</button>
              </div>

              <div className="relative w-full h-72 bg-slate-900">
                <Cropper
                  image={rawImageUrl}
                  crop={crop}
                  zoom={zoom}
                  aspect={1}
                  cropShape="round"
                  showGrid={false}
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onCropComplete={onCropComplete}
                />
              </div>

              <div className="p-4 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2 block">
                    Zoom — drag the image to reposition
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.01}
                    value={zoom}
                    onChange={(e) => setZoom(parseFloat(e.target.value))}
                    className="w-full accent-emerald-700"
                  />
                </div>

                <div className="flex justify-end space-x-2 pt-2">
                  <button
                    onClick={() => { setIsCropModalOpen(false); URL.revokeObjectURL(rawImageUrl); setRawImageUrl(''); }}
                    className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 text-sm hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={applyCrop}
                    className="px-5 py-2 bg-emerald-700 text-white font-semibold text-sm rounded-lg hover:bg-emerald-600 shadow"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PROFILE MODAL */}
        {profileBed && profileStudent && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden border-2 border-emerald-900/40">
              <div className="bg-emerald-900 h-24 relative">
                <button onClick={() => { setProfileBed(null); setProfileStudent(null); }} className="absolute top-3 right-4 text-white/80 hover:text-white text-2xl font-light">&times;</button>
              </div>
              <div className="px-6 pb-6 relative">
                <div className="flex justify-center -mt-12 mb-3">
                  {profileStudent.photo_url ? <img src={profileStudent.photo_url} alt={profileStudent.full_name} className="w-24 h-24 rounded-full object-cover border-4 border-white shadow-md bg-white" /> : <div className="w-24 h-24 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-4xl border-4 border-white shadow-md">{profileStudent.full_name.charAt(0)}</div>}
                </div>
                <div className="text-center mb-5">
                  <h2 className="text-lg font-bold tracking-wide text-slate-900">{profileStudent.full_name}</h2>
                  <p className="text-xs text-slate-500 font-medium tracking-wide mt-1">ITS: {profileStudent.its_no}</p>
                  <div className="mt-3 inline-block bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full text-xs font-bold tracking-wide border border-emerald-200">Laundry No: #{profileStudent.laundry_no}</div>
                </div>
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-5 space-y-2">
                  <div className="flex justify-between text-xs font-medium"><span className="text-slate-500">Room</span><span className="text-slate-900 font-bold">{profileBed.room_no}</span></div>
                  <div className="flex justify-between text-xs font-medium"><span className="text-slate-500">Bed</span><span className="text-slate-900 font-bold">{profileBed.bed_no}</span></div>
                  <div className="flex justify-between text-xs font-medium"><span className="text-slate-500">Date of Birth</span><span className="text-slate-900 font-bold">{formatDate(profileStudent.date_of_birth)}</span></div>
                  {calculateAge(profileStudent.date_of_birth) && (
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-slate-500">Age</span>
                      <span className="text-amber-700 font-bold">{calculateAge(profileStudent.date_of_birth)?.text} old</span>
                    </div>
                  )}
                  <div className="flex justify-between text-xs font-medium"><span className="text-slate-500">Phone</span><span className="text-slate-900 font-bold">{profileStudent.phone || 'N/A'}</span></div>
                </div>
                <div className="flex flex-col space-y-2">
                  {canEdit && (
                    <button onClick={() => openEditModal(profileStudent)} className="w-full py-2.5 bg-blue-50 text-blue-700 font-semibold text-sm tracking-wide rounded-lg border border-blue-200 hover:bg-blue-100 transition">Edit Profile & Photo</button>
                  )}
                  {canVacate && (
                    <button onClick={handleVacate} disabled={isSubmitting} className="w-full py-2.5 bg-red-50 text-red-600 font-semibold text-sm tracking-wide rounded-lg border border-red-200 hover:bg-red-100 transition">{isSubmitting ? 'Vacating...' : 'Vacate Bed'}</button>
                  )}
                  <button onClick={() => { setProfileBed(null); setProfileStudent(null); }} className="w-full py-2.5 bg-slate-100 text-slate-700 font-semibold text-sm tracking-wide rounded-lg hover:bg-slate-200 transition">Close</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* LOGIN MODAL */}
        {isLoginModalOpen && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 border-2 border-emerald-900/40">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold text-emerald-950">Login</h2>
                <button onClick={() => setIsLoginModalOpen(false)} className="text-slate-400 hover:text-slate-600 text-2xl font-light">&times;</button>
              </div>
              {loginError && <div className="bg-red-50 text-red-600 p-2.5 rounded-lg mb-3 text-xs font-medium border border-red-200">{loginError}</div>}
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">Username</label>
                  <input
                    required
                    type="text"
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    placeholder="Enter username"
                    className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">Password</label>
                  <input
                    required
                    type="password"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="Enter password"
                    className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end space-x-2 pt-2">
                  <button type="button" onClick={() => setIsLoginModalOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 text-sm hover:bg-slate-50">Cancel</button>
                  <button type="submit" className="px-4 py-2 bg-emerald-700 text-white font-semibold text-sm rounded-lg hover:bg-emerald-600 shadow">Login</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}