import React from 'react';
import { FileText, Image as ImageIcon, X, ExternalLink } from 'lucide-react';
import { useToast } from '../common/Toast';
import FileDropzone from './FileDropzone';
import useObjectUrl from './useObjectUrl';
import { formatBytes } from './fileUtils';

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGES = 5;

function PdfChip({ file, onRemove, disabled }) {
  const url = useObjectUrl(file);
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-surface-soft border border-border-subtle">
      <div className="flex items-center gap-2 min-w-0">
        <FileText className="w-4 h-4 text-signal-blue shrink-0" />
        <span className="text-xs font-medium text-graphite truncate">{file.name}</span>
        <span className="text-[11px] text-muted font-mono shrink-0">{formatBytes(file.size)}</span>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="p-1.5 text-muted hover:text-graphite transition-colors"
            title="Open PDF in a new tab"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        )}
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          className="p-1.5 text-muted hover:text-red-500 transition-colors disabled:opacity-50"
          title="Remove PDF"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function ImageThumb({ file, onRemove, disabled }) {
  const url = useObjectUrl(file);
  return (
    <div className="relative group rounded-lg overflow-hidden border border-border-subtle bg-surface-soft">
      {url && <img src={url} alt={file.name} className="w-full h-24 object-cover" />}
      <div className="px-2 py-1 text-[10px] text-muted font-mono truncate">{file.name}</div>
      <button
        type="button"
        onClick={onRemove}
        disabled={disabled}
        className="absolute top-1 right-1 p-1 rounded-full bg-graphite/70 text-white hover:bg-red-600 transition-colors disabled:opacity-50"
        title="Remove image"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
}

export default function SubmissionAttachmentsField({
  pdfFile,
  onPdfChange,
  imageFiles,
  onImagesChange,
  disabled = false,
}) {
  const { toast } = useToast();

  function addImages(newFiles) {
    const room = MAX_IMAGES - imageFiles.length;
    if (room <= 0) {
      toast(`You can attach up to ${MAX_IMAGES} images.`, 'error');
      return;
    }
    if (newFiles.length > room) {
      toast(`Only ${MAX_IMAGES} images are allowed; extra files were skipped.`, 'info');
    }
    onImagesChange([...imageFiles, ...newFiles.slice(0, room)]);
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="space-y-2">
        <label className="block text-xs font-semibold text-graphite">
          Project document (PDF) <span className="font-normal text-muted">— optional</span>
        </label>
        {pdfFile ? (
          <PdfChip file={pdfFile} disabled={disabled} onRemove={() => onPdfChange(null)} />
        ) : (
          <FileDropzone
            compact
            accept="application/pdf,.pdf"
            maxBytes={MAX_PDF_BYTES}
            title="Add a PDF"
            hint="Report or pitch deck, up to 10 MB"
            disabled={disabled}
            onFile={onPdfChange}
            onReject={(message) => toast(message, 'error')}
          />
        )}
        <p className="text-[11px] text-muted flex items-center gap-1">
          <FileText className="w-3 h-3" /> The text is read and shown to the AI evaluator.
        </p>
      </div>

      <div className="space-y-2">
        <label className="block text-xs font-semibold text-graphite">
          Screenshots / photos <span className="font-normal text-muted">— optional, up to {MAX_IMAGES}</span>
        </label>
        {imageFiles.length < MAX_IMAGES && (
          <FileDropzone
            compact
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif"
            maxBytes={MAX_IMAGE_BYTES}
            title="Add images"
            hint="PNG, JPEG, WebP or GIF, up to 8 MB each"
            disabled={disabled}
            onFiles={addImages}
            onReject={(message) => toast(message, 'error')}
          />
        )}
        {imageFiles.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {imageFiles.map((file, index) => (
              <ImageThumb
                key={`${file.name}-${file.size}-${index}`}
                file={file}
                disabled={disabled}
                onRemove={() => onImagesChange(imageFiles.filter((_, i) => i !== index))}
              />
            ))}
          </div>
        )}
        <p className="text-[11px] text-muted flex items-center gap-1">
          <ImageIcon className="w-3 h-3" /> Each image is described in text for the AI evaluator.
        </p>
      </div>
    </div>
  );
}
