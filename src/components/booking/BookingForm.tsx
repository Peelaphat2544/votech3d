import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import {
  BOOKING_PROGRESS_RANGES,
  formatUploadBytes,
  getFreshUploadAccessToken,
  mapUploadBytesToProgress,
  MAX_FILES_PER_BOOKING,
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
import {
  BOOKING_CLOSE_TIME,
  BOOKING_OPEN_TIME,
  computeAutoEndTime,
  getBangkokDateString,
  getNextWeekdayDateString,
  isWeekend,
  validateBookingStartTime,
  validateBookingTimeRange,
} from '../../lib/schedule';
import { useAuth } from '../../hooks/useAuth';
import {
  FILAMENT_COLOR_OPTIONS,
  FILAMENT_TYPE_OPTIONS,
  type AcademicTerm,
  type BookingOption,
  type BookingProject,
  type DriveFileItem,
  type PrintMode,
  type TeacherOption,
} from '../../types/database';
import { FileDropzone, MultiFileDropzone } from './FileDropzone';
import {
  BookingConfirmationModal,
  type BookingConfirmationData,
} from './BookingConfirmationModal';
import { PrintingProgressModal } from './PrintingProgressModal';
import {
  AlertTriangleIcon,
  CalendarIcon,
  FilamentSpoolIcon,
  PrinterIcon,
  SlicerLayersIcon,
  UserAdminIcon,
} from '../icons/SvgIcons';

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
  const [searchParams] = useSearchParams();

  const minBookingDate = getBangkokDateString();
  const queryDateParam = searchParams.get('date')?.trim() ?? '';
  const validQueryDate =
    /^\d{4}-\d{2}-\d{2}$/.test(queryDateParam) &&
    queryDateParam >= minBookingDate &&
    !isWeekend(queryDateParam)
      ? queryDateParam
      : null;

  const initialDraftRef = useRef(loadBookingDraft(minBookingDate));
  const initialDraft = initialDraftRef.current;

  const [option, setOption] = useState<BookingOption>(initialDraft?.option ?? 'A');
  const [printMode, setPrintMode] = useState<PrintMode>(() =>
    initialDraft?.option === 'B' && initialDraft?.printMode === 'teacher' ? 'teacher' : 'self'
  );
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
    () => validQueryDate ?? initialDraft?.requestedDate ?? getNextWeekdayDateString()
  );
  const [requestedStartTime, setRequestedStartTime] = useState<string>(
    () => initialDraft?.requestedStartTime ?? BOOKING_OPEN_TIME
  );
  const [estimatedMinutes, setEstimatedMinutes] = useState(initialDraft?.estimatedMinutes ?? '');

  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [loadingTeachers, setLoadingTeachers] = useState(true);
  const [projects, setProjects] = useState<BookingProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState(initialDraft?.projectId ?? '');
  const [assignedTeacherEmail, setAssignedTeacherEmail] = useState(
    initialDraft?.assignedTeacherEmail ?? ''
  );
  const [filamentType, setFilamentType] = useState(initialDraft?.filamentType ?? '');
  const [filamentColor, setFilamentColor] = useState(initialDraft?.filamentColor ?? '');

  useEffect(() => {
    let active = true;
    async function loadReferenceData() {
      setLoadingTeachers(true);
      setLoadingProjects(true);
      const [{ data: teacherData, error: rpcError }, { data: projectData, error: projError }] =
        await Promise.all([
          supabase.rpc('list_responsible_teachers'),
          supabase
            .from('booking_projects')
            .select('*')
            .eq('is_active', true)
            .order('created_at', { ascending: true }),
        ]);
      if (!active) return;

      if (!rpcError && Array.isArray(teacherData)) {
        const list = (teacherData as TeacherOption[]).filter((t) => Boolean(t.email));
        setTeachers(list);
        setAssignedTeacherEmail((prev) => {
          if (prev && list.some((t) => t.email.toLowerCase() === prev.toLowerCase())) {
            return prev;
          }
          return '';
        });
      }
      if (!projError && Array.isArray(projectData)) {
        const projList = projectData as BookingProject[];
        setProjects(projList);
        setSelectedProjectId((prev) =>
          prev && projList.some((p) => p.id === prev) ? prev : ''
        );
      }
      setLoadingTeachers(false);
      setLoadingProjects(false);
    }

    void loadReferenceData();
    return () => {
      active = false;
    };
  }, []);

  function handleProjectChange(nextProjectId: string) {
    setSelectedProjectId(nextProjectId);
    if (!nextProjectId) return;
    const matchedProject = projects.find((p) => p.id === nextProjectId);
    const advisorEmail = matchedProject?.advisor_email?.trim().toLowerCase();
    if (!advisorEmail) return;

    const matchedTeacher = teachers.find(
      (t) => t.email.trim().toLowerCase() === advisorEmail
    );
    if (matchedTeacher) {
      setAssignedTeacherEmail(matchedTeacher.email);
    }
  }

  const parsedEstimatedMinutes = (() => {
    const v = Number(estimatedMinutes);
    return Number.isFinite(v) && v > 0 ? Math.round(v) : null;
  })();

  const autoEndResult =
    option === 'A' && parsedEstimatedMinutes !== null
      ? computeAutoEndTime(requestedStartTime, parsedEstimatedMinutes)
      : null;
  const computedEndTime = autoEndResult?.endTime ?? '';
  const [notes, setNotes] = useState(initialDraft?.notes ?? '');
  const [modelFiles, setModelFiles] = useState<File[]>([]);
  const [slicerImage, setSlicerImage] = useState<File | null>(null);
  const [modelFileError, setModelFileError] = useState<string | null>(null);
  const [slicerFileError, setSlicerFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<BookingConfirmationData | null>(null);
  const [progressState, setProgressState] =
    useState<SubmissionProgressState>(INITIAL_PROGRESS_STATE);

  const inLineBrowser = isLineInAppBrowser();
  const maxModelFiles = option === 'A' ? MAX_FILES_PER_BOOKING - 1 : MAX_FILES_PER_BOOKING;

  useEffect(() => {
    saveBookingDraft({
      option,
      printMode: option === 'A' ? 'self' : printMode,
      studentName,
      studentClass,
      projectTitle,
      requestedDate,
      requestedStartTime,
      requestedEndTime: computedEndTime || undefined,
      estimatedMinutes,
      projectId: selectedProjectId || undefined,
      assignedTeacherEmail: assignedTeacherEmail || undefined,
      filamentType: filamentType || undefined,
      filamentColor: filamentColor || undefined,
      notes,
    });
  }, [
    option,
    printMode,
    studentName,
    studentClass,
    projectTitle,
    requestedDate,
    requestedStartTime,
    computedEndTime,
    estimatedMinutes,
    selectedProjectId,
    assignedTeacherEmail,
    filamentType,
    filamentColor,
    notes,
  ]);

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
  const needsStartTime = option === 'A' || (option === 'B' && printMode === 'self');
  const startTimeError = needsStartTime ? validateBookingStartTime(requestedStartTime) : null;
  const timeRangeError =
    option === 'A'
      ? startTimeError ??
        (computedEndTime ? validateBookingTimeRange(requestedStartTime, computedEndTime) : null)
      : startTimeError;

  function handleOptionChange(nextOption: BookingOption) {
    setOption(nextOption);
    if (nextOption === 'A') {
      setPrintMode('self');
    }
    setError(null);
    setSlicerFileError(null);

    const nextMax = nextOption === 'A' ? MAX_FILES_PER_BOOKING - 1 : MAX_FILES_PER_BOOKING;
    if (modelFiles.length > 0) {
      const compatible: File[] = [];
      let rejectedMessage: string | null = null;

      for (const file of modelFiles) {
        const recheckError = validateSingleBookingFile('model', nextOption, file);
        if (recheckError) {
          rejectedMessage = recheckError;
        } else if (compatible.length < nextMax) {
          compatible.push(file);
        } else {
          rejectedMessage = `สามารถแนบไฟล์ได้สูงสุด ${MAX_FILES_PER_BOOKING} ไฟล์ต่อคำขอ`;
        }
      }

      setModelFiles(compatible);
      setModelFileError(rejectedMessage);
    } else {
      setModelFileError(null);
    }
  }

  function handleAddModelFiles(incomingFiles: File[]) {
    setError(null);
    if (incomingFiles.length === 0) return;

    const existingKeys = new Set(
      modelFiles.map((f) => `${f.name}-${f.size}-${f.lastModified}`)
    );
    const nextList = [...modelFiles];
    let firstError: string | null = null;

    for (const file of incomingFiles) {
      const validationError = validateSingleBookingFile('model', option, file);
      if (validationError) {
        firstError ??= validationError;
        continue;
      }

      const key = `${file.name}-${file.size}-${file.lastModified}`;
      if (existingKeys.has(key)) continue;

      if (nextList.length >= maxModelFiles) {
        firstError ??= `สามารถแนบไฟล์ได้สูงสุด ${MAX_FILES_PER_BOOKING} ไฟล์ต่อคำขอ`;
        break;
      }

      existingKeys.add(key);
      nextList.push(file);
    }

    setModelFiles(nextList);
    setModelFileError(firstError);
  }

  function handleRemoveModelFile(index: number) {
    setError(null);
    setModelFileError(null);
    setModelFiles((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleClearAllModelFiles() {
    setError(null);
    setModelFileError(null);
    setModelFiles([]);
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

    const selectedTeacher = assignedTeacherEmail.trim()
      ? teachers.find(
          (t) => t.email.toLowerCase() === assignedTeacherEmail.trim().toLowerCase()
        ) ?? null
      : null;

    const selectedProject = selectedProjectId
      ? projects.find((p) => p.id === selectedProjectId) ?? null
      : null;

    if (!filamentType) {
      setError('กรุณาเลือกชนิดเส้นพลาสติก');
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
    let resolvedEndTime: string | null = null;
    if (option === 'A') {
      parsedMinutes = Number(estimatedMinutes);
      if (!Number.isFinite(parsedMinutes) || parsedMinutes <= 0) {
        setError('กรุณาระบุเวลาพิมพ์มากกว่า 0 นาที');
        return;
      }

      const startErr = validateBookingStartTime(requestedStartTime);
      if (startErr) {
        setError(startErr);
        return;
      }

      const calculated = computeAutoEndTime(requestedStartTime, parsedMinutes);
      if (!calculated) {
        setError('สามารถจองเวลาได้เฉพาะช่วง 09:00 – 18:00 น.');
        return;
      }

      const slotError = validateBookingTimeRange(requestedStartTime, calculated.endTime);
      if (slotError) {
        setError(slotError);
        return;
      }
      resolvedEndTime = calculated.endTime;
    } else if (printMode === 'self') {
      const startErr = validateBookingStartTime(requestedStartTime);
      if (startErr) {
        setError(startErr);
        return;
      }
      const fallbackEnd = computeAutoEndTime(requestedStartTime, 60);
      if (!fallbackEnd) {
        setError('สามารถจองเวลาได้เฉพาะช่วง 09:00 – 18:00 น.');
        return;
      }
      resolvedEndTime = fallbackEnd.endTime;
    }

    const fileError = validateBookingFiles(option, modelFiles, slicerImage, parsedMinutes);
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
      const baseUploadMeta = {
        studentName: studentName.trim(),
        classroom: studentClass.trim(),
        projectTitle: projectTitle.trim(),
        option,
      };

      const uploadQueue: Array<{ kind: 'model' | 'slicer'; file: File; fileIndex: number }> = [];
      if (option === 'A' && slicerImage) {
        uploadQueue.push({ kind: 'slicer', file: slicerImage, fileIndex: 1 });
      }
      modelFiles.forEach((file, idx) => {
        uploadQueue.push({ kind: 'model', file, fileIndex: idx + 1 });
      });

      updateProgress(BOOKING_PROGRESS_RANGES.PREPARE_END, PROGRESS_TEXT.PREPARE);
      await waitMs(120);

      // Stage 2 (15–70%): sequential Resumable Upload directly to Google Drive with byte progress
      // Stage 3 (70–88%): finalize file sharing permissions cleanly
      const initialTotalBytes = uploadQueue.reduce(
        (sum, item) => sum + Math.max(1, item.file.size),
        0
      );
      let completedBytesBeforeCurrent = 0;

      updateProgress(
        BOOKING_PROGRESS_RANGES.UPLOAD_START,
        PROGRESS_TEXT.UPLOAD,
        `ไฟล์ที่ 1/${uploadQueue.length} • 0 KB / ${formatUploadBytes(initialTotalBytes)}`
      );

      const uploadedDriveFiles: DriveFileItem[] = [];
      let firstModelDrive: DriveUploadResult | null = null;
      let firstSlicerDrive: DriveUploadResult | null = null;

      for (let idx = 0; idx < uploadQueue.length; idx += 1) {
        const item = uploadQueue[idx];
        const isLastFile = idx === uploadQueue.length - 1;
        let currentFileTotal = Math.max(1, item.file.size);

        const uploaded = await uploadBookingFileToDrive(
          item.file,
          item.kind,
          { ...baseUploadMeta, fileIndex: item.fileIndex },
          {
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
                `ไฟล์ที่ ${idx + 1}/${uploadQueue.length} • ${formatUploadBytes(combinedLoaded)} / ${formatUploadBytes(dynamicTotal)}`
              );
            },
            onUploadComplete: () => {
              if (isLastFile) {
                updateProgress(BOOKING_PROGRESS_RANGES.UPLOAD_END, PROGRESS_TEXT.DRIVE);
                startAsymptoticProgress(87.5, PROGRESS_TEXT.DRIVE, 0.14, 240);
              } else {
                const softCeiling = Math.min(68, progressRef.current + 3);
                startAsymptoticProgress(softCeiling, PROGRESS_TEXT.UPLOAD, 0.2, 240);
              }
            },
          }
        );

        stopAsymptoticProgress();
        uploadedForRollback.push(uploaded);
        completedBytesBeforeCurrent += currentFileTotal;

        uploadedDriveFiles.push({
          fileId: uploaded.fileId,
          fileUrl: uploaded.fileUrl,
          fileName: uploaded.fileName,
          sizeBytes: uploaded.sizeBytes,
          kind: uploaded.kind,
          mimeType: uploaded.mimeType,
        });

        if (item.kind === 'model' && !firstModelDrive) {
          firstModelDrive = uploaded;
        }
        if (item.kind === 'slicer' && !firstSlicerDrive) {
          firstSlicerDrive = uploaded;
        }
      }

      if (option === 'B' && !firstModelDrive) {
        throw new Error('อัปโหลดไฟล์โมเดลไปยัง Google Drive ไม่สำเร็จ');
      }
      if (option === 'A' && !firstSlicerDrive) {
        throw new Error('อัปโหลดภาพ Slicer ไปยัง Google Drive ไม่สำเร็จ');
      }

      updateProgress(BOOKING_PROGRESS_RANGES.DRIVE_END, PROGRESS_TEXT.DRIVE);

      // Stage 4: 88–96% — inserting the booking record into Supabase
      updateProgress(89, PROGRESS_TEXT.SAVE);
      startAsymptoticProgress(95, PROGRESS_TEXT.SAVE, 0.24, 200);

      const effectivePrintMode: PrintMode = option === 'A' ? 'self' : printMode;
      const teacherDisplayName = selectedTeacher
        ? selectedTeacher.full_name?.trim() || selectedTeacher.email
        : null;

      const { data: inserted, error: insertError } = await supabase
        .from('bookings')
        .insert({
          id: bookingId,
          user_id: user.id,
          student_email: user.email,
          student_name: studentName.trim(),
          student_class: studentClass.trim(),
          project_title: projectTitle.trim(),
          project_id: selectedProject?.id ?? null,
          project_name: selectedProject?.name ?? null,
          term_id: activeTerm?.id ?? null,
          requested_date: requestedDate,
          requested_start_time: needsStartTime ? requestedStartTime : null,
          requested_end_time: needsStartTime ? resolvedEndTime : null,
          option,
          print_mode: effectivePrintMode,
          estimated_minutes: parsedMinutes,
          assigned_teacher_email: selectedTeacher?.email ?? null,
          assigned_teacher_name: teacherDisplayName,
          filament_type: filamentType,
          filament_color: filamentColor.trim() || null,
          notes: notes.trim() || null,
          file_path: null,
          slicer_image_path: null,
          drive_file_id: firstModelDrive?.fileId ?? null,
          drive_file_url: firstModelDrive?.fileUrl ?? null,
          slicer_drive_file_id: firstSlicerDrive?.fileId ?? null,
          slicer_drive_url: firstSlicerDrive?.fileUrl ?? null,
          drive_files: uploadedDriveFiles,
        })
        .select(
          'id, pickup_code, student_email, student_class, project_title, project_name, option, print_mode, assigned_teacher_name, filament_type, filament_color'
        )
        .single();

      stopAsymptoticProgress();

      if (insertError || !inserted) {
        throw new Error(insertError?.message ?? 'ไม่สามารถบันทึกคำขอจองได้');
      }

      // Stage 5: 96–100% — finalizing pickup code, student/teacher email & LINE broadcast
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
        projectName: inserted.project_name ?? selectedProject?.name ?? null,
        studentClass: inserted.student_class,
        studentEmail: inserted.student_email,
        option: inserted.option as BookingOption,
        printMode: (inserted.print_mode as PrintMode) ?? effectivePrintMode,
        assignedTeacherName: inserted.assigned_teacher_name ?? teacherDisplayName,
        filamentType: inserted.filament_type ?? filamentType,
        filamentColor: inserted.filament_color ?? (filamentColor.trim() || null),
        fileCount: uploadedDriveFiles.length,
        emailSent,
      });

      // Reset inputs & clear draft for optional next booking
      clearBookingDraft();
      setProjectTitle('');
      setSelectedProjectId('');
      setEstimatedMinutes('');
      setNotes('');
      setModelFiles([]);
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
            <span>
              {activeTerm
                ? `${activeTerm.name} • เปิดจอง 09:00 – 18:00 น.`
                : 'เปิดรับจองวันจันทร์–ศุกร์ เวลา 09:00 – 18:00 น.'}
            </span>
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
            <span className="truncate">ทราบเวลาพิมพ์</span>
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
            <span className="truncate">ประเมินเวลาพิมพ์</span>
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
        {option === 'A' ? (
          <div className="flex items-start gap-3 rounded-2xl border border-blue-200/85 bg-blue-50/75 px-4 py-3.5 text-xs leading-relaxed text-blue-900">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-blue-600 shadow-2xs ring-1 ring-blue-200/80">
              <PrinterIcon className="h-4 w-4" />
            </div>
            <div className="space-y-0.5">
              <p className="font-bold text-blue-950">
                โหมดทราบเวลาพิมพ์ • นักเรียนมาใช้งานเครื่องพิมพ์ด้วยตนเอง
              </p>
              <p className="text-blue-800/90">
                กรุณามาใช้งานเครื่องพิมพ์ด้วยตนเองตามวันและเวลาที่จองไว้ โดยแนบภาพหน้าจอ Slicer พร้อมระบุเวลาพิมพ์ สามารถแนบไฟล์โมเดลเพิ่มได้เมื่อต้องการ
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 rounded-2xl border border-slate-200/85 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-800">
                เลือกรูปแบบการพิมพ์สำหรับโหมดประเมินเวลาพิมพ์ *
              </label>
              <span className="text-[11px] font-medium text-slate-500">เลือกได้ 1 ตัวเลือก</span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPrintMode('self')}
                aria-pressed={printMode === 'self'}
                className={`flex min-h-[56px] items-start gap-3 rounded-xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  printMode === 'self'
                    ? 'border-blue-500 bg-white shadow-xs ring-2 ring-blue-200/80'
                    : 'border-slate-200 bg-white/75 hover:border-blue-300 hover:bg-white'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    printMode === 'self'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <PrinterIcon className="h-4 w-4" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-slate-900">มาพิมพ์ด้วยตนเอง</p>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    มาใช้งานเครื่องพิมพ์ด้วยตนเองตามวันและเวลาที่จองไว้
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => setPrintMode('teacher')}
                aria-pressed={printMode === 'teacher'}
                className={`flex min-h-[56px] items-start gap-3 rounded-xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  printMode === 'teacher'
                    ? 'border-amber-500 bg-white shadow-xs ring-2 ring-amber-200/80'
                    : 'border-slate-200 bg-white/75 hover:border-amber-300 hover:bg-white'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    printMode === 'teacher'
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <UserAdminIcon className="h-4 w-4" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-slate-900">ให้ครูพิมพ์ให้</p>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    มอบหมายครูผู้ดูแลพิมพ์ให้แทน ไม่รับรองเวลาเสร็จตามกำหนด
                  </p>
                </div>
              </button>
            </div>

            {printMode === 'teacher' && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/95 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  กรณีเลือกให้ครูพิมพ์ให้ ระบบไม่สามารถรับรองว่าจะได้รับชิ้นงานตรงตามวันและเวลาที่กำหนด ครูผู้ดูแลจะประเมินเวลาและแจ้งกำหนดการให้ทราบทางอีเมล
                </span>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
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
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              โครงการหรือรายวิชา
            </label>
            <select
              disabled={submitting || loadingProjects}
              value={selectedProjectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
            >
              <option value="">
                {loadingProjects ? 'กำลังโหลดรายการ...' : 'งานทั่วไป / ไม่ระบุโครงการ'}
              </option>
              {projects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.name}
                  {proj.advisor_name ? ` • ${proj.advisor_name}` : ''}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-slate-500">
              เลือกโครงการหรือรายวิชาที่เกี่ยวข้อง ระบบจะเลือกครูที่ปรึกษาให้อัตโนมัติหากมีการกำหนดไว้
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              ครูผู้รับผิดชอบ
            </label>
            <select
              disabled={submitting || loadingTeachers}
              value={assignedTeacherEmail}
              onChange={(e) => setAssignedTeacherEmail(e.target.value)}
              className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
            >
              <option value="">
                {loadingTeachers ? 'กำลังโหลดรายชื่อครู...' : 'ไม่ระบุผู้ดูแล'}
              </option>
              {teachers.map((teacher) => (
                <option key={teacher.email} value={teacher.email}>
                  {teacher.full_name ? `${teacher.full_name} — ${teacher.email}` : teacher.email}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-slate-500">
              ไม่จำเป็นต้องระบุ หากเลือกครูผู้รับผิดชอบ ระบบจะส่งอีเมลแจ้งครูโดยตรงควบคู่กับ LINE OA
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              ชนิดเส้นพลาสติก *
            </label>
            <select
              required
              disabled={submitting}
              value={filamentType}
              onChange={(e) => setFilamentType(e.target.value)}
              className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
            >
              <option value="">เลือกชนิดเส้นพลาสติก</option>
              {FILAMENT_TYPE_OPTIONS.map((typeOption) => (
                <option key={typeOption} value={typeOption}>
                  {typeOption}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              สีเส้นพลาสติกที่ต้องการ
            </label>
            <select
              disabled={submitting}
              value={filamentColor}
              onChange={(e) => setFilamentColor(e.target.value)}
              className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
            >
              <option value="">ไม่ระบุ</option>
              {FILAMENT_COLOR_OPTIONS.map((colorOption) => (
                <option key={colorOption} value={colorOption}>
                  {colorOption}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-slate-500">เลือกหรือไม่เลือกก็ได้ ตามสีที่มีในห้องปฏิบัติการ</p>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              วันที่ต้องการพิมพ์ *
            </label>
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
            ) : option === 'B' && printMode === 'teacher' ? (
              <p className="mt-1.5 text-[11px] text-slate-500">
                เลือกได้เฉพาะวันจันทร์–ศุกร์ กรณีให้ครูพิมพ์ให้ไม่ต้องระบุเวลา ครูจะประเมินและแจ้งกำหนดการทางอีเมล
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-500">เลือกได้เฉพาะวันจันทร์ถึงวันศุกร์</p>
            )}
          </div>

          {option === 'B' && printMode === 'self' && (
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                เวลาที่จะมาพิมพ์ 09:00 – 18:00 น. *
              </label>
              <input
                type="time"
                required
                min={BOOKING_OPEN_TIME}
                max={BOOKING_CLOSE_TIME}
                value={requestedStartTime}
                onChange={(e) => setRequestedStartTime(e.target.value)}
                aria-invalid={Boolean(timeRangeError)}
                className={`lab-input num-tabular px-3.5 py-2.5 text-base sm:text-sm ${
                  timeRangeError ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500' : ''
                }`}
              />
              {timeRangeError ? (
                <p className="mt-1.5 text-xs font-semibold text-rose-600">{timeRangeError}</p>
              ) : (
                <p className="mt-1.5 text-[11px] text-blue-700">
                  ระบุเวลาที่จะมาเริ่มใช้งานเครื่องพิมพ์ด้วยตนเอง ครูจะประเมินระยะเวลาพิมพ์จากไฟล์ .stl ให้ภายหลัง
                </p>
              )}
            </div>
          )}

          {option === 'A' && (
            <>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  เวลาพิมพ์เป็นนาที *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value)}
                  placeholder="เช่น 95"
                  className="lab-input num-tabular px-3.5 py-2.5 text-base sm:text-sm"
                />
                <p className="mt-1.5 text-[11px] text-blue-700">
                  ควรกรอกระยะเวลาพิมพ์ตามค่าที่คำนวณได้จากโปรแกรม Slicer
                </p>
              </div>

              <div className="sm:col-span-2">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    ช่วงเวลาที่ต้องการจอง 09:00 – 18:00 น. *
                  </label>
                  {parsedEstimatedMinutes !== null && (
                    <span className="num-tabular rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                      ระยะเวลาพิมพ์ {parsedEstimatedMinutes} นาที
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="mb-1 block text-[11px] font-medium text-slate-500">เวลาเริ่มต้น</span>
                    <input
                      type="time"
                      required
                      min={BOOKING_OPEN_TIME}
                      max={BOOKING_CLOSE_TIME}
                      value={requestedStartTime}
                      onChange={(e) => setRequestedStartTime(e.target.value)}
                      aria-invalid={Boolean(timeRangeError)}
                      className={`lab-input num-tabular px-3.5 py-2.5 text-base sm:text-sm ${
                        timeRangeError ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500' : ''
                      }`}
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-slate-500">เวลาสิ้นสุด</span>
                      <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                        คำนวณอัตโนมัติ
                      </span>
                    </div>
                    <div
                      aria-live="polite"
                      className={`num-tabular flex min-h-[44px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-base font-bold sm:text-sm ${
                        autoEndResult?.exceedsClose
                          ? 'border-amber-300 bg-amber-50/80 text-amber-900'
                          : computedEndTime
                            ? 'border-blue-200 bg-blue-50/60 text-blue-800'
                            : 'border-slate-200 bg-slate-50 text-slate-400'
                      }`}
                    >
                      <span>{computedEndTime ? `${computedEndTime} น.` : 'รอระบุนาทีพิมพ์'}</span>
                    </div>
                  </div>
                </div>
                {timeRangeError ? (
                  <p className="mt-1.5 text-xs font-semibold text-rose-600">{timeRangeError}</p>
                ) : autoEndResult?.exceedsClose ? (
                  <p className="num-tabular mt-1.5 text-[11px] font-medium text-amber-700">
                    เวลาพิมพ์รวมเสร็จประมาณ {autoEndResult.projectedEndTime} น. ระบบกำหนดเวลาสิ้นสุดที่ 18:00 น. ให้อัตโนมัติ หรือกรุณาเลือกเวลาเริ่มต้นให้เร็วขึ้น
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-blue-700">
                    ระบบคำนวณเวลาสิ้นสุดให้อัตโนมัติจากเวลาเริ่มต้นและระยะเวลาพิมพ์จากโปรแกรม Slicer ภายในเวลา 09:00 – 18:00 น.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {option === 'A' ? (
            <>
              <FileDropzone
                label="ภาพหน้าจอ Slicer *"
                accept="image/*"
                helperText="เลือกภาพ PNG, JPG หรือ WEBP สูงสุด 50 MB"
                file={slicerImage}
                errorMessage={slicerFileError}
                disabled={submitting}
                onChange={handleSlicerImageChange}
              />
              <MultiFileDropzone
                label="ไฟล์โมเดล .stl หรือ .gcode เพิ่มเติม"
                helperText="ไม่จำเป็นต้องส่งไฟล์ในโหมดนี้ หรือแนบเพิ่มได้สูงสุด 9 ไฟล์ ไม่เกิน 50 MB ต่อไฟล์"
                files={modelFiles}
                maxFiles={maxModelFiles}
                errorMessage={modelFileError}
                disabled={submitting}
                onAddFiles={handleAddModelFiles}
                onRemoveFile={handleRemoveModelFile}
                onClearAll={handleClearAllModelFiles}
              />
            </>
          ) : (
            <div className="sm:col-span-2">
              <MultiFileDropzone
                label="ไฟล์โมเดล .stl *"
                helperText="เลือกไฟล์ .stl ได้สูงสุด 10 ไฟล์ ไม่เกิน 50 MB ต่อไฟล์"
                files={modelFiles}
                maxFiles={maxModelFiles}
                errorMessage={modelFileError}
                disabled={submitting}
                onAddFiles={handleAddModelFiles}
                onRemoveFile={handleRemoveModelFile}
                onClearAll={handleClearAllModelFiles}
              />
            </div>
          )}
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-700">หมายเหตุเพิ่มเติม</label>
        <textarea
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="เช่น ความละเอียด 0.2mm, Infill 20%, รายละเอียดประกอบเพิ่มเติม"
          className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
        />
      </div>

      <div className="flex justify-end border-t border-slate-200/80 pt-4">
        <button
          type="submit"
          disabled={submitting || isRequestedDateWeekend || Boolean(timeRangeError)}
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
