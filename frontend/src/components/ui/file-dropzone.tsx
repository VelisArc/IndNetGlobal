'use client';

import React, { useRef, useState } from 'react';
import { Upload, X, File, FileText, Image as ImageIcon } from 'lucide-react';

interface FileDropzoneProps {
  onFilesSelected: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  maxSize?: number;
  maxFiles?: number;
}

export function FileDropzone({
  onFilesSelected,
  accept = 'image/*,.pdf,.doc,.docx,.xls,.xlsx',
  multiple = true,
  maxSize = 10 * 1024 * 1024,
  maxFiles = 5,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');

  const handleFiles = (newFiles: FileList | File[]) => {
    setError('');
    const arr = Array.from(newFiles);
    if (files.length + arr.length > maxFiles) {
      setError(`Maximum ${maxFiles} files allowed`);
      return;
    }
    const oversized = arr.find((f) => f.size > maxSize);
    if (oversized) {
      setError(`File "${oversized.name}" exceeds ${maxSize / 1024 / 1024}MB limit`);
      return;
    }
    const updated = [...files, ...arr];
    setFiles(updated);
    onFilesSelected(updated);
  };

  const removeFile = (index: number) => {
    const updated = files.filter((_, i) => i !== index);
    setFiles(updated);
    onFilesSelected(updated);
  };

  const getIcon = (type: string) => {
    if (type.startsWith('image/')) return <ImageIcon className="w-5 h-5 text-primary-600" />;
    if (type.includes('pdf')) return <FileText className="w-5 h-5 text-danger-500" />;
    return <File className="w-5 h-5 text-text-muted" />;
  };

  return (
    <div className="w-full">
      <div
        role="button"
        tabIndex={0}
        aria-label="File upload dropzone"
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
          dragOver ? 'border-primary-500 bg-primary-50' : 'border-border hover:border-primary-400 hover:bg-surface-muted'
        }`}
      >
        <Upload className="w-8 h-8 text-text-light mx-auto mb-3" />
        <p className="text-sm font-medium text-text mb-1">
          Drop files here or click to browse
        </p>
        <p className="text-xs text-text-muted">
          Max {maxFiles} files, up to {maxSize / 1024 / 1024}MB each
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => e.target.files && handleFiles(e.target.files)}
        className="hidden"
      />

      {error && <p className="mt-2 text-sm text-danger-600">{error}</p>}

      {files.length > 0 && (
        <div className="mt-3 space-y-2">
          {files.map((file, i) => (
            <div key={i} className="flex items-center gap-3 p-2 bg-surface-muted rounded-lg">
              {getIcon(file.type)}
              <div className="flex-1 min-w-0">
                <p className="text-sm text-text truncate">{file.name}</p>
                <p className="text-xs text-text-muted">{(file.size / 1024).toFixed(1)} KB</p>
              </div>
              <button
                onClick={() => removeFile(i)}
                className="p-1 text-text-light hover:text-danger-500 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
