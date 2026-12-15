import { useEffect, useId, useState, type ChangeEvent } from 'react';
import { formatUploadBytes } from '../../lib/storage';
import { TrashIcon, UploadModelIcon } from '../icons/SvgIcons';

interface FileDropzoneProps {
  label: string;
  accept?: string;
  helperText: string;
  file: File | null;
  errorMessage?: string | null;
  disabled?: boolean;
  onChange: (file: File | null) => void;
}

export function FileDropzone({
  label,
  accept,
  helperText,
  file,
  errorMessage,
  disabled = false,
  onChange,
}: FileDropzoneProps) {
  const inputId = useId();
  const [inputResetKey, setInputResetKey] = useState(0);

  // Reset the native <input> only when no valid file is held.
  // Never clear e.target.value inside onChange while a valid file is attached on Android WebView.
  useEffect(() => {
    if (!file) {
      setInputResetKey((prev) => prev + 1);
    }
  }, [file, errorMessage]);

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] ?? null;
    if (selected) {
      onChange(selected);
    }
  }

  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-semibold text-slate-700">{label}</span>

      <input
        key={inputResetKey}
        id={inputId}
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={handleInputChange}
      />

      <label
        htmlFor={inputId}
        className={`group flex min-h-[126px] flex-col items-center justify-center rounded-xl border border-dashed px-4 py-5 text-center transition ${
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
        } ${
          errorMessage
            ? 'border-rose-300 bg-rose-50/50 hover:border-rose-400'
            : file
              ? 'border-emerald-300 bg-emerald-50/60 hover:border-emerald-400'
              : 'border-slate-300 bg-slate-50/80 hover:border-blue-400 hover:bg-blue-50/40'
        }`}
      >
        <div
          className={`mb-2.5 flex h-11 w-11 items-center justify-center rounded-xl border ${
            errorMessage
              ? 'border-rose-200 bg-white text-rose-600'
              : file
                ? 'border-emerald-200 bg-white text-emerald-600'
                : 'border-slate-200 bg-white text-blue-600 group-hover:border-blue-200'
          }`}
        >
          <UploadModelIcon className="h-6 w-6" />
        </div>

        {file ? (
          <div className="max-w-full space-y-0.5">
            <p className="line-clamp-2 break-all text-xs font-semibold text-emerald-800">
              {file.name}
            </p>
            <p className="num-tabular text-[11px] font-medium text-emerald-700">
              {formatUploadBytes(file.size)}
            </p>
          </div>
        ) : (
          <div className="text-xs font-medium text-slate-500">{helperText}</div>
        )}
      </label>

      {file && (
        <div className="flex items-center justify-end gap-2 pt-0.5">
          <label
            htmlFor={inputId}
            className={`inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:text-slate-900 ${
              disabled ? 'pointer-events-none opacity-50' : 'cursor-pointer'
            }`}
          >
            เปลี่ยนไฟล์
          </label>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(null)}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-rose-200 bg-rose-50/80 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            ลบไฟล์
          </button>
        </div>
      )}

      {errorMessage && (
        <p className="text-xs font-medium text-rose-600" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

interface MultiFileDropzoneProps {
  label: string;
  accept?: string;
  helperText: string;
  files: File[];
  maxFiles: number;
  errorMessage?: string | null;
  disabled?: boolean;
  onAddFiles: (newFiles: File[]) => void;
  onRemoveFile: (index: number) => void;
  onClearAll: () => void;
}

export function MultiFileDropzone({
  label,
  accept,
  helperText,
  files,
  maxFiles,
  errorMessage,
  disabled = false,
  onAddFiles,
  onRemoveFile,
  onClearAll,
}: MultiFileDropzoneProps) {
  const inputId = useId();
  const [inputResetKey, setInputResetKey] = useState(0);
  const reachedMax = files.length >= maxFiles;

  useEffect(() => {
    if (files.length === 0) {
      setInputResetKey((prev) => prev + 1);
    }
  }, [files.length, errorMessage]);

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    const selectedList = e.target.files ? Array.from(e.target.files) : [];
    if (selectedList.length > 0) {
      onAddFiles(selectedList);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="block text-xs font-semibold text-slate-700">{label}</span>
        <span className="num-tabular rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
          {files.length} / {maxFiles} ไฟล์
        </span>
      </div>

      <input
        key={inputResetKey}
        id={inputId}
        type="file"
        multiple
        accept={accept}
        disabled={disabled || reachedMax}
        className="sr-only"
        onChange={handleInputChange}
      />

      <label
        htmlFor={inputId}
        className={`group flex min-h-[118px] flex-col items-center justify-center rounded-xl border border-dashed px-4 py-4 text-center transition ${
          disabled || reachedMax ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
        } ${
          errorMessage
            ? 'border-rose-300 bg-rose-50/50 hover:border-rose-400'
            : files.length > 0
              ? 'border-emerald-300 bg-emerald-50/50 hover:border-emerald-400'
              : 'border-slate-300 bg-slate-50/80 hover:border-blue-400 hover:bg-blue-50/40'
        }`}
      >
        <div
          className={`mb-2 flex h-10 w-10 items-center justify-center rounded-xl border ${
            errorMessage
              ? 'border-rose-200 bg-white text-rose-600'
              : files.length > 0
                ? 'border-emerald-200 bg-white text-emerald-600'
                : 'border-slate-200 bg-white text-blue-600 group-hover:border-blue-200'
          }`}
        >
          <UploadModelIcon className="h-5 w-5" />
        </div>

        {reachedMax ? (
          <p className="text-xs font-semibold text-emerald-800">
            เลือกครบจำนวนสูงสุด {maxFiles} ไฟล์แล้ว
          </p>
        ) : files.length > 0 ? (
          <p className="text-xs font-semibold text-emerald-800">
            แตะเพื่อเพิ่มไฟล์ชิ้นงานได้อีกสูงสุด {maxFiles - files.length} ไฟล์
          </p>
        ) : (
          <div className="text-xs font-medium text-slate-500">{helperText}</div>
        )}
      </label>

      {files.length > 0 && (
        <div className="space-y-2 rounded-xl border border-slate-200/80 bg-white/80 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-600">
              รายการไฟล์ที่แนบ
            </span>
            {files.length > 1 && (
              <button
                type="button"
                disabled={disabled}
                onClick={onClearAll}
                className="inline-flex min-h-[32px] items-center rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
              >
                ล้างทั้งหมด
              </button>
            )}
          </div>

          <ul className="space-y-1.5">
            {files.map((item, idx) => (
              <li
                key={`${item.name}-${item.size}-${item.lastModified}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-slate-50/70 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-800">
                    {idx + 1}. {item.name}
                  </p>
                  <p className="num-tabular text-[11px] font-medium text-slate-500">
                    {formatUploadBytes(item.size)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onRemoveFile(idx)}
                  aria-label={`ลบไฟล์ ${item.name}`}
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-rose-200/80 bg-white px-2 text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {errorMessage && (
        <p className="text-xs font-medium text-rose-600" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
