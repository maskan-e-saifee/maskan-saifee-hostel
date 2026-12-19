'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Cropper, { Area } from 'react-easy-crop';
import moment from 'moment-hijri';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://zrqhybxuebdahwvadqxd.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpycWh5Ynh1ZWJkYWh3dmFkcXhkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxODAxNDksImV4cCI6MjExMjc1NjE0OX0.ZXpRInE0LDMa76nSDb08Y68p-5le6O0UOrDG3hyCknk";
const supabase = createClient(supabaseUrl, supabaseAnonKey);

type Bed = { id: string; building: string; flat_no: string; room_no: string; bed_no: string; status: string; student_its: string | null; };
type Student = { id: string; its_no: string; full_name: string; laundry_no: number; building: string; room_no: string; bed_no: string; phone: string; parent_name: string; parent_phone: string; city: string; photo_url?: string; date_of_birth?: string; status: string; leave_date?: string; email?: string; whatsapp?: string; };
type AppUser = { id: string; username: string; password: string; role: 'admin' | 'user'; };

const HIJRI_MONTHS_AR = ['', 'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];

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

function calculateHijriAge(dob?: string): { years: number; months: number; text: string } | null {
  if (!dob) return null;
  const birth = moment(dob, 'YYYY-MM-DD');
  if (!birth.isValid()) return null;
  const today = moment();
  let years = today.iYear() - birth.iYear();
  let months = today.iMonth() - birth.iMonth();
  if (today.iDate() < birth.iDate()) months -= 1;
  if (months < 0) { years -= 1; months += 12; }
  const text = years > 0 ? `${years} yr${years > 1 ? 's' : ''}` : `${months} mo`;
  return { years, months, text };
}

function formatHijriDate(d?: string): string {
  if (!d) return 'N/A';
  const m = moment(d, 'YYYY-MM-DD');
  if (!m.isValid()) return 'N/A';
  return `${m.iDate()} ${HIJRI_MONTHS_AR[m.iMonth() + 1]} ${m.iYear()}`;
}

function formatGregorianDate(d?: string): string {
  if (!d) return 'N/A';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return 'N/A';
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function isBirthdayGregorianThisMonth(dob?: string): { isThisMonth: boolean; day: number; turningAge: number } {
  if (!dob) return { isThisMonth: false, day: 0, turningAge: 0 };
  const birth = new Date(dob);
  if (isNaN(birth.getTime())) return { isThisMonth: false, day: 0, turningAge: 0 };
  const today = new Date();
  if (birth.getMonth() !== today.getMonth()) return { isThisMonth: false, day: 0, turningAge: 0 };
  const turningAge = today.getFullYear() - birth.getFullYear();
  return { isThisMonth: true, day: birth.getDate(), turningAge };
}

function isBirthdayHijriThisMonth(dob?: string): { isThisMonth: boolean; day: number; turningAge: number } {
  if (!dob) return { isThisMonth: false, day: 0, turningAge: 0 };
  const birth = moment(dob, 'YYYY-MM-DD');
  if (!birth.isValid()) return { isThisMonth: false, day: 0, turningAge: 0 };
  const today = moment();
  if (birth.iMonth() !== today.iMonth()) return { isThisMonth: false, day: 0, turningAge: 0 };
  const turningAge = today.iYear() - birth.iYear();
  return { isThisMonth: true, day: birth.iDate(), turningAge };
}

function getGenderFromBuilding(building?: string): 'boys' | 'girls' | null {
  if (!building) return null;
  return building === 'B6' ? 'girls' : 'boys';
}

function formatWhatsAppNumber(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 && digits.startsWith('0')) return '91' + digits.slice(1);
  if (digits.length === 10 && !digits.startsWith('0')) return '91' + digits;
  return digits;
}

async function getCroppedImg(imageSrc: string, pixelCrop: Area): Promise<File> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = imageSrc;
  });

  const canvas = document.createElement('canvas');
  const size = 500;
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
    }, 'image/jpeg', 0.92);
  });
}

