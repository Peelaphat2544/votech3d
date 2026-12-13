import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import {
  rollbackUploadedDriveFiles,
  sendBookingConfirmationEmail,
  uploadBookingFileToDrive,
  validateBookingFiles,
  type DriveUploadResult,
} from '../../lib/storage';
import { getBangkokDateString, getNextWeekdayDateString, isWeekend } from '../../lib/schedule';
import { useAuth } from '../../hooks/useAuth';
import type { AcademicTerm, BookingOption } from '../../types/database';
import { FileDropzone } from './FileDropzone';
import {
  BookingConfirmationModal,
  type BookingConfirmationData,
} from './BookingConfirmationModal';
import { CalendarIcon, FilamentSpoolIcon, SlicerLayersIcon } from '../icons/SvgIcons';

interface BookingFormProps {
  activeTerm: AcademicTerm | null;
}

export function BookingForm({ activeTerm }: BookingFormProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [option, setOption] = useState<BookingOption>('A');
  const [studentName, setStudentName] = useState<string>(
    profile.fullName || (user?.user_metadata?.full_name as string | undefined) || ''
  );

  useEffect(() => {
    if (profile.fullName) {
      setStudentName((prev) => (prev.trim() ? prev : profile.fullName));
    }
  }, [profile.fullName]);
  const [studentClass, setStudentClass] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [requestedDate, setRequestedDate] = useState<string>(() => getNextWeekdayDateString());
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [notes, setNotes] = useState('');
  const [modelFile, setModelFile] = useState<File | null>(null);
  const [slicerImage, setSlicerImage] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<BookingConfirmationData | null>(null);

  const isRequestedDateWeekend = Boolean(requestedDate) && isWeekend(requestedDate);
  const minBookingDate = getBangkokDateString();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);

    if (!studentName.trim() || !studentClass.trim() || !projectTitle.trim()) {
      setError('กรุณากรอกชื่อ-สกุล ชั้น/ห้อง และชื่อชิ้นงานให้ครบถ้วน');
      return;
    }

    if (!requestedDate) {
      setError('กรุณาเลือกวันที่ต้องการพิมพ์');
      return;
    }

    if (isWeekend(requestedDate)) {
      setError('ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้');
      return;
    }

    let parsedMinutes: number | null = null;
    if (option === 'A') {
      parsedMinutes = Number(estimatedMinutes);
      if (!Number.isFinite(parsedMinutes) || parsedMinutes <= 0) {
        setError('กรุณาระบุเวลาพิมพ์มากกว่า 0 นาที');
        return;
      }
    }

    const fileError = validateBookingFiles(option, modelFile, slicerImage, parsedMinutes);
    if (fileError) {
      setError(fileError);
      return;
    }

    setSubmitting(true);
    const uploadedForRollback: DriveUploadResult[] = [];
    try {
      const bookingId = crypto.randomUUID();
      const uploadMeta = {
        studentName: studentName.trim(),
        classroom: studentClass.trim(),
        projectTitle: projectTitle.trim(),
      };
      const modelDrive = await uploadBookingFileToDrive(modelFile!, 'model', uploadMeta);
      uploadedForRollback.push(modelDrive);

      const slicerDrive =
        option === 'A' && slicerImage
          ? await uploadBookingFileToDrive(slicerImage, 'slicer', uploadMeta)
          : null;
      if (slicerDrive) {
        uploadedForRollback.push(slicerDrive);
      }

      const { data: inserted, error: insertError } = await supabase
        .from('bookings')
        .insert({
          id: bookingId,
          user_id: user.id,
          student_email: user.email,
          student_name: studentName.trim(),
          student_class: studentClass.trim(),
          project_title: projectTitle.trim(),
          term_id: activeTerm?.id ?? null,
          requested_date: requestedDate,
          option,
          estimated_minutes: parsedMinutes,
          notes: notes.trim() || null,
          file_path: null,
          slicer_image_path: null,
          drive_file_id: modelDrive.fileId,
          drive_file_url: modelDrive.fileUrl,
          slicer_drive_file_id: slicerDrive?.fileId ?? null,
          slicer_drive_url: slicerDrive?.fileUrl ?? null,
        })
        .select('id, pickup_code, student_email, student_class, project_title, option')
        .single();

      if (insertError || !inserted) {
        throw new Error(insertError?.message ?? 'ไม่สามารถบันทึกคำขอจองได้');
      }

      const emailSent = await sendBookingConfirmationEmail(inserted.id);

      setConfirmation({
        pickupCode: inserted.pickup_code ?? '',
        projectTitle: inserted.project_title,
        studentClass: inserted.student_class,
        studentEmail: inserted.student_email,
        option: inserted.option as BookingOption,
        emailSent,
      });

      // Reset inputs for optional next booking
      setProjectTitle('');
      setEstimatedMinutes('');
      setNotes('');
      setModelFile(null);
      setSlicerImage(null);
    } catch (err) {
      if (uploadedForRollback.length > 0) {
        await rollbackUploadedDriveFiles(uploadedForRollback);
      }
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการส่งคำขอจอง');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="lab-card animate-stagger space-y-6 rounded-3xl p-5 sm:p-8">
      <div className="flex flex-col gap-4 border-b border-slate-200/80 pb-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display-tight text-xl font-bold text-slate-900">จองคิวพิมพ์ 3 มิติ</h2>
          <p className="num-tabular mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <CalendarIcon className="h-3.5 w-3.5 text-blue-600" />
            <span>{activeTerm ? activeTerm.name : 'เปิดรับจองวันจันทร์–ศุกร์'}</span>
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-1 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1 sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => setOption('A')}
            className={`group inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition sm:px-3.5 ${
              option === 'A'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlicerLayersIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">แบบ A มีภาพ Slicer</span>
          </button>
          <button
            type="button"
            onClick={() => setOption('B')}
            className={`group inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition sm:px-3.5 ${
              option === 'B'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FilamentSpoolIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">แบบ B ส่งเฉพาะ .stl</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">ชื่อ-นามสกุล *</label>
          <input
            type="text"
            required
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="เช่น นายสมชาย ใจดี"
            className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">ชั้น / ห้อง *</label>
          <input
            type="text"
            required
            value={studentClass}
            onChange={(e) => setStudentClass(e.target.value)}
            placeholder="เช่น ม.5/1"
            className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
          />
        </div>
      </div>

      <div key={option} className="animate-tab-fade space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">ชื่อชิ้นงาน *</label>
            <input
              type="text"
              required
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              placeholder="เช่น เคสเซ็นเซอร์ Arduino"
              className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">วันที่ต้องการพิมพ์ *</label>
            <input
              type="date"
              required
              min={minBookingDate}
              value={requestedDate}
              onChange={(e) => setRequestedDate(e.target.value)}
              aria-invalid={isRequestedDateWeekend}
              className={`lab-input num-tabular px-3.5 py-2.5 text-base sm:text-sm ${
                isRequestedDateWeekend ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500' : ''
              }`}
            />
            {isRequestedDateWeekend ? (
              <p className="mt-1.5 text-xs font-semibold text-rose-600">
                ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-500">เลือกได้เฉพาะวันจันทร์ถึงวันศุกร์</p>
            )}
          </div>

          {option === 'A' && (
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">เวลาพิมพ์เป็นนาที *</label>
              <input
                type="number"
                min={1}
                required
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="เช่น 95"
                className="lab-input num-tabular px-3.5 py-2.5 text-base sm:text-sm"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FileDropzone
            label={option === 'A' ? 'ไฟล์โมเดล .stl หรือ .gcode *' : 'ไฟล์โมเดล .stl *'}
            accept={option === 'A' ? '.stl,.gcode' : '.stl'}
            helperText={
              option === 'A'
                ? 'เลือกไฟล์ .stl หรือ .gcode สูงสุด 25 MB'
                : 'เลือกไฟล์ .stl สูงสุด 25 MB'
            }
            file={modelFile}
            onChange={setModelFile}
          />

          {option === 'A' && (
            <FileDropzone
              label="ภาพหน้าจอ Slicer *"
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              helperText="เลือกภาพ PNG, JPG หรือ WEBP สูงสุด 25 MB"
              file={slicerImage}
              onChange={setSlicerImage}
            />
          )}
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-700">หมายเหตุเพิ่มเติม</label>
        <textarea
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="เช่น ความละเอียด 0.2mm, Infill 20%, สีเส้นพลาสติกที่ต้องการ"
          className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
        />
      </div>

      <div className="flex justify-end border-t border-slate-200/80 pt-4">
        <button
          type="submit"
          disabled={submitting || isRequestedDateWeekend}
          className="lab-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-xl px-6 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {submitting ? 'กำลังส่งคำขอ...' : 'ส่งคำขอจองคิว'}
        </button>
      </div>

      {confirmation && (
        <BookingConfirmationModal
          data={confirmation}
          onGoToBookings={() => {
            setConfirmation(null);
            navigate('/my-bookings');
          }}
          onClose={() => setConfirmation(null)}
        />
      )}
    </form>
  );
}
