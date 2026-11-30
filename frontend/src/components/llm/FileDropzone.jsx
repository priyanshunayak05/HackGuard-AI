import React, { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';

// Single mode: onFile(file). Multiple mode: onFiles([files]).
export default function FileDropzone({
  accept,
  maxBytes,
  title,
  hint,
  disabled = false,
  compact = false,
  multiple = false,
  onFile,
  onFiles,
  onReject,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const rules = accept.split(',').map((rule) => rule.trim().toLowerCase());

  function isAllowed(file) {
    const name = file.name.toLowerCase();
    const type = (file.type || '').toLowerCase();
    return rules.some((rule) => {
      if (rule.startsWith('.')) return name.endsWith(rule);
      if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
      return type === rule;
    });
  }

  function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const valid = [];
    let rejection = '';
    for (const file of files) {
      if (!isAllowed(file)) {
        rejection = `"${file.name}" is not a supported file type.`;
      } else if (maxBytes && file.size > maxBytes) {
        rejection = `"${file.name}" is too large (max ${Math.round(maxBytes / 1024 / 1024)} MB).`;
      } else {
        valid.push(file);
      }
    }

    if (rejection) onReject?.(rejection);
    if (valid.length === 0) return;

    if (multiple) onFiles?.(valid);
    else onFile?.(valid[0]);
  }

  function openPicker() {
    if (!disabled) inputRef.current?.click();
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={openPicker}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openPicker();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!disabled) handleFiles(e.dataTransfer.files);
      }}
      className={`flex flex-col items-center justify-center gap-2 text-center px-4 ${
        compact ? 'py-5' : 'py-10'
      } rounded-lg border-2 border-dashed cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-signal-blue/30 ${
        dragging
          ? 'border-signal-blue bg-signal-blue-light'
          : 'border-border-strong bg-surface-subtle hover:bg-surface-soft'
      } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
    >
      <UploadCloud className={compact ? 'w-6 h-6 text-signal-blue' : 'w-8 h-8 text-signal-blue'} />
      <div className="text-sm font-semibold text-graphite">{title}</div>
      {hint && <div className="text-xs text-muted">{hint}</div>}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        disabled={disabled}
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
