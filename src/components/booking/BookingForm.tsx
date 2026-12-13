import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import {
  BOOKING_PROGRESS_RANGES,
  formatUploadBytes,
  getFreshUploadAccessToken,
  mapUploadBytesToProgress,
  rollbackUploadedDriveFiles,
  sendBookingConfirmationEmail,
  SessionExpiredError,
  stepAsymptoticProgress,
  uploadBookingFileToDrive,
  validateBookingFiles,
  validateSingleBookingFile,
  type DriveUploadResult,
} from '../../lib/storage';
import { signInWithGooglePsuwit } from '../../lib/auth';
import {
  clearBookingDraft,
  isLineInAppBrowser,
  loadBookingDraft,
  saveBookingDraft,
} from '../../lib/bookingDraft';
import { getBangkokDateString, getNextWeekdayDateString, isWeekend } from '../../lib/schedule';
import { useAuth } from '../../hooks/useAuth';
import type { AcademicTerm, BookingOption } from '../../types/database';
import { FileDropzone } from './FileDropzone';
import {
  BookingConfirmationModal,
  type BookingConfirmationData,
} from './BookingConfirmationModal';
import { PrintingProgressModal } from './PrintingProgressModal';
import { CalendarIcon, FilamentSpoolIcon, SlicerLayersIcon } from '../icons/SvgIcons';

interface BookingFormProps {
  activeTerm: AcademicTerm | null;
}

interface SubmissionProgressState {
  isOpen: boolean;
  progress: number;
  statusText: string;
  transferDetail?: string;
  errorMessage?: string | null;
  requiresReauth?: boolean;
}

const INITIAL_PROGRESS_STATE: SubmissionProgressState = {
  isOpen: false,
  progress: 0,
  statusText: '',
  errorMessage: null,
  requiresReauth: false,
};

