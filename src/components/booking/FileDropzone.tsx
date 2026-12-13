import { useRef } from 'react';
import { UploadModelIcon } from '../icons/SvgIcons';

interface FileDropzoneProps {
  label: string;
  accept: string;
  helperText: string;
  file: File | null;
  onChange: (file: File | null) => void;
}

export function FileDropzone({ label, accept, helperText, file, onChange }: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-slate-700">{label}</label>
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
        className={`group flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition ${
          file
            ? 'border-emerald-300 bg-emerald-50/60 hover:border-emerald-400'
            : 'border-slate-300 bg-slate-50/80 hover:border-blue-400 hover:bg-blue-50/40'
        }`}
      >
        <div
          className={`mb-2.5 flex h-11 w-11 items-center justify-center rounded-xl border ${
            file
              ? 'border-emerald-200 bg-white text-emerald-600'
              : 'border-slate-200 bg-white text-blue-600 group-hover:border-blue-200'
          }`}
        >
          <UploadModelIcon className="h-6 w-6" />
        </div>
        {file ? (
          <div className="text-xs font-semibold text-emerald-700">
            {file.name} • {(file.size / 1024 / 1024).toFixed(2)} MB
          </div>
        ) : (
          <div className="text-xs font-medium text-slate-500">{helperText}</div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        />
      </div>
    </div>
  );
}