export default function Dashboard() {
  const [currentTab, setCurrentTab] = useState<'dashboard' | 'students' | 'users' | 'history'>('dashboard');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [beds, setBeds] = useState<Bed[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [inactiveStudents, setInactiveStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [studentBuildingFilter, setStudentBuildingFilter] = useState<'ALL' | 'B5' | 'C2' | 'B6'>('ALL');
  const [occupancyBuildingFilter, setOccupancyBuildingFilter] = useState<'ALL' | 'B5' | 'C2' | 'B6'>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ its_no: '', full_name: '', phone: '', parent_name: '', parent_phone: '', city: '', selected_bed: '', date_of_birth: '', email: '', whatsapp: '' });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>('');
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [profileBed, setProfileBed] = useState<Bed | null>(null);
  const [profileStudent, setProfileStudent] = useState<Student | null>(null);
  const [showBirthdays, setShowBirthdays] = useState(true);

  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [rawImageUrl, setRawImageUrl] = useState<string>('');
  const [cropTargetStudent, setCropTargetStudent] = useState<Student | null>(null);

  const [isBulkPhotoOpen, setIsBulkPhotoOpen] = useState(false);
  const [bulkFilter, setBulkFilter] = useState<'missing' | 'all'>('missing');
  const [bulkSearch, setBulkSearch] = useState('');
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const [transferStudent, setTransferStudent] = useState<Student | null>(null);
  const [transferNewBedId, setTransferNewBedId] = useState<string>('');
  const [resumeStudent, setResumeStudent] = useState<Student | null>(null);
  const [resumeNewBedId, setResumeNewBedId] = useState<string>('');

  const [recallSearch, setRecallSearch] = useState('');
  const [recallStudent, setRecallStudent] = useState<Student | null>(null);
  const [recallBedId, setRecallBedId] = useState<string>('');

  const [role, setRole] = useState<'public' | 'user' | 'admin'>('public');
  const [username, setUsername] = useState<string>('');
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');

  const [users, setUsers] = useState<AppUser[]>([]);
  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'user' });

  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changePasswordError, setChangePasswordError] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  useEffect(() => {
    const savedRole = localStorage.getItem('maskan_role') as 'public' | 'user' | 'admin' | null;
    const savedUser = localStorage.getItem('maskan_username');
    if (savedRole) setRole(savedRole);
    if (savedUser) setUsername(savedUser);
  }, []);

  useEffect(() => {
    const anyModalOpen =
      isModalOpen ||
      isLoginModalOpen ||
      isCropModalOpen ||
      isBulkPhotoOpen ||
      isChangePasswordOpen ||
      !!profileBed ||
      !!transferStudent ||
      !!recallStudent;
    if (anyModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isModalOpen, isLoginModalOpen, isCropModalOpen, isBulkPhotoOpen, isChangePasswordOpen, profileBed, transferStudent, recallStudent]);

  async function fetchData() {
    const { data: bedsData } = await supabase.from('beds').select('*').order('room_no');
    if (bedsData) setBeds(bedsData);
    const { data: studentsData } = await supabase.from('students').select('*').eq('status', 'active').order('laundry_no', { ascending: false });
    if (studentsData) setStudents(studentsData);
    const { data: inactiveData } = await supabase.from('students').select('*').in('status', ['suspended', 'left']).order('laundry_no', { ascending: false });
    if (inactiveData) setInactiveStudents(inactiveData);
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

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setChangePasswordError('');
    if (newPassword.length < 6) {
      setChangePasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setChangePasswordError('New password and confirm password do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setChangePasswordError('New password must be different from current password.');
      return;
    }

    setIsChangingPassword(true);
    try {
      const { data: userData, error: userError } = await supabase
        .from('app_users')
        .select('id, password')
        .eq('username', username)
        .single();

      if (userError || !userData) throw new Error('Could not verify current password.');
      if (userData.password !== currentPassword) throw new Error('Current password is incorrect.');

      const { error: updateError } = await supabase
        .from('app_users')
        .update({ password: newPassword })
        .eq('id', userData.id);

      if (updateError) throw updateError;

      setSuccessMsg('✅ Password changed successfully!');
      setTimeout(() => setSuccessMsg(''), 5000);
      setIsChangePasswordOpen(false);
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
    } catch (error: any) {
      setChangePasswordError(error?.message || 'Failed to change password.');
    } finally {
      setIsChangingPassword(false);
    }
  }

  const canAdd = role === 'admin' || role === 'user';
  const canEdit = role === 'admin';
  const canVacate = role === 'admin';
  const isAdmin = role === 'admin';

  function openAddModal() {
    if (!canAdd) return;
    setEditingStudentId(null);
    setFormData({ its_no: '', full_name: '', phone: '', parent_name: '', parent_phone: '', city: '', selected_bed: '', date_of_birth: '', email: '', whatsapp: '' });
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
      date_of_birth: student.date_of_birth ? student.date_of_birth.slice(0, 10) : '',
      email: student.email || '',
      whatsapp: student.whatsapp || ''
    });
    setPhotoFile(null); setPhotoPreviewUrl(''); setExistingPhotoUrl(student.photo_url || ''); setErrorMsg('');
    setIsModalOpen(true); setProfileBed(null); setProfileStudent(null);
  }

  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>, bulkStudent?: Student) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setRawImageUrl(url);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCropTargetStudent(bulkStudent || null);
    setIsCropModalOpen(true);
    e.target.value = '';
  }

  function onCropComplete(_: Area, croppedPixels: Area) {
    setCroppedAreaPixels(croppedPixels);
  }

  async function applyCrop() {
    if (!croppedAreaPixels) return;
    const croppedFile = await getCroppedImg(rawImageUrl, croppedAreaPixels);
    if (cropTargetStudent) {
      await uploadBulkPhoto(cropTargetStudent, croppedFile);
      setCropTargetStudent(null);
    } else {
      setPhotoFile(croppedFile);
      setPhotoPreviewUrl(URL.createObjectURL(croppedFile));
    }
    setIsCropModalOpen(false);
    URL.revokeObjectURL(rawImageUrl);
    setRawImageUrl('');
    setCroppedAreaPixels(null);
  }

  async function uploadBulkPhoto(student: Student, file: File) {
    setUploadingId(student.id);
    try {
      const fileName = `${student.its_no}-${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage.from('student-photos').upload(fileName, file);
      if (uploadError) throw uploadError;
      const { data: publicUrlData } = supabase.storage.from('student-photos').getPublicUrl(fileName);
      const photoUrl = publicUrlData.publicUrl;
      const { error: updateError } = await supabase.from('students').update({ photo_url: photoUrl }).eq('id', student.id);
      if (updateError) throw updateError;
      setSuccessMsg(`✅ Photo updated for ${student.full_name}`);
      setTimeout(() => setSuccessMsg(''), 3000);
      await fetchData();
    } catch (error: any) {
      alert("Upload failed: " + (error?.message || "Unknown error"));
    } finally {
      setUploadingId(null);
    }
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
      const emailValue = formData.email || null;
      const whatsappValue = formData.whatsapp || null;

      if (editingStudentId) {
        const { error: updateError } = await supabase.from('students').update({
          its_no: formData.its_no, full_name: formData.full_name, phone: formData.phone,
          parent_name: formData.parent_name, parent_phone: formData.parent_phone, city: formData.city,
          photo_url: photoUrl, date_of_birth: dobValue,
          email: emailValue, whatsapp: whatsappValue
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
          date_of_birth: dobValue,
          email: emailValue, whatsapp: whatsappValue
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

  function shareViaWhatsApp(student: Student) {
    const number = formatWhatsAppNumber(student.whatsapp || student.parent_phone || student.phone || '');
    if (!number) {
      alert('No WhatsApp number available for this student.');
      return;
    }
    const message = `Assalamu Alaikum,\n\nThis is a message from Maskan e Saifee Hostel.\n\nStudent: ${student.full_name}\nITS: ${student.its_no}\nRoom: ${student.room_no} - Bed ${student.bed_no}\nLaundry No: #${student.laundry_no}\n\nJazakAllah Khair.`;
    const url = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  }

  function shareViaEmail(student: Student) {
    const to = student.email || '';
    if (!to) {
      alert('No email address available for this student.');
      return;
    }
    const subject = `Maskan e Saifee - ${student.full_name}`;
    const body = `Assalamu Alaikum,\n\nThis is a message from Maskan e Saifee Hostel.\n\nStudent: ${student.full_name}\nITS: ${student.its_no}\nRoom: ${student.room_no} - Bed ${student.bed_no}\nLaundry No: #${student.laundry_no}\n\nJazakAllah Khair.`;
    const url = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = url;
  }

  async function handleTransfer() {
    if (!isAdmin || !transferStudent || !transferNewBedId) return;
    setIsSubmitting(true);
    try {
      const newBed = beds.find(b => b.id === transferNewBedId);
      if (!newBed) throw new Error("Please select a new bed");
      if (newBed.status !== 'empty') throw new Error("Selected bed is not empty");

      const studentGender = getGenderFromBuilding(transferStudent.building);
      const bedGender = getGenderFromBuilding(newBed.building);
      if (studentGender && bedGender && studentGender !== bedGender) {
        throw new Error(`Cannot transfer ${studentGender} student to ${bedGender} building`);
      }

      const oldBed = beds.find(b => b.student_its === transferStudent.its_no && b.status === 'occupied');
      if (oldBed) {
        await supabase.from('beds').update({ status: 'empty', student_its: null }).eq('id', oldBed.id);
      }
      await supabase.from('beds').update({ status: 'occupied', student_its: transferStudent.its_no }).eq('id', newBed.id);

      const { error: updateErr } = await supabase.from('students').update({
        building: newBed.building,
        room_no: newBed.room_no,
        bed_no: newBed.bed_no
      }).eq('id', transferStudent.id);
      if (updateErr) throw updateErr;

      await fetchData();
      setTransferStudent(null);
      setTransferNewBedId('');
      setProfileBed(null); setProfileStudent(null);
      setSuccessMsg(`✅ ${transferStudent.full_name} transferred to ${newBed.room_no} - Bed ${newBed.bed_no}`);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (error: any) {
      alert("Transfer failed: " + (error?.message || "Unknown error"));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVacate() {
    if (!canVacate || !profileBed || !profileStudent) return;
    if (!confirm(`Vacate ${profileStudent.full_name}? They will be moved to History. Laundry #${profileStudent.laundry_no} stays reserved.`)) return;
    setIsSubmitting(true);
    try {
      await supabase.from('students').update({ status: 'left', leave_date: new Date().toISOString().slice(0, 10) }).eq('id', profileStudent.id);
      await supabase.from('beds').update({ status: 'empty', student_its: null }).eq('id', profileBed.id);
      await supabase.from('laundry_registry').update({ status: 'used' }).eq('its_no', profileStudent.its_no);
      await fetchData();
      setProfileBed(null); setProfileStudent(null);
      setSuccessMsg(`${profileStudent.full_name} moved to History.`);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (error) { alert("Failed to vacate bed."); } finally { setIsSubmitting(false); }
  }

  async function handleSuspend() {
    if (!isAdmin || !profileBed || !profileStudent) return;
    if (!confirm(`Suspend ${profileStudent.full_name}? Bed becomes empty, laundry #${profileStudent.laundry_no} stays reserved. They can be resumed later.`)) return;
    setIsSubmitting(true);
    try {
      await supabase.from('students').update({ status: 'suspended', leave_date: new Date().toISOString().slice(0, 10) }).eq('id', profileStudent.id);
      await supabase.from('beds').update({ status: 'empty', student_its: null }).eq('id', profileBed.id);
      await fetchData();
      setProfileBed(null); setProfileStudent(null);
      setSuccessMsg(`${profileStudent.full_name} suspended. Laundry #${profileStudent.laundry_no} reserved.`);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (error) { alert("Failed to suspend: " + (error as any)?.message); } finally { setIsSubmitting(false); }
  }

  function handleRecallSearch() {
    const q = recallSearch.trim();
    if (!q) return;
    const found = inactiveStudents.find(s => s.its_no === q) ||
                  inactiveStudents.find(s => s.full_name.toLowerCase().includes(q.toLowerCase()));
    if (found) {
      setRecallStudent(found);
      setRecallBedId('');
    } else {
      alert(`No suspended or left student found with ITS "${q}". Try the exact ITS number.`);
    }
  }

  async function handleRecallResume() {
    if (!isAdmin || !recallStudent || !recallBedId) return;
    setIsSubmitting(true);
    try {
      const newBed = beds.find(b => b.id === recallBedId);
      if (!newBed) throw new Error("Please select a bed");
      if (newBed.status !== 'empty') throw new Error("Bed is not empty");

      const studentGender = getGenderFromBuilding(recallStudent.building);
      const bedGender = getGenderFromBuilding(newBed.building);
      if (studentGender && bedGender && studentGender !== bedGender) {
        throw new Error(`Cannot assign ${studentGender} student to ${bedGender} building`);
      }

      const { error: updateErr } = await supabase.from('students').update({
        status: 'active',
        building: newBed.building,
        room_no: newBed.room_no,
        bed_no: newBed.bed_no,
        leave_date: null
      }).eq('id', recallStudent.id);
      if (updateErr) throw updateErr;

      await supabase.from('beds').update({ status: 'occupied', student_its: recallStudent.its_no }).eq('id', newBed.id);
      await supabase.from('laundry_registry').update({ status: 'active' }).eq('its_no', recallStudent.its_no);

      await fetchData();
      setSuccessMsg(`✅ ${recallStudent.full_name} resumed! Bed ${newBed.room_no}-${newBed.bed_no}, Laundry #${recallStudent.laundry_no} (unchanged).`);
      setRecallStudent(null);
      setRecallBedId('');
      setRecallSearch('');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (error: any) {
      alert("Resume failed: " + (error?.message || "Unknown error"));
    } finally {
      setIsSubmitting(false);
    }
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

  // ============ EXPORT ============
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
    const headers = ['Laundry No', 'ITS No', 'Full Name', 'Email', 'WhatsApp', 'DOB (Hijri)', 'DOB (Gregorian)', 'Age (Hijri)', 'Age (Gregorian)', 'Building', 'Room No', 'Bed No', 'Phone', 'Parent Name', 'Parent Phone', 'City'];
    const rows = filteredStudents.map(s => {
      const hAge = calculateHijriAge(s.date_of_birth);
      const gAge = calculateAge(s.date_of_birth);
      return [
        s.laundry_no, s.its_no, `"${(s.full_name || '').replace(/"/g, '""')}"`,
        s.email || '', s.whatsapp || '',
        formatHijriDate(s.date_of_birth), s.date_of_birth || '',
        hAge?.text || '', gAge?.text || '',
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
    const headers = ['Laundry No', 'ITS No', 'Full Name', 'Email', 'WhatsApp', 'DOB (Hijri)', 'DOB (Gregorian)', 'Age (Hijri)', 'Age (Gregorian)', 'Building', 'Room No', 'Bed No', 'Phone', 'Parent Name', 'Parent Phone', 'City'];
    const rows = filteredStudents.map(s => {
      const hAge = calculateHijriAge(s.date_of_birth);
      const gAge = calculateAge(s.date_of_birth);
      return [
        s.laundry_no, s.its_no, s.full_name, s.email || '', s.whatsapp || '',
        formatHijriDate(s.date_of_birth), s.date_of_birth || '',
        hAge?.text || '', gAge?.text || '',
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
      const hAge = calculateHijriAge(s.date_of_birth);
      return [
        s.laundry_no, s.its_no, s.full_name, s.email || '-', s.whatsapp || '-',
        formatHijriDate(s.date_of_birth), hAge?.text || '-', s.building, s.room_no, s.bed_no, s.phone || '-'
      ];
    });

    autoTable(doc, {
      head: [['Laundry #', 'ITS No', 'Full Name', 'Email', 'WhatsApp', 'DOB (Hijri)', 'Age (Hijri)', 'Bldg', 'Room', 'Bed', 'Phone']],
      body: tableData,
      startY: 25,
      styles: { fontSize: 7 },
      headStyles: { fillColor: [22, 48, 78] },
      margin: { top: 25, left: 8, right: 8, bottom: 10 },
    });

    doc.save(`${exportFileNameBase()}.pdf`);
  }

  if (loading) return <div className="p-10 text-center text-xl font-light text-slate-500">Loading Maskan e Saifee...</div>;

  const totalBeds = beds.length;
  const occupiedBeds = beds.filter((b) => b.status === 'occupied').length;
  const emptyBeds = totalBeds - occupiedBeds;
  const allBuildings = ['B5', 'C2', 'B6'];
  const buildingsToShow = occupancyBuildingFilter === 'ALL' ? allBuildings : [occupancyBuildingFilter];
  const emptyBedsList = beds.filter(b => b.status === 'empty');

  const gregorianBirthdays = students
    .map(s => ({ student: s, ...isBirthdayGregorianThisMonth(s.date_of_birth) }))
    .filter(x => x.isThisMonth)
    .sort((a, b) => a.day - b.day);

  const hijriBirthdays = students
    .map(s => ({ student: s, ...isBirthdayHijriThisMonth(s.date_of_birth) }))
    .filter(x => x.isThisMonth)
    .sort((a, b) => a.day - b.day);

  const currentGregorianMonth = new Date().toLocaleString('default', { month: 'long' });
  const currentHijriMonth = `${HIJRI_MONTHS_AR[moment().iMonth() + 1]} ${moment().iYear()}`;

  const bulkStudents = students
    .filter(s => {
      const matchSearch = bulkSearch === '' ||
        s.full_name.toLowerCase().includes(bulkSearch.toLowerCase()) ||
        s.its_no.includes(bulkSearch);
      const matchFilter = bulkFilter === 'all' ? true : !s.photo_url;
      return matchSearch && matchFilter;
    })
    .sort((a, b) => {
      const aHas = a.photo_url ? 1 : 0;
      const bHas = b.photo_url ? 1 : 0;
      if (aHas !== bHas) return aHas - bHas;
      return a.full_name.localeCompare(b.full_name);
    });

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/30 text-slate-800 pb-10 relative no-select">
      
      <div className="fixed inset-0 pointer-events-none z-0 flex flex-col items-center justify-center overflow-hidden">
        <img src="/maskan-calligraphy.png" alt="" className="w-[600px] max-w-[85vw] h-auto opacity-[0.10] select-none mb-8" />
        <img src="/institute-logo.png" alt="" className="w-[260px] max-w-[50vw] h-auto opacity-[0.10] select-none" />
      </div>

      <div className="relative z-10">
        
        {/* HEADER */}
        <header className="bg-gradient-to-r from-[#16304e] to-[#1e3a5f] text-white shadow-lg sticky top-0 z-20">
          <div className="max-w-6xl mx-auto px-4 py-3 flex justify-between items-center flex-wrap gap-2">
            <div className="flex items-center space-x-3">
              <div className="w-11 h-11 rounded-lg bg-white shadow-md flex items-center justify-center overflow-hidden p-1">
                <img src="/maskan-logo.png" alt="Maskan e Saifee" className="w-full h-full object-contain" />
              </div>
              <div>
                <h1 className="text-lg font-semibold tracking-wide text-[#e8c874]">Maskan e Saifee</h1>
                <p className="text-[9px] font-light tracking-[0.25em] text-blue-200 uppercase">Hostel Management</p>
              </div>
            </div>
            
            <div className="flex bg-[#0f243a]/70 p-1 rounded-lg flex-wrap">
              <button onClick={() => setCurrentTab('dashboard')} className={`px-4 py-1.5 rounded-md text-xs font-medium tracking-wide transition ${currentTab === 'dashboard' ? 'bg-[#e8c874] text-[#16304e] shadow-sm font-semibold' : 'text-blue-100 hover:text-white'}`}>Occupancy</button>
              <button onClick={() => setCurrentTab('students')} className={`px-4 py-1.5 rounded-md text-xs font-medium tracking-wide transition ${currentTab === 'students' ? 'bg-[#e8c874] text-[#16304e] shadow-sm font-semibold' : 'text-blue-100 hover:text-white'}`}>Students</button>
              {isAdmin && (
                <>
                  <button onClick={() => setCurrentTab('history')} className={`px-4 py-1.5 rounded-md text-xs font-medium tracking-wide transition ${currentTab === 'history' ? 'bg-[#e8c874] text-[#16304e] shadow-sm font-semibold' : 'text-blue-100 hover:text-white'}`}>
                    History ({inactiveStudents.length})
                  </button>
                  <button onClick={() => setCurrentTab('users')} className={`px-4 py-1.5 rounded-md text-xs font-medium tracking-wide transition ${currentTab === 'users' ? 'bg-[#e8c874] text-[#16304e] shadow-sm font-semibold' : 'text-blue-100 hover:text-white'}`}>Users</button>
                </>
              )}
            </div>

            <div className="flex items-center space-x-2">
              {role !== 'public' ? (
                <>
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-[#e8c874] text-[#16304e] px-2.5 py-1 rounded">{role}: {username}</span>
                  {canAdd && (
                    <button onClick={openAddModal} className="bg-[#e8c874] text-[#16304e] px-4 py-2 rounded-lg text-xs font-bold tracking-wide shadow hover:bg-yellow-200 transition">
                      + Add Student
                    </button>
                  )}
                  {canEdit && (
                    <button onClick={() => { setBulkFilter('missing'); setBulkSearch(''); setIsBulkPhotoOpen(true); }} className="bg-blue-500 text-white px-3 py-2 rounded-lg text-xs font-bold tracking-wide shadow hover:bg-blue-600 transition">
                      📸 Bulk Photos
                    </button>
                  )}
                  <button
                    onClick={() => { setChangePasswordError(''); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setIsChangePasswordOpen(true); }}
                    className="bg-[#e8c874]/20 text-[#e8c874] px-3 py-2 rounded-lg text-xs font-bold border border-[#e8c874]/40 hover:bg-[#e8c874]/30 transition"
                    title="Change your password"
                  >
                    🔑
                  </button>
                  <button onClick={handleLogout} className="bg-red-500/20 text-red-100 px-3 py-2 rounded-lg text-xs font-medium border border-red-400/40 hover:bg-red-500/30 transition">
                    Logout
                  </button>
                </>
              ) : (
                <button onClick={() => { setLoginError(''); setLoginUser(''); setLoginPass(''); setIsLoginModalOpen(true); }} className="bg-[#e8c874] text-[#16304e] px-4 py-2 rounded-lg text-xs font-bold tracking-wide shadow hover:bg-yellow-200 transition">
                  Login
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto p-4 mt-6 space-y-6">
          
          {/* BIRTHDAY BANNERS */}
          {(gregorianBirthdays.length > 0 || hijriBirthdays.length > 0) && (
            <div className="bg-gradient-to-r from-amber-50 to-yellow-50 border-2 border-[#e8c874] rounded-2xl shadow-sm overflow-hidden">
              <div className="px-5 py-3 flex justify-between items-center bg-gradient-to-r from-[#e8c874]/30 to-yellow-100/50 border-b border-[#e8c874]/60">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xl">🎂</span>
                  <h3 className="text-sm font-bold text-[#16304e] tracking-wide">Birthdays this month</h3>
                  {gregorianBirthdays.length > 0 && (
                    <span className="text-[10px] font-bold bg-[#16304e] text-[#e8c874] px-2 py-0.5 rounded-full">Gregorian: {gregorianBirthdays.length}</span>
                  )}
                  {hijriBirthdays.length > 0 && (
                    <span className="text-[10px] font-bold bg-emerald-700 text-white px-2 py-0.5 rounded-full">Hijri: {hijriBirthdays.length}</span>
                  )}
                </div>
                <button onClick={() => setShowBirthdays(!showBirthdays)} className="text-xs font-semibold text-[#16304e] hover:text-blue-900 underline">
                  {showBirthdays ? 'Hide' : 'Show'}
                </button>
              </div>
              {showBirthdays && (
                <div className="p-4 space-y-4">
                  {gregorianBirthdays.length > 0 && (
                    <div>
                      <p className="text-[11px] font-bold text-[#16304e] uppercase tracking-wider mb-2 px-1">📅 Gregorian — {currentGregorianMonth}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {gregorianBirthdays.map(({ student, day, turningAge }) => {
                          const today = new Date();
                          const isToday = day === today.getDate();
                          const hAge = calculateHijriAge(student.date_of_birth);
                          return (
                            <div key={student.id} className={`flex items-center space-x-3 p-3 rounded-xl border ${isToday ? 'bg-yellow-100 border-[#e8c874] shadow-md' : 'bg-white/90 border-[#e8c874]/40'}`}>
                              {student.photo_url ? (
                                <img src={student.photo_url} alt={student.full_name} className="w-11 h-11 rounded-full object-cover ring-2 ring-[#e8c874] shrink-0" />
                              ) : (
                                <div className="w-11 h-11 rounded-full bg-[#16304e] text-[#e8c874] flex items-center justify-center font-bold text-base ring-2 ring-[#e8c874] shrink-0">{student.full_name.charAt(0)}</div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-[#16304e] truncate">{student.full_name}</p>
                                <p className="text-[11px] text-slate-600 font-light">
                                  <span className="font-bold text-[#16304e]">{day} {currentGregorianMonth}</span> • Turns <span className="font-bold text-amber-700">{turningAge}</span>
                                  {isToday && <span className="ml-1.5 text-[9px] font-black text-white bg-[#16304e] px-1.5 py-0.5 rounded">TODAY 🎉</span>}
                                </p>
                                <p className="text-[10px] text-slate-400">{student.room_no} • {student.building} • Hijri: {hAge?.text}</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {hijriBirthdays.length > 0 && (
                    <div>
                      <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider mb-2 px-1">🌙 Hijri — <span className="font-hijri-ltr">{currentHijriMonth}</span></p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {hijriBirthdays.map(({ student, day, turningAge }) => {
                          const today = moment();
                          const isToday = day === today.iDate();
                          const gAge = calculateAge(student.date_of_birth);
                          return (
                            <div key={student.id} className={`flex items-center space-x-3 p-3 rounded-xl border ${isToday ? 'bg-emerald-100 border-emerald-500 shadow-md' : 'bg-white/90 border-emerald-300/60'}`}>
                              {student.photo_url ? (
                                <img src={student.photo_url} alt={student.full_name} className="w-11 h-11 rounded-full object-cover ring-2 ring-emerald-500 shrink-0" />
                              ) : (
                                <div className="w-11 h-11 rounded-full bg-emerald-700 text-white flex items-center justify-center font-bold text-base ring-2 ring-emerald-400 shrink-0">{student.full_name.charAt(0)}</div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-emerald-900 truncate">{student.full_name}</p>
                                <p className="text-[11px] text-slate-600 font-light">
                                  <span className="font-bold text-emerald-700 font-hijri-ltr">{day} {HIJRI_MONTHS_AR[moment().iMonth() + 1]}</span> • Turns <span className="font-bold text-emerald-800">{turningAge}</span>
                                  {isToday && <span className="ml-1.5 text-[9px] font-black text-white bg-emerald-700 px-1.5 py-0.5 rounded">TODAY 🎉</span>}
                                </p>
                                <p className="text-[10px] text-slate-400">{student.room_no} • {student.building} • Greg: {gAge?.text}</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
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
                <div className="bg-white/85 backdrop-blur-md p-6 rounded-2xl shadow-sm border border-[#16304e]/20">
                  <p className="text-slate-400 text-[10px] font-semibold uppercase tracking-widest mb-2">Total Capacity</p>
                  <p className="text-4xl font-light text-[#16304e]">{totalBeds} <span className="text-sm font-light text-slate-400">beds</span></p>
                </div>
                <div className="bg-white/85 backdrop-blur-md p-6 rounded-2xl shadow-sm border border-[#16304e]/20 border-l-4 border-l-red-500">
                  <p className="text-slate-400 text-[10px] font-semibold uppercase tracking-widest mb-2">Occupied</p>
                  <p className="text-4xl font-light text-red-600">{occupiedBeds} <span className="text-sm font-light text-slate-400">beds</span></p>
                </div>
                <div className="bg-white/85 backdrop-blur-md p-6 rounded-2xl shadow-sm border border-[#16304e]/20 border-l-4 border-l-[#e8c874]">
                  <p className="text-slate-400 text-[10px] font-semibold uppercase tracking-widest mb-2">Available</p>
                  <p className="text-4xl font-light text-emerald-600">{emptyBeds} <span className="text-sm font-light text-slate-400">beds</span></p>
                </div>
              </div>

              <div className="space-y-3 pt-4">
                <div className="flex justify-between items-center flex-wrap gap-3">
                  <h2 className="text-xl font-semibold tracking-wide text-[#16304e]">Building Layout</h2>
                  <div className="flex bg-[#16304e]/10 p-1 rounded-lg">
                    <button onClick={() => setViewMode('list')} className={`px-4 py-1.5 rounded-md text-xs font-semibold tracking-wide transition ${viewMode === 'list' ? 'bg-[#16304e] text-white shadow-sm' : 'text-[#16304e] hover:bg-white/50'}`}>Occupants Grid</button>
                    <button onClick={() => setViewMode('grid')} className={`px-4 py-1.5 rounded-md text-xs font-semibold tracking-wide transition ${viewMode === 'grid' ? 'bg-[#16304e] text-white shadow-sm' : 'text-[#16304e] hover:bg-white/50'}`}>Room Details</button>
                  </div>
                </div>

                <div className="bg-white/70 backdrop-blur-sm p-2.5 rounded-xl border border-[#16304e]/15">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#16304e]/70 mb-2 px-1">Filter by Building</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(['ALL', 'B5', 'C2', 'B6'] as const).map(b => (
                      <button key={b} onClick={() => setOccupancyBuildingFilter(b)} className={`w-full text-center px-3 py-2 rounded-lg text-xs font-bold tracking-wide transition border-2 ${occupancyBuildingFilter === b ? 'bg-[#16304e] text-[#e8c874] border-[#16304e] shadow-sm' : 'bg-white text-[#16304e] border-[#16304e]/20 hover:border-[#e8c874]'}`}>
                        {b === 'ALL' ? 'All Buildings' : b === 'B6' ? 'B6 (Girls)' : `${b} (Boys)`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* OCCUPANTS GRID */}
              {viewMode === 'list' && buildingsToShow.map((building) => {
                const buildingBeds = beds.filter((b) => b.building === building);
                if (buildingBeds.length === 0) return null;
                const flats = Array.from(new Set(buildingBeds.map((b) => b.flat_no))).sort();

                return (
                  <div key={building} className="bg-white/70 backdrop-blur-md p-6 rounded-2xl shadow-md border-2 border-[#16304e]/60 mb-6">
                    <h3 className="text-xl font-bold tracking-wide mb-5 text-[#16304e] border-b-2 border-[#e8c874] pb-2 flex items-center">
                      {building} Occupants 
                      <span className="ml-3 text-[10px] font-bold uppercase tracking-widest text-[#16304e] bg-[#e8c874] px-2.5 py-0.5 rounded-full">{building === 'B6' ? 'Girls Maskan' : 'Boys Maskan'}</span>
                    </h3>

                    <div className="space-y-6">
                      {flats.map(flatNo => {
                        const flatBeds = buildingBeds.filter(b => b.flat_no === flatNo);
                        const roomsInFlat = Array.from(new Set(flatBeds.map(b => b.room_no))).sort();
                        const flatOccupied = flatBeds.filter(b => b.status === 'occupied').length;

                        return (
                          <div key={flatNo} className="border-2 border-[#16304e]/70 rounded-xl overflow-hidden bg-white/85 shadow-md">
                            <div className="bg-gradient-to-r from-[#16304e] to-[#1e3a5f] text-white px-4 py-3 flex justify-between items-center">
                              <h4 className="text-base font-bold tracking-wide">Flat {flatNo}</h4>
                              <span className="text-[11px] font-bold bg-[#e8c874] text-[#16304e] px-3 py-1 rounded-full">{flatOccupied}/{flatBeds.length} Occupied</span>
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
                                  <div key={roomNo} className={`p-3 rounded-lg border-2 ${isSingle ? 'border-[#e8c874] bg-amber-50/40' : 'border-[#16304e]/25 bg-white'}`}>
                                    <div className="flex justify-between items-center mb-2.5">
                                      <div className="flex items-center space-x-2">
                                        <span className="text-base font-extrabold text-[#16304e]">{roomNo}</span>
                                        {isSingle && <span className="text-[9px] font-bold uppercase tracking-wider text-[#16304e] bg-[#e8c874] px-2 py-0.5 rounded">Single</span>}
                                      </div>
                                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${isFullRoom ? 'bg-red-100 text-red-700' : isEmptyRoom ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{occupiedCount}/{roomBeds.length}</span>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                      {enrichedBeds.map(bed => {
                                        const s = bed.student;
                                        if (bed.status === 'occupied' && s) {
                                          const hAge = calculateHijriAge(s.date_of_birth);
                                          return (
                                            <div key={bed.id} onClick={() => openProfileModal(bed)} className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-gradient-to-br from-white to-blue-50/50 border-2 border-[#16304e]/30 shadow-sm cursor-pointer transition-all hover:shadow-lg hover:border-[#e8c874]">
                                              <div className="flex items-center space-x-3 min-w-0 flex-1">
                                                {s.photo_url ? <img src={s.photo_url} alt={s.full_name} className="w-12 h-12 rounded-full object-cover ring-2 ring-[#e8c874] ring-offset-1 shrink-0" /> : <div className="w-12 h-12 rounded-full bg-[#16304e] text-[#e8c874] flex items-center justify-center font-bold text-base ring-2 ring-[#e8c874] ring-offset-1 shrink-0">{s.full_name.charAt(0)}</div>}
                                                <div className="min-w-0 flex-1">
                                                  <p className="text-xs font-semibold text-[#16304e] break-words leading-snug">{s.full_name}</p>
                                                  <p className="text-[10px] text-slate-600 font-light mt-1">
                                                    Laundry: <span className="font-bold text-[#16304e]">#{s.laundry_no}</span>
                                                    {hAge && <span className="ml-1.5 text-emerald-700 font-bold">• {hAge.text} (Hijri)</span>}
                                                  </p>
                                                </div>
                                              </div>
                                              <span className="px-2 py-1 bg-[#16304e] text-[#e8c874] text-[10px] font-black rounded-md shrink-0">{bed.bed_no}</span>
                                            </div>
                                          );
                                        } else {
                                          return (
                                            <div key={bed.id} className="flex items-center justify-between p-2.5 rounded-xl bg-[#e8c874]/10 border-2 border-dashed border-[#e8c874] min-h-[64px]">
                                              <span className="text-xs text-[#16304e] font-medium">Empty Space</span>
                                              <span className="px-2.5 py-1 bg-white border-2 border-[#e8c874] text-[#16304e] text-[11px] font-bold rounded-md">{bed.bed_no}</span>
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
              {viewMode === 'grid' && buildingsToShow.map((building) => {
                const buildingBeds = beds.filter((b) => b.building === building);
                if (buildingBeds.length === 0) return null;
                const flats = Array.from(new Set(buildingBeds.map((b) => b.flat_no))).sort();

                return (
                  <div key={building} className="bg-white/70 backdrop-blur-md p-6 rounded-2xl shadow-md border-2 border-[#16304e]/60 mb-6">
                    <h3 className="text-2xl font-bold tracking-wide mb-6 text-[#16304e] border-b-2 border-[#e8c874] pb-3 flex items-center">
                      {building} <span className="ml-3 text-xs font-bold uppercase tracking-widest text-[#16304e] bg-[#e8c874] px-3 py-1 rounded-full">{building === 'B6' ? 'Girls Maskan' : 'Boys Maskan'}</span>
                    </h3>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {flats.map((flatNo) => {
                        const flatBeds = buildingBeds.filter((b) => b.flat_no === flatNo);
                        const roomsInFlat = Array.from(new Set(flatBeds.map((b) => b.room_no))).sort();
                        const flatOccupied = flatBeds.filter(b => b.status === 'occupied').length;

                        return (
                          <div key={flatNo} className="border-2 border-[#16304e]/70 rounded-2xl overflow-hidden bg-white/85 shadow-md">
                            <div className="bg-gradient-to-r from-[#16304e] to-[#1e3a5f] text-white px-5 py-3.5 flex justify-between items-center">
                              <h4 className="text-xl font-bold tracking-wide text-[#e8c874]">Flat {flatNo}</h4>
                              <span className="text-xs font-bold text-[#16304e] bg-[#e8c874] px-3 py-1 rounded-full shadow-sm">{flatOccupied}/{flatBeds.length} Occupied</span>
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
                                  <div key={roomNo} className={`p-3.5 rounded-xl border-2 flex flex-col shadow-sm ${isLastOddRoom ? 'sm:col-span-2' : ''} ${isSingle ? 'border-[#e8c874] bg-amber-50/40' : 'border-[#16304e]/30 bg-white/80'}`}>
                                    <div className="flex justify-between items-center mb-3 pb-2 border-b border-[#16304e]/20">
                                      <span className="text-base font-extrabold text-[#16304e] tracking-wide">{roomNo}</span>
                                      <div className="flex items-center space-x-2">
                                        {isSingle && <span className="text-[10px] font-bold uppercase tracking-wider text-[#16304e] bg-[#e8c874] px-2 py-0.5 rounded">Single</span>}
                                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${isFullRoom ? 'bg-red-100 text-red-700' : isEmptyRoom ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{occupiedCount}/{roomBeds.length}</span>
                                      </div>
                                    </div>

                                    <div className={`space-y-2.5 flex-1 flex flex-col justify-start ${isSingle && isLastOddRoom ? 'sm:max-w-md' : ''}`}>
                                      {enrichedBeds.map((bed) => {
                                        const s = bed.student;
                                        if (bed.status === 'occupied' && s) {
                                          const hAge = calculateHijriAge(s.date_of_birth);
                                          return (
                                            <div key={bed.id} onClick={() => openProfileModal(bed)} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gradient-to-br from-white to-blue-50/50 border-2 border-[#16304e]/30 shadow-sm cursor-pointer transition-all hover:shadow-lg hover:border-[#e8c874] min-h-[76px]">
                                              <div className="flex items-center space-x-3 min-w-0 flex-1">
                                                {s.photo_url ? <img src={s.photo_url} alt={s.full_name} className="w-12 h-12 rounded-full object-cover ring-2 ring-[#e8c874] ring-offset-1 shrink-0" /> : <div className="w-12 h-12 rounded-full bg-[#16304e] text-[#e8c874] flex items-center justify-center font-bold text-base ring-2 ring-[#e8c874] ring-offset-1 shrink-0">{s.full_name.charAt(0)}</div>}
                                                <div className="min-w-0 flex-1">
                                                  <p className="text-xs font-semibold text-[#16304e] whitespace-normal break-words leading-snug">{s.full_name}</p>
                                                  <p className="text-[11px] text-slate-600 font-light mt-1">
                                                    Laundry: <span className="font-bold text-[#16304e]">#{s.laundry_no}</span>
                                                    {hAge && <span className="ml-1.5 text-emerald-700 font-bold">• {hAge.text} (Hijri)</span>}
                                                  </p>
                                                </div>
                                              </div>
                                              <span className="px-2.5 py-1 bg-[#16304e] text-[#e8c874] text-[10px] font-black rounded-md shrink-0">Bed {bed.bed_no}</span>
                                            </div>
                                          );
                                        } else {
                                          return (
                                            <div key={bed.id} className="flex items-center justify-between p-3 rounded-xl bg-[#e8c874]/10 border-2 border-dashed border-[#e8c874] min-h-[76px]">
                                              <span className="text-xs text-[#16304e] font-medium">Empty Space</span>
                                              <span className="px-2.5 py-1 bg-white border-2 border-[#e8c874] text-[#16304e] text-[11px] font-bold rounded-md">Bed {bed.bed_no}</span>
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
            <div className="bg-white/80 backdrop-blur-md rounded-2xl shadow-md border-2 border-[#16304e]/60 overflow-hidden">
              <div className="p-5 border-b border-[#16304e]/30 bg-gradient-to-r from-[#16304e] to-[#1e3a5f] text-white flex flex-col md:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-bold tracking-wide text-[#e8c874]">
                    Active Students
                    <span className="text-xs font-bold bg-[#e8c874] text-[#16304e] px-2.5 py-1 rounded-full ml-2">{filteredStudents.length}</span>
                  </h2>
                </div>
                
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
                  <div className="flex bg-[#0f243a]/70 p-1 rounded-lg">
                    {(['ALL', 'B5', 'C2', 'B6'] as const).map(b => (
                      <button key={b} onClick={() => setStudentBuildingFilter(b)} className={`px-3 py-1 rounded-md text-xs font-semibold transition ${studentBuildingFilter === b ? 'bg-[#e8c874] text-[#16304e] shadow-sm' : 'text-blue-100 hover:text-white'}`}>
                        {b === 'ALL' ? 'All' : b === 'B6' ? 'B6 (Girls)' : `${b} (Boys)`}
                      </button>
                    ))}
                  </div>
                  <input type="text" placeholder="Search Name, ITS, or Laundry No..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="border border-blue-200/50 rounded-lg px-4 py-2 text-sm font-light w-full md:w-64 focus:ring-2 focus:ring-[#e8c874] focus:outline-none bg-white text-[#16304e]" />
                </div>
              </div>

              <div className="px-5 py-3 border-b border-[#16304e]/20 bg-blue-50/50 flex justify-between items-center flex-wrap gap-2">
                <span className="text-xs text-slate-600 font-medium">Exporting <span className="font-bold text-[#16304e]">{filteredStudents.length}</span> students ({studentBuildingFilter === 'ALL' ? 'All Buildings' : studentBuildingFilter})</span>
                <div className="flex gap-2">
                  <button onClick={handleExportCSV} className="px-3 py-1.5 bg-white text-[#16304e] border-2 border-[#16304e]/30 rounded-lg text-xs font-semibold hover:bg-blue-50 transition">⬇ Export CSV</button>
                  <button onClick={handleExportExcel} className="px-3 py-1.5 bg-white text-[#16304e] border-2 border-[#16304e]/30 rounded-lg text-xs font-semibold hover:bg-blue-50 transition">⬇ Export Excel</button>
                  <button onClick={handleExportPDF} className="px-3 py-1.5 bg-white text-[#16304e] border-2 border-[#16304e]/30 rounded-lg text-xs font-semibold hover:bg-blue-50 transition">⬇ Export PDF</button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#16304e]/5 text-[#16304e] text-[10px] uppercase tracking-widest border-b border-[#16304e]/20">
                      <th className="p-3 font-bold">Student</th>
                      <th className="p-3 font-bold">ITS No</th>
                      <th className="p-3 font-bold">Laundry</th>
                      <th className="p-3 font-bold">Email</th>
                      <th className="p-3 font-bold">WhatsApp</th>
                      <th className="p-3 font-bold">DOB / Age</th>
                      <th className="p-3 font-bold">Room / Bed</th>
                      <th className="p-3 font-bold">Phone</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {filteredStudents.map(s => {
                      const hAge = calculateHijriAge(s.date_of_birth);
                      const gAge = calculateAge(s.date_of_birth);
                      return (
                        <tr key={s.id} className="hover:bg-blue-50/50 transition">
                          <td className="p-3 flex items-center space-x-2">
                            {s.photo_url ? <img src={s.photo_url} alt={s.full_name} className="w-10 h-10 rounded-full object-cover ring-2 ring-[#e8c874] shadow-sm shrink-0" /> : <div className="w-10 h-10 rounded-full bg-[#16304e] text-[#e8c874] flex items-center justify-center font-bold text-sm ring-2 ring-[#e8c874] shadow-sm shrink-0">{s.full_name.charAt(0)}</div>}
                            <span className="font-semibold text-[#16304e] text-xs tracking-wide">{s.full_name}</span>
                          </td>
                          <td className="p-3 text-slate-600 font-medium text-xs">{s.its_no}</td>
                          <td className="p-3"><span className="bg-[#e8c874]/40 text-[#16304e] px-2 py-1 rounded-md font-bold text-xs border border-[#e8c874]">#{s.laundry_no}</span></td>
                          <td className="p-3 text-slate-600 text-xs">
                            {s.email ? <a href={`mailto:${s.email}`} className="text-blue-700 hover:underline">{s.email}</a> : <span className="text-slate-300">-</span>}
                          </td>
                          <td className="p-3 text-slate-600 text-xs">
                            {s.whatsapp ? <a href={`https://wa.me/${formatWhatsAppNumber(s.whatsapp)}`} target="_blank" rel="noopener noreferrer" className="text-emerald-700 hover:underline">{s.whatsapp}</a> : <span className="text-slate-300">-</span>}
                          </td>
                          <td className="p-3 text-slate-600 text-xs">
                            {s.date_of_birth ? (
                              <>
                                <div className="text-emerald-800 font-medium font-hijri-ltr">🌙 {formatHijriDate(s.date_of_birth)} {hAge && <span className="text-[10px]">({hAge.text})</span>}</div>
                                <div className="text-slate-500 text-[10px] mt-0.5">📅 {formatGregorianDate(s.date_of_birth)} {gAge && <span>({gAge.text})</span>}</div>
                              </>
                            ) : <span className="text-slate-300">-</span>}
                          </td>
                          <td className="p-3 text-slate-600 font-medium text-xs">{s.room_no} <span className="text-slate-400">•</span> {s.bed_no}</td>
                          <td className="p-3 text-slate-600 text-xs">{s.phone || '-'}</td>
                        </tr>
                      );
                    })}
                    {filteredStudents.length === 0 && (
                      <tr><td colSpan={8} className="p-10 text-center text-slate-400 font-light">No students found matching your filter/search.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* HISTORY TAB */}
          {currentTab === 'history' && isAdmin && (
            <div className="space-y-6">
              <div className="bg-gradient-to-r from-[#16304e] to-[#1e3a5f] text-white rounded-2xl shadow-md border-2 border-[#16304e]/60 overflow-hidden">
                <div className="p-5">
                  <h2 className="text-lg font-bold tracking-wide text-[#e8c874] mb-1">🔍 Recall by ITS No</h2>
                  <p className="text-xs text-blue-200 mb-4">Enter ITS number of a suspended or left student — their full record will be loaded and ready to resume.</p>
                  <div className="flex gap-2 flex-wrap">
                    <input type="text" placeholder="Enter ITS No or name..." value={recallSearch} onChange={(e) => setRecallSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleRecallSearch()} className="flex-1 min-w-[240px] border-2 border-[#e8c874] rounded-lg px-4 py-2.5 text-sm text-[#16304e] bg-white focus:outline-none" />
                    <button onClick={handleRecallSearch} className="bg-[#e8c874] text-[#16304e] px-5 py-2.5 rounded-lg text-sm font-bold shadow hover:bg-yellow-200 transition">Search & Load</button>
                  </div>
                </div>
              </div>

              {recallStudent && (
                <div className="bg-white rounded-2xl shadow-xl border-2 border-emerald-500 overflow-hidden">
                  <div className="p-4 bg-emerald-50 border-b border-emerald-200 flex justify-between items-center">
                    <h3 className="text-base font-bold text-emerald-900">✅ Found Student — Ready to Resume</h3>
                    <button onClick={() => { setRecallStudent(null); setRecallBedId(''); }} className="text-slate-400 hover:text-slate-600 text-2xl font-light">&times;</button>
                  </div>
                  <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="flex flex-col items-center">
                      {recallStudent.photo_url ? <img src={recallStudent.photo_url} alt={recallStudent.full_name} className="w-28 h-28 rounded-full object-cover border-4 border-[#e8c874] shadow-lg" /> : <div className="w-28 h-28 rounded-full bg-[#16304e] text-[#e8c874] flex items-center justify-center font-bold text-5xl border-4 border-[#e8c874] shadow-lg">{recallStudent.full_name.charAt(0)}</div>}
                    </div>
                    <div className="md:col-span-2 space-y-2">
                      <h2 className="text-xl font-bold text-[#16304e]">{recallStudent.full_name}</h2>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                        <div><span className="text-slate-500">ITS:</span> <span className="font-bold text-[#16304e]">{recallStudent.its_no}</span></div>
                        <div><span className="text-slate-500">Laundry #:</span> <span className="font-bold text-emerald-700">#{recallStudent.laundry_no}</span> <span className="text-emerald-600 font-bold">(reserved)</span></div>
                        <div><span className="text-slate-500">Status:</span> <span className="font-bold capitalize text-amber-700">{recallStudent.status}</span></div>
                        {recallStudent.leave_date && <div><span className="text-slate-500">Left on:</span> <span className="font-bold">{formatGregorianDate(recallStudent.leave_date)}</span></div>}
                        <div><span className="text-slate-500">Previous Room:</span> <span className="font-bold">{recallStudent.room_no}</span></div>
                        <div><span className="text-slate-500">Previous Bed:</span> <span className="font-bold">{recallStudent.bed_no}</span></div>
                        <div><span className="text-slate-500">Phone:</span> <span className="font-bold">{recallStudent.phone || 'N/A'}</span></div>
                        <div><span className="text-slate-500">Email:</span> <span className="font-bold">{recallStudent.email || 'N/A'}</span></div>
                      </div>
                    </div>
                  </div>
                  <div className="p-5 border-t border-slate-200 bg-blue-50/40">
                    <label className="block text-sm font-semibold text-[#16304e] mb-2">Allot New Bed for {recallStudent.full_name}</label>
                    <div className="flex gap-2 flex-wrap">
                      <select value={recallBedId} onChange={(e) => setRecallBedId(e.target.value)} className="flex-1 min-w-[240px] border-2 border-[#16304e]/30 rounded-lg px-3 py-2.5 text-sm bg-white focus:ring-2 focus:ring-[#e8c874] focus:outline-none">
                        <option value="">-- Select an empty bed --</option>
                        {emptyBedsList.filter(bed => {
                          const studentGender = getGenderFromBuilding(recallStudent.building);
                          if (!studentGender) return true;
                          const bedGender = getGenderFromBuilding(bed.building);
                          return bedGender === studentGender;
                        }).map(bed => (
                          <option key={bed.id} value={bed.id}>{bed.flat_no} - {bed.room_no} - Bed {bed.bed_no}</option>
                        ))}
                      </select>
                      <button onClick={handleRecallResume} disabled={!recallBedId || isSubmitting} className="bg-emerald-600 text-white px-6 py-2.5 rounded-lg text-sm font-bold shadow hover:bg-emerald-700 disabled:opacity-50 transition">
                        {isSubmitting ? 'Resuming...' : '✅ Resume Student'}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-2">
                      Only beds from <strong>{getGenderFromBuilding(recallStudent.building) === 'girls' ? 'B6 (Girls)' : 'B5 / C2 (Boys)'}</strong> are shown based on the student's gender.
                    </p>
                  </div>
                </div>
              )}

              <div className="bg-white/80 backdrop-blur-md rounded-2xl shadow-md border-2 border-[#16304e]/60 overflow-hidden">
                <div className="p-5 border-b border-[#16304e]/30 bg-gradient-to-r from-[#16304e] to-[#1e3a5f] text-white">
                  <h2 className="text-lg font-bold tracking-wide text-[#e8c874]">Student History <span className="text-xs font-bold bg-[#e8c874] text-[#16304e] px-2.5 py-1 rounded-full ml-2">{inactiveStudents.length}</span></h2>
                  <p className="text-xs text-blue-200 mt-1">All suspended and left students. Laundry numbers stay reserved forever.</p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#16304e]/5 text-[#16304e] text-[10px] uppercase tracking-widest border-b border-[#16304e]/20">
                        <th className="p-4 font-bold">Student</th>
                        <th className="p-4 font-bold">ITS No</th>
                        <th className="p-4 font-bold">Laundry No</th>
                        <th className="p-4 font-bold">Status</th>
                        <th className="p-4 font-bold">Last Room</th>
                        <th className="p-4 font-bold">Left Date</th>
                        <th className="p-4 font-bold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70">
                      {inactiveStudents.map(s => (
                        <tr key={s.id} className="hover:bg-blue-50/50 transition">
                          <td className="p-4 flex items-center space-x-3">
                            {s.photo_url ? <img src={s.photo_url} alt={s.full_name} className="w-10 h-10 rounded-full object-cover opacity-80" /> : <div className="w-10 h-10 rounded-full bg-slate-400 text-white flex items-center justify-center font-bold text-sm">{s.full_name.charAt(0)}</div>}
                            <span className="font-semibold text-slate-600 text-sm">{s.full_name}</span>
                          </td>
                          <td className="p-4 text-slate-500 font-medium text-sm">{s.its_no}</td>
                          <td className="p-4"><span className="bg-slate-200 text-slate-700 px-2 py-1 rounded-md font-bold text-xs">#{s.laundry_no}</span></td>
                          <td className="p-4"><span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase ${s.status === 'suspended' ? 'bg-amber-100 text-amber-700' : 'bg-slate-200 text-slate-700'}`}>{s.status}</span></td>
                          <td className="p-4 text-slate-500 text-xs">{s.room_no} • Bed {s.bed_no}</td>
                          <td className="p-4 text-slate-500 text-xs">{s.leave_date ? formatGregorianDate(s.leave_date) : '-'}</td>
                          <td className="p-4">
                            <button onClick={() => { setRecallSearch(s.its_no); setRecallStudent(s); setRecallBedId(''); }} className="text-xs text-emerald-700 hover:text-emerald-900 font-bold underline">Resume</button>
                          </td>
                        </tr>
                      ))}
                      {inactiveStudents.length === 0 && (
                        <tr><td colSpan={7} className="p-10 text-center text-slate-400 font-light">No suspended or left students yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {currentTab === 'users' && role === 'admin' && (
            <div className="bg-white/80 backdrop-blur-md rounded-2xl shadow-md border-2 border-[#16304e]/60 overflow-hidden">
              <div className="p-5 border-b border-[#16304e]/30 bg-gradient-to-r from-[#16304e] to-[#1e3a5f] text-white">
                <h2 className="text-lg font-bold tracking-wide text-[#e8c874]">Manage Users</h2>
              </div>

              <div className="p-5 border-b border-[#16304e]/20 bg-blue-50/40">
                <h3 className="text-sm font-bold text-[#16304e] mb-3">Create New User</h3>
                <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <input required type="text" placeholder="Username" value={newUser.username} onChange={e => setNewUser({...newUser, username: e.target.value})} className="border border-[#16304e]/30 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#e8c874] focus:outline-none bg-white" />
                  <input required type="password" placeholder="Password" value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})} className="border border-[#16304e]/30 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#e8c874] focus:outline-none bg-white" />
                  <select value={newUser.role} onChange={e => setNewUser({...newUser, role: e.target.value})} className="border border-[#16304e]/30 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-[#e8c874] focus:outline-none">
                    <option value="user">User (Add bed only)</option>
                    <option value="admin">Admin (Full access)</option>
                  </select>
                  <button type="submit" className="bg-[#16304e] text-[#e8c874] font-bold text-sm rounded-lg hover:bg-[#1e3a5f] px-4 py-2 shadow">+ Create</button>
                </form>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#16304e]/5 text-[#16304e] text-[10px] uppercase tracking-widest border-b border-[#16304e]/20">
                      <th className="p-4 font-bold">Username</th>
                      <th className="p-4 font-bold">Role</th>
                      <th className="p-4 font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {users.map(u => (
                      <tr key={u.id} className="hover:bg-blue-50/50">
                        <td className="p-4 font-semibold text-[#16304e] text-sm">{u.username}</td>
                        <td className="p-4"><span className={`px-2.5 py-1 rounded text-xs font-bold ${u.role === 'admin' ? 'bg-[#16304e] text-[#e8c874]' : 'bg-blue-100 text-blue-800'}`}>{u.role}</span></td>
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
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 max-h-[calc(100vh-2rem)] overflow-y-auto border-2 border-[#16304e]/40 my-4 sm:my-8">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold tracking-wide text-[#16304e]">{editingStudentId ? 'Edit Student Profile' : 'Add New Student'}</h2>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 text-2xl font-light">&times;</button>
              </div>
              {errorMsg && <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-4 text-sm font-medium border border-red-200">{errorMsg}</div>}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex justify-center mb-4">
                  <div className="w-28 h-28 rounded-full border-2 border-dashed border-[#e8c874] flex items-center justify-center bg-amber-50/50 relative overflow-hidden">
                    {photoPreviewUrl ? <img src={photoPreviewUrl} className="w-full h-full object-cover" /> : existingPhotoUrl ? <img src={existingPhotoUrl} className="w-full h-full object-cover" /> : <span className="text-[10px] text-[#16304e] font-medium text-center px-2">Upload Photo</span>}
                    <input type="file" accept="image/*" onChange={(e) => handlePhotoSelect(e)} className="absolute inset-0 opacity-0 cursor-pointer" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">ITS Number</label>
                    <input required type="text" value={formData.its_no} onChange={e => setFormData({...formData, its_no: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">Full Name</label>
                    <input required type="text" value={formData.full_name} onChange={e => setFormData({...formData, full_name: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">Email</label>
                    <input type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} placeholder="student@example.com" className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">WhatsApp</label>
                    <input type="tel" value={formData.whatsapp} onChange={e => setFormData({...formData, whatsapp: e.target.value})} placeholder="+91 98765 43210" className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">Date of Birth (Gregorian)</label>
                    <input type="date" value={formData.date_of_birth} onChange={e => setFormData({...formData, date_of_birth: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                    {formData.date_of_birth && (
                      <div className="text-[11px] mt-1 space-y-0.5">
                        <p className="text-emerald-700 font-bold font-hijri-ltr">🌙 Hijri: {formatHijriDate(formData.date_of_birth)} • {calculateHijriAge(formData.date_of_birth)?.text}</p>
                        <p className="text-slate-600 font-medium">📅 Gregorian: {formatGregorianDate(formData.date_of_birth)} • {calculateAge(formData.date_of_birth)?.text}</p>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">City</label>
                    <input type="text" value={formData.city} onChange={e => setFormData({...formData, city: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">Phone</label>
                    <input type="tel" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">Parent Name</label>
                    <input type="text" value={formData.parent_name} onChange={e => setFormData({...formData, parent_name: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">Parent Phone</label>
                  <input type="tel" value={formData.parent_phone} onChange={e => setFormData({...formData, parent_phone: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                </div>
                {!editingStudentId && (
                  <div>
                    <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">Allot Bed</label>
                    <select required value={formData.selected_bed} onChange={e => setFormData({...formData, selected_bed: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none bg-white">
                      <option value="">-- Select an empty bed --</option>
                      {emptyBedsList.map(bed => <option key={bed.id} value={bed.id}>{bed.flat_no} - {bed.room_no} - Bed {bed.bed_no}</option>)}
                    </select>
                  </div>
                )}
                <div className="pt-6 flex justify-end space-x-3">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="px-5 py-2.5 border border-slate-300 rounded-lg text-slate-700 font-medium text-sm hover:bg-slate-50 transition">Cancel</button>
                  <button type="submit" disabled={isSubmitting} className="px-5 py-2.5 bg-[#16304e] text-[#e8c874] font-bold text-sm tracking-wide rounded-lg hover:bg-[#1e3a5f] disabled:opacity-50 transition shadow">
                    {isSubmitting ? 'Saving...' : (editingStudentId ? 'Update Profile' : 'Save & Allot Bed')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* CROP MODAL */}
        {isCropModalOpen && rawImageUrl && (
          <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 z-[60] overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border-2 border-[#16304e]/40 my-4 sm:my-8">
              <div className="p-4 border-b border-slate-200 flex justify-between items-center">
                <h3 className="text-base font-bold text-[#16304e]">{cropTargetStudent ? `Photo for ${cropTargetStudent.full_name}` : 'Adjust Photo'}</h3>
                <button onClick={() => { setIsCropModalOpen(false); URL.revokeObjectURL(rawImageUrl); setRawImageUrl(''); setCropTargetStudent(null); setCroppedAreaPixels(null); }} className="text-slate-400 hover:text-slate-600 text-2xl font-light">&times;</button>
              </div>
              <div className="relative w-full h-72 bg-slate-900">
                <Cropper image={rawImageUrl} crop={crop} zoom={zoom} aspect={1} cropShape="round" showGrid={false} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={onCropComplete} />
              </div>
              <div className="p-4 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-[#16304e] uppercase tracking-wider mb-2 block">Zoom — drag the image to reposition</label>
                  <input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(parseFloat(e.target.value))} className="w-full accent-[#16304e]" />
                </div>
                <div className="flex justify-end space-x-2 pt-2">
                  <button onClick={() => { setIsCropModalOpen(false); URL.revokeObjectURL(rawImageUrl); setRawImageUrl(''); setCropTargetStudent(null); setCroppedAreaPixels(null); }} className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 text-sm hover:bg-slate-50">Cancel</button>
                  <button onClick={applyCrop} disabled={!croppedAreaPixels} className="px-5 py-2 bg-[#16304e] text-[#e8c874] font-bold text-sm rounded-lg hover:bg-[#1e3a5f] disabled:opacity-50 shadow">Apply</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* BULK PHOTO MODAL */}
        {isBulkPhotoOpen && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-4 z-50 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl h-[92vh] flex flex-col overflow-hidden border-2 border-[#16304e]/40 my-4">
              <div className="p-4 border-b-2 border-[#e8c874] bg-gradient-to-r from-[#16304e] to-[#1e3a5f] text-white flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">📸</span>
                  <div>
                    <h3 className="text-base font-bold tracking-wide text-[#e8c874]">Bulk Photo Upload</h3>
                    <p className="text-[10px] text-blue-200">Upload photos for students quickly</p>
                  </div>
                </div>
                <button onClick={() => setIsBulkPhotoOpen(false)} className="text-white/80 hover:text-white text-3xl font-light">&times;</button>
              </div>

              <div className="p-3 border-b border-slate-200 bg-blue-50/40 flex flex-col sm:flex-row gap-2 items-center">
                <div className="flex bg-white p-1 rounded-lg border border-[#16304e]/20 flex-shrink-0">
                  <button onClick={() => setBulkFilter('missing')} className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${bulkFilter === 'missing' ? 'bg-[#16304e] text-[#e8c874]' : 'text-[#16304e] hover:bg-blue-50'}`}>
                    Missing Photos ({students.filter(s => !s.photo_url).length})
                  </button>
                  <button onClick={() => setBulkFilter('all')} className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${bulkFilter === 'all' ? 'bg-[#16304e] text-[#e8c874]' : 'text-[#16304e] hover:bg-blue-50'}`}>
                    All Students ({students.length})
                  </button>
                </div>
                <input type="text" placeholder="Search name or ITS..." value={bulkSearch} onChange={(e) => setBulkSearch(e.target.value)} className="flex-1 w-full border border-[#16304e]/20 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#e8c874] focus:outline-none bg-white text-[#16304e]" />
              </div>

              <div className="flex-1 overflow-y-auto p-3 bg-slate-50">
                {bulkStudents.length === 0 ? (
                  <div className="text-center py-20 text-slate-400">
                    <p className="text-4xl mb-2">✅</p>
                    <p className="font-semibold text-slate-500">{bulkFilter === 'missing' ? 'All students have photos!' : 'No students found'}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {bulkStudents.map(student => (
                      <div key={student.id} className={`flex items-center space-x-3 p-3 rounded-xl border-2 ${student.photo_url ? 'border-emerald-200 bg-emerald-50/40' : 'border-[#e8c874]/60 bg-white'}`}>
                        {student.photo_url ? <img src={student.photo_url} alt={student.full_name} className="w-14 h-14 rounded-full object-cover ring-2 ring-emerald-400 shrink-0" /> : <div className="w-14 h-14 rounded-full bg-[#16304e] text-[#e8c874] flex items-center justify-center font-bold text-lg ring-2 ring-[#e8c874] shrink-0">{student.full_name.charAt(0)}</div>}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[#16304e] truncate">{student.full_name}</p>
                          <p className="text-[10px] text-slate-500 font-medium">{student.room_no} • Bed {student.bed_no}</p>
                          <p className="text-[10px] text-slate-400">ITS: {student.its_no}</p>
                        </div>
                        <label className={`px-3 py-2 rounded-lg text-[11px] font-bold cursor-pointer transition shrink-0 ${uploadingId === student.id ? 'bg-slate-200 text-slate-500 cursor-wait' : student.photo_url ? 'bg-blue-50 text-[#16304e] border-2 border-[#16304e]/30 hover:bg-blue-100' : 'bg-[#e8c874] text-[#16304e] hover:bg-yellow-200 shadow-sm'}`}>
                          {uploadingId === student.id ? 'Uploading...' : student.photo_url ? 'Replace' : 'Upload'}
                          <input type="file" accept="image/*" className="hidden" disabled={uploadingId !== null} onChange={(e) => handlePhotoSelect(e, student)} />
                        </label>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3 border-t border-slate-200 bg-white flex justify-between items-center">
                <p className="text-[11px] text-slate-500">{students.filter(s => !s.photo_url).length} students still need photos</p>
                <button onClick={() => setIsBulkPhotoOpen(false)} className="px-5 py-2 bg-[#16304e] text-[#e8c874] font-bold text-sm rounded-lg hover:bg-[#1e3a5f] shadow">Done</button>
              </div>
            </div>
          </div>
        )}

        {/* PROFILE MODAL */}
        {profileBed && profileStudent && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden border-2 border-[#16304e]/40 my-4 sm:my-8 max-h-[calc(100vh-2rem)] overflow-y-auto">
              <div className="bg-gradient-to-r from-[#16304e] to-[#1e3a5f] h-28 relative">
                <button onClick={() => { setProfileBed(null); setProfileStudent(null); }} className="absolute top-3 right-4 text-white/80 hover:text-white text-2xl font-light">&times;</button>
              </div>
              <div className="px-6 pb-6 relative">
                <div className="flex justify-center -mt-14 mb-3">
                  {profileStudent.photo_url ? <img src={profileStudent.photo_url} alt={profileStudent.full_name} className="w-28 h-28 rounded-full object-cover border-4 border-[#e8c874] shadow-lg bg-white" /> : <div className="w-28 h-28 rounded-full bg-[#16304e] text-[#e8c874] flex items-center justify-center font-bold text-5xl border-4 border-[#e8c874] shadow-lg">{profileStudent.full_name.charAt(0)}</div>}
                </div>
                <div className="text-center mb-5">
                  <h2 className="text-lg font-bold tracking-wide text-[#16304e]">{profileStudent.full_name}</h2>
                  <p className="text-xs text-slate-500 font-medium tracking-wide mt-1">ITS: {profileStudent.its_no}</p>
                  <div className="mt-3 inline-block bg-[#16304e] text-[#e8c874] px-3 py-1 rounded-full text-xs font-bold tracking-wide">Laundry No: #{profileStudent.laundry_no}</div>
                </div>
                <div className="bg-blue-50/40 p-4 rounded-xl border border-[#16304e]/20 mb-5 space-y-2">
                  <div className="flex justify-between text-xs font-medium"><span className="text-slate-500">Room</span><span className="text-[#16304e] font-bold">{profileBed.room_no}</span></div>
                  <div className="flex justify-between text-xs font-medium"><span className="text-slate-500">Bed</span><span className="text-[#16304e] font-bold">{profileBed.bed_no}</span></div>
                  <div className="flex justify-between text-xs font-medium items-start">
                    <span className="text-slate-500">DOB (Hijri)</span>
                    <span className="text-emerald-800 font-bold text-right font-hijri-ltr">🌙 {formatHijriDate(profileStudent.date_of_birth)}</span>
                  </div>
                  <div className="flex justify-between text-xs font-medium items-start">
                    <span className="text-slate-500">DOB (Gregorian)</span>
                    <span className="text-[#16304e] font-bold text-right">📅 {formatGregorianDate(profileStudent.date_of_birth)}</span>
                  </div>
                  <div className="flex justify-between text-xs font-medium"><span className="text-slate-500">Phone</span><span className="text-[#16304e] font-bold">{profileStudent.phone || 'N/A'}</span></div>
                  <div className="flex justify-between text-xs font-medium items-start">
                    <span className="text-slate-500">Email</span>
                    <span className="text-[#16304e] font-bold text-right break-all">{profileStudent.email || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between text-xs font-medium items-start">
                    <span className="text-slate-500">WhatsApp</span>
                    <span className="text-emerald-700 font-bold text-right">{profileStudent.whatsapp || 'N/A'}</span>
                  </div>
                </div>

                {/* Contact buttons */}
                {(profileStudent.whatsapp || profileStudent.email) && (
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    {profileStudent.whatsapp && (
                      <button onClick={() => shareViaWhatsApp(profileStudent)} className="w-full py-2 bg-emerald-50 text-emerald-700 font-semibold text-xs rounded-lg border-2 border-emerald-200 hover:bg-emerald-100 transition">
                        💬 WhatsApp
                      </button>
                    )}
                    {profileStudent.email && (
                      <button onClick={() => shareViaEmail(profileStudent)} className="w-full py-2 bg-blue-50 text-blue-700 font-semibold text-xs rounded-lg border-2 border-blue-200 hover:bg-blue-100 transition">
                        ✉️ Email
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-col space-y-2">
                  {canEdit && (
                    <button onClick={() => openEditModal(profileStudent)} className="w-full py-2.5 bg-blue-50 text-[#16304e] font-semibold text-sm tracking-wide rounded-lg border-2 border-[#16304e]/30 hover:bg-blue-100 transition">Edit Profile</button>
                  )}
                  {isAdmin && (
                    <>
                      <button onClick={() => { setTransferStudent(profileStudent); setTransferNewBedId(''); }} className="w-full py-2.5 bg-amber-50 text-amber-700 font-semibold text-sm tracking-wide rounded-lg border-2 border-amber-300 hover:bg-amber-100 transition">🔄 Transfer Bed</button>
                      <button onClick={handleSuspend} disabled={isSubmitting} className="w-full py-2.5 bg-orange-50 text-orange-600 font-semibold text-sm tracking-wide rounded-lg border-2 border-orange-200 hover:bg-orange-100 transition">
                        {isSubmitting ? 'Suspending...' : '⏸ Suspend (Temporary)'}
                      </button>
                      <button onClick={handleVacate} disabled={isSubmitting} className="w-full py-2.5 bg-red-50 text-red-600 font-semibold text-sm tracking-wide rounded-lg border-2 border-red-200 hover:bg-red-100 transition">
                        {isSubmitting ? 'Vacating...' : '❌ Vacate (Permanent)'}
                      </button>
                    </>
                  )}
                  <button onClick={() => { setProfileBed(null); setProfileStudent(null); }} className="w-full py-2.5 bg-slate-100 text-slate-700 font-semibold text-sm tracking-wide rounded-lg hover:bg-slate-200 transition">Close</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TRANSFER BED MODAL */}
        {transferStudent && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 border-2 border-amber-400 my-4 sm:my-8 max-h-[calc(100vh-2rem)] overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold text-[#16304e]">🔄 Transfer Bed</h2>
                <button onClick={() => { setTransferStudent(null); setTransferNewBedId(''); }} className="text-slate-400 hover:text-slate-600 text-2xl font-light">&times;</button>
              </div>
              <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 mb-4">
                <p className="text-xs text-slate-500">Transferring</p>
                <p className="font-bold text-[#16304e]">{transferStudent.full_name}</p>
                <p className="text-xs text-slate-600 mt-1">From: <span className="font-bold">{transferStudent.room_no} • Bed {transferStudent.bed_no}</span></p>
              </div>
              <label className="block text-sm font-semibold text-[#16304e] mb-2">Select New Empty Bed</label>
              <select value={transferNewBedId} onChange={(e) => setTransferNewBedId(e.target.value)} className="w-full border-2 border-[#16304e]/30 rounded-lg px-3 py-2.5 text-sm mb-4 focus:ring-2 focus:ring-amber-400 focus:outline-none">
                <option value="">-- Select an empty bed --</option>
                {emptyBedsList.filter(bed => {
                  const studentGender = getGenderFromBuilding(transferStudent.building);
                  if (!studentGender) return true;
                  const bedGender = getGenderFromBuilding(bed.building);
                  return bedGender === studentGender;
                }).map(bed => (
                  <option key={bed.id} value={bed.id}>{bed.flat_no} - {bed.room_no} - Bed {bed.bed_no}</option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mb-4">
                Only beds from <strong>{getGenderFromBuilding(transferStudent.building) === 'girls' ? 'B6 (Girls)' : 'B5 / C2 (Boys)'}</strong> are shown based on the student's gender.
              </p>
              <div className="flex justify-end gap-2">
                <button onClick={() => { setTransferStudent(null); setTransferNewBedId(''); }} className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 text-sm">Cancel</button>
                <button onClick={handleTransfer} disabled={!transferNewBedId || isSubmitting} className="px-5 py-2 bg-amber-600 text-white font-bold text-sm rounded-lg hover:bg-amber-700 disabled:opacity-50">
                  {isSubmitting ? 'Transferring...' : 'Confirm Transfer'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CHANGE PASSWORD MODAL */}
        {isChangePasswordOpen && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 border-2 border-[#16304e]/40 my-4 sm:my-8 max-h-[calc(100vh-2rem)] overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold text-[#16304e]">🔑 Change Password</h2>
                <button onClick={() => setIsChangePasswordOpen(false)} className="text-slate-400 hover:text-slate-600 text-2xl font-light">&times;</button>
              </div>
              <p className="text-xs text-slate-500 mb-4">Changing password for <strong className="text-[#16304e]">{username}</strong></p>
              {changePasswordError && <div className="bg-red-50 text-red-600 p-2.5 rounded-lg mb-3 text-xs font-medium border border-red-200">{changePasswordError}</div>}
              <form onSubmit={handleChangePassword} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">Current Password</label>
                  <input required type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Enter current password" className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">New Password</label>
                  <input required type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Min 6 characters" className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">Confirm New Password</label>
                  <input required type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Re-enter new password" className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                </div>
                <div className="flex justify-end space-x-2 pt-2">
                  <button type="button" onClick={() => setIsChangePasswordOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 text-sm hover:bg-slate-50">Cancel</button>
                  <button type="submit" disabled={isChangingPassword} className="px-5 py-2 bg-[#16304e] text-[#e8c874] font-bold text-sm rounded-lg hover:bg-[#1e3a5f] disabled:opacity-50 shadow">
                    {isChangingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* LOGIN MODAL */}
        {isLoginModalOpen && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 border-2 border-[#16304e]/40 my-4 sm:my-8 max-h-[calc(100vh-2rem)] overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold text-[#16304e]">Login</h2>
                <button onClick={() => setIsLoginModalOpen(false)} className="text-slate-400 hover:text-slate-600 text-2xl font-light">&times;</button>
              </div>
              {loginError && <div className="bg-red-50 text-red-600 p-2.5 rounded-lg mb-3 text-xs font-medium border border-red-200">{loginError}</div>}
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">Username</label>
                  <input required type="text" value={loginUser} onChange={(e) => setLoginUser(e.target.value)} placeholder="Enter username" className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" autoFocus />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#16304e] uppercase tracking-wider mb-1">Password</label>
                  <input required type="password" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} placeholder="Enter password" className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#16304e] focus:outline-none" />
                </div>
                <div className="flex justify-end space-x-2 pt-2">
                  <button type="button" onClick={() => setIsLoginModalOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 text-sm hover:bg-slate-50">Cancel</button>
                  <button type="submit" className="px-4 py-2 bg-[#16304e] text-[#e8c874] font-bold text-sm rounded-lg hover:bg-[#1e3a5f] shadow">Login</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}