const PROGRESS_TEXT = {
  PREPARE: 'กำลังเตรียมไฟล์และตรวจสอบข้อมูล',
  UPLOAD: 'กำลังอัปโหลดไฟล์ชิ้นงาน',
  DRIVE: 'กำลังจัดเก็บไฟล์ลง Google Drive',
  SAVE: 'กำลังบันทึกคำขอจองคิว',
  FINALIZE: 'กำลังสร้างรหัสยืนยันและส่งแจ้งเตือน',
} as const;

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function BookingForm({ activeTerm }: BookingFormProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const minBookingDate = getBangkokDateString();
  const initialDraftRef = useRef(loadBookingDraft(minBookingDate));
  const initialDraft = initialDraftRef.current;

  const [option, setOption] = useState<BookingOption>(initialDraft?.option ?? 'A');
  const [studentName, setStudentName] = useState<string>(
    initialDraft?.studentName ||
      profile.fullName ||
      (user?.user_metadata?.full_name as string | undefined) ||
      ''
  );

  useEffect(() => {
    if (profile.fullName) {
      setStudentName((prev) => (prev.trim() ? prev : profile.fullName));
    }
  }, [profile.fullName]);

  const [studentClass, setStudentClass] = useState(initialDraft?.studentClass ?? '');
  const [projectTitle, setProjectTitle] = useState(initialDraft?.projectTitle ?? '');
  const [requestedDate, setRequestedDate] = useState<string>(
    () => initialDraft?.requestedDate ?? getNextWeekdayDateString()
  );
  const [estimatedMinutes, setEstimatedMinutes] = useState(initialDraft?.estimatedMinutes ?? '');
  const [notes, setNotes] = useState(initialDraft?.notes ?? '');
  const [modelFile, setModelFile] = useState<File | null>(null);
  const [slicerImage, setSlicerImage] = useState<File | null>(null);
  const [modelFileError, setModelFileError] = useState<string | null>(null);
  const [slicerFileError, setSlicerFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<BookingConfirmationData | null>(null);
  const [progressState, setProgressState] =
    useState<SubmissionProgressState>(INITIAL_PROGRESS_STATE);

  const inLineBrowser = isLineInAppBrowser();

  useEffect(() => {
    saveBookingDraft({
      option,
      studentName,
      studentClass,
      projectTitle,
      requestedDate,
      estimatedMinutes,
      notes,
    });
  }, [option, studentName, studentClass, projectTitle, requestedDate, estimatedMinutes, notes]);

  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const progressRef = useRef(0);
  const asymptoticTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (asymptoticTimerRef.current !== null) {
        window.clearInterval(asymptoticTimerRef.current);
        asymptoticTimerRef.current = null;
      }
      abortControllerRef.current?.abort();
    };
  }, []);

  function stopAsymptoticProgress() {
    if (asymptoticTimerRef.current !== null) {
      window.clearInterval(asymptoticTimerRef.current);
      asymptoticTimerRef.current = null;
    }
  }

  function updateProgress(
    nextPercent: number,
    statusText: string,
    transferDetail?: string,
    reset = false
  ) {
    if (!isMountedRef.current) return;
    const clamped = Math.max(
      0,
      Math.min(100, reset ? nextPercent : Math.max(progressRef.current, nextPercent))
    );
    progressRef.current = clamped;
    setProgressState({
      isOpen: true,
      progress: clamped,
      statusText,
      transferDetail,
      errorMessage: null,
    });
  }

  function startAsymptoticProgress(
    ceiling: number,
    statusText: string,
    factor = 0.14,
    intervalMs = 260
  ) {
    stopAsymptoticProgress();
    asymptoticTimerRef.current = window.setInterval(() => {
      if (!isMountedRef.current) {
        stopAsymptoticProgress();
        return;
      }
      const next = stepAsymptoticProgress(progressRef.current, ceiling, factor);
      progressRef.current = next;
      setProgressState({
        isOpen: true,
        progress: next,
        statusText,
      });
      if (next >= ceiling) {
        stopAsymptoticProgress();
      }
    }, intervalMs);
  }

  const isRequestedDateWeekend = Boolean(requestedDate) && isWeekend(requestedDate);

  function handleOptionChange(nextOption: BookingOption) {
    setOption(nextOption);
    setError(null);
    setSlicerFileError(null);
    if (modelFile) {
      const recheckError = validateSingleBookingFile('model', nextOption, modelFile);
      if (recheckError) {
        setModelFile(null);
        setModelFileError(recheckError);
      } else {
        setModelFileError(null);
      }
    } else {
      setModelFileError(null);
    }
  }

  function handleModelFileChange(file: File | null) {
    setError(null);
    if (!file) {
      setModelFile(null);
      setModelFileError(null);
      return;
    }
    const validationError = validateSingleBookingFile('model', option, file);
    if (validationError) {
      setModelFile(null);
      setModelFileError(validationError);
      return;
    }
    setModelFileError(null);
    setModelFile(file);
  }

  function handleSlicerImageChange(file: File | null) {
    setError(null);
    if (!file) {
      setSlicerImage(null);
      setSlicerFileError(null);
      return;
    }
    const validationError = validateSingleBookingFile('slicer', option, file);
    if (validationError) {
      setSlicerImage(null);
      setSlicerFileError(validationError);
      return;
    }
    setSlicerFileError(null);
    setSlicerImage(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user || submittingRef.current) return;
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

    submittingRef.current = true;
    setSubmitting(true);
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    const uploadedForRollback: DriveUploadResult[] = [];
    try {
      // Stage 1: 0–15% — client validation, fresh session token & upload queue preparation
      updateProgress(4, PROGRESS_TEXT.PREPARE, undefined, true);

      const accessToken = await getFreshUploadAccessToken();

      const bookingId = crypto.randomUUID();
      const uploadMeta = {
        studentName: studentName.trim(),
        classroom: studentClass.trim(),
        projectTitle: projectTitle.trim(),
      };

      // Upload sequentially (slicer image first, then 3D model) to halve peak Android WebView RAM
      const uploadQueue: Array<{ kind: 'model' | 'slicer'; file: File }> = [];
      if (option === 'A' && slicerImage) {
        uploadQueue.push({ kind: 'slicer', file: slicerImage });
      }
      uploadQueue.push({ kind: 'model', file: modelFile! });

      updateProgress(BOOKING_PROGRESS_RANGES.PREPARE_END, PROGRESS_TEXT.PREPARE);
      await waitMs(120);

      // Stage 2 (15–70%): real XHR byte-level upload progress across queued files
      // Stage 3 (70–88%): smooth asymptotic progress while awaiting Google Drive storage
      const initialTotalBytes = uploadQueue.reduce(
        (sum, item) => sum + Math.max(1, item.file.size),
        0
      );
      let completedBytesBeforeCurrent = 0;

      updateProgress(
        BOOKING_PROGRESS_RANGES.UPLOAD_START,
        PROGRESS_TEXT.UPLOAD,
        `0 KB / ${formatUploadBytes(initialTotalBytes)}`
      );

      let modelDrive: DriveUploadResult | null = null;
      let slicerDrive: DriveUploadResult | null = null;

      for (let idx = 0; idx < uploadQueue.length; idx += 1) {
        const item = uploadQueue[idx];
        const isLastFile = idx === uploadQueue.length - 1;
        let currentFileTotal = Math.max(1, item.file.size);

        const uploaded = await uploadBookingFileToDrive(item.file, item.kind, uploadMeta, {
          accessToken,
          signal: abortController.signal,
          onProgress: ({ loaded, total }) => {
            currentFileTotal = Math.max(currentFileTotal, total);
            const remainingBytes = uploadQueue
              .slice(idx + 1)
              .reduce((sum, next) => sum + Math.max(1, next.file.size), 0);
            const dynamicTotal = Math.max(
              initialTotalBytes,
              completedBytesBeforeCurrent + currentFileTotal + remainingBytes
            );
            const combinedLoaded = Math.min(dynamicTotal, completedBytesBeforeCurrent + loaded);
            const mapped = mapUploadBytesToProgress(
              combinedLoaded,
              dynamicTotal,
              BOOKING_PROGRESS_RANGES.UPLOAD_START,
              BOOKING_PROGRESS_RANGES.UPLOAD_END
            );
            updateProgress(
              mapped,
              PROGRESS_TEXT.UPLOAD,
              `${formatUploadBytes(combinedLoaded)} / ${formatUploadBytes(dynamicTotal)}`
            );
          },
          onUploadComplete: () => {
            if (isLastFile) {
              updateProgress(BOOKING_PROGRESS_RANGES.UPLOAD_END, PROGRESS_TEXT.DRIVE);
              startAsymptoticProgress(87.5, PROGRESS_TEXT.DRIVE, 0.13, 280);
            } else {
              const softCeiling = Math.min(68, progressRef.current + 3);
              startAsymptoticProgress(softCeiling, PROGRESS_TEXT.UPLOAD, 0.2, 260);
            }
          },
        });

        stopAsymptoticProgress();
        uploadedForRollback.push(uploaded);
        completedBytesBeforeCurrent += currentFileTotal;

        if (item.kind === 'model') {
          modelDrive = uploaded;
        } else {
          slicerDrive = uploaded;
        }
      }

      if (!modelDrive) {
        throw new Error('อัปโหลดไฟล์ไปยัง Google Drive ไม่สำเร็จ');
      }

      updateProgress(BOOKING_PROGRESS_RANGES.DRIVE_END, PROGRESS_TEXT.DRIVE);

      // Stage 4: 88–96% — inserting the booking record into Supabase
      updateProgress(89, PROGRESS_TEXT.SAVE);
      startAsymptoticProgress(95, PROGRESS_TEXT.SAVE, 0.24, 200);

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

      stopAsymptoticProgress();

      if (insertError || !inserted) {
        throw new Error(insertError?.message ?? 'ไม่สามารถบันทึกคำขอจองได้');
      }

      // Stage 5: 96–100% — finalizing pickup code, student email & LINE broadcast
      updateProgress(BOOKING_PROGRESS_RANGES.SAVE_END, PROGRESS_TEXT.FINALIZE);
      startAsymptoticProgress(99, PROGRESS_TEXT.FINALIZE, 0.25, 200);

      const emailSent = await sendBookingConfirmationEmail(inserted.id);

      stopAsymptoticProgress();
      updateProgress(BOOKING_PROGRESS_RANGES.DONE, PROGRESS_TEXT.FINALIZE);
      await waitMs(420);

      if (!isMountedRef.current) return;

      setProgressState(INITIAL_PROGRESS_STATE);
      setConfirmation({
        pickupCode: inserted.pickup_code ?? '',
        projectTitle: inserted.project_title,
        studentClass: inserted.student_class,
        studentEmail: inserted.student_email,
        option: inserted.option as BookingOption,
        emailSent,
      });

      // Reset inputs & clear draft for optional next booking
      clearBookingDraft();
      setProjectTitle('');
      setEstimatedMinutes('');
      setNotes('');
      setModelFile(null);
      setSlicerImage(null);
      setModelFileError(null);
      setSlicerFileError(null);
    } catch (err) {
      stopAsymptoticProgress();
      if (uploadedForRollback.length > 0) {
        await rollbackUploadedDriveFiles(uploadedForRollback);
      }
      if (!isMountedRef.current) return;
      const message = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการส่งคำขอจอง';
      const requiresReauth =
        err instanceof SessionExpiredError ||
        message.includes('HTTP 401') ||
        message.includes('เซสชัน');
      setError(message);
      setProgressState((prev) => ({
        isOpen: true,
        progress: prev.progress,
        statusText: 'ไม่สามารถส่งคำขอจองได้',
        errorMessage: message,
        requiresReauth,
      }));
    } finally {
      stopAsymptoticProgress();
      abortControllerRef.current = null;
      submittingRef.current = false;
      if (isMountedRef.current) {
        setSubmitting(false);
      }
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
            disabled={submitting}
            onClick={() => handleOptionChange('A')}
            className={`group inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 sm:px-3.5 ${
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
            disabled={submitting}
            onClick={() => handleOptionChange('B')}
            className={`group inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 sm:px-3.5 ${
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

      {inLineBrowser && (
        <div className="rounded-xl border border-blue-200/80 bg-blue-50/80 px-4 py-3 text-xs leading-relaxed text-blue-800">
          กำลังเปิดผ่านเบราว์เซอร์ใน LINE หากเลือกไฟล์ขนาดใหญ่ไม่สำเร็จ แนะนำกดเมนูมุมขวาเพื่อเปิดใน Chrome
        </div>
      )}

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
            helperText={
              option === 'A'
                ? 'เลือกไฟล์ .stl หรือ .gcode สูงสุด 25 MB'
                : 'เลือกไฟล์ .stl สูงสุด 25 MB'
            }
            file={modelFile}
            errorMessage={modelFileError}
            disabled={submitting}
            onChange={handleModelFileChange}
          />

          {option === 'A' && (
            <FileDropzone
              label="ภาพหน้าจอ Slicer *"
              accept="image/*"
              helperText="เลือกภาพ PNG, JPG หรือ WEBP สูงสุด 25 MB"
              file={slicerImage}
              errorMessage={slicerFileError}
              disabled={submitting}
              onChange={handleSlicerImageChange}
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

      <PrintingProgressModal
        isOpen={progressState.isOpen}
        progress={progressState.progress}
        statusText={progressState.statusText}
        transferDetail={progressState.transferDetail}
        projectTitle={projectTitle}
        errorMessage={progressState.errorMessage}
        onCloseError={() => setProgressState(INITIAL_PROGRESS_STATE)}
        errorActionLabel={progressState.requiresReauth ? 'เข้าสู่ระบบใหม่' : undefined}
        onErrorAction={
          progressState.requiresReauth
            ? () => {
                void signInWithGooglePsuwit();
              }
            : undefined
        }
      />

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
