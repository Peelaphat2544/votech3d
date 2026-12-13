import { useEffect, useId, useState, type ChangeEvent } from 'react';
import { formatUploadBytes } from '../../lib/storage';
import { UploadModelIcon } from '../icons/SvgIcons';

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

  // Reset the native <input> only when no valid file is held (after clear, rejection, or successful submit).
  // Never clear e.target.value inside onChange while a valid file is attached, because Android Chromium/WebView
  // can detach the underlying content:// URI handle and abort subsequent XHR uploads with ERR_UPLOAD_FILE_CHANGED.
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

      {/* Keep native file input outside <label> as sr-only (avoid display:none & JS .click() bugs on Android 15 / LINE WebView) */}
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
          disabled
            ? 'cursor-not-allowed opacity-60'
            : 'cursor-pointer'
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
            className={`inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:text-slate-900 ${
              disabled ? 'pointer-events-none opacity-50' : 'cursor-pointer'
            }`}
          >
            เปลี่ยนไฟล์
          </label>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(null)}
            className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-rose-200 bg-rose-50/80 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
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
