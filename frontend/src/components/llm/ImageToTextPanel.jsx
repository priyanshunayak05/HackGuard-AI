import React, { useState } from 'react';
import { Image as ImageIcon, ScanText, X, Copy } from 'lucide-react';
import Button from '../common/Button';
import { useToast } from '../common/Toast';
import { describeImage } from '../../services/llmService';
import FileDropzone from './FileDropzone';
import useObjectUrl from './useObjectUrl';
import { formatBytes } from './fileUtils';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export default function ImageToTextPanel() {
  const { toast } = useToast();
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const previewUrl = useObjectUrl(file);

  function chooseFile(next) {
    setFile(next);
    setResult(null);
    setError('');
  }

  async function handleDescribe() {
    if (!file) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await describeImage(file);
      setResult(res.result);
    } catch (err) {
      setError(err.message || 'Could not describe the image.');
    } finally {
      setLoading(false);
    }
  }

  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(result.caption);
      toast('Copied to clipboard.', 'success');
    } catch {
      toast('Could not copy the text.', 'error');
    }
  }

  return (
    <section className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-5">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 text-brand-ai flex items-center justify-center shrink-0">
          <ImageIcon className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-graphite">Image to Text</h2>
          <p className="text-xs text-muted mt-0.5">
            Upload a photo. A Hugging Face model describes it in words.
          </p>
        </div>
      </div>

      {!file ? (
        <FileDropzone
          accept="image/png,image/jpeg,image/webp,image/gif"
          maxBytes={MAX_IMAGE_BYTES}
          title="Drop a photo here or click to choose"
          hint="PNG, JPEG, WebP or GIF, up to 8 MB"
          onFile={chooseFile}
          onReject={(message) => toast(message, 'error')}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-surface-soft border border-border-subtle">
            <div className="flex items-center gap-2 min-w-0">
              <ImageIcon className="w-4 h-4 text-brand-ai shrink-0" />
              <span className="text-xs font-medium text-graphite truncate">{file.name}</span>
              <span className="text-[11px] text-muted font-mono shrink-0">{formatBytes(file.size)}</span>
            </div>
            <button
              type="button"
              onClick={() => chooseFile(null)}
              disabled={loading}
              className="p-1.5 text-muted hover:text-red-500 transition-colors disabled:opacity-50 shrink-0"
              title="Remove image"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {previewUrl && (
            <img
              src={previewUrl}
              alt="Uploaded preview"
              className="w-full max-h-96 object-contain rounded-lg border border-border-subtle bg-surface-soft"
            />
          )}

          <Button icon={ScanText} loading={loading} onClick={handleDescribe}>
            {loading ? 'Reading image…' : 'Convert to text'}
          </Button>
        </div>
      )}

      {error && (
        <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-lg p-2.5">{error}</p>
      )}

      {result && (
        <div className="border-t border-border-subtle pt-5 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-bold text-slate-deep uppercase tracking-wider font-mono">
              Text from image
            </div>
            <button
              type="button"
              onClick={copyCaption}
              className="flex items-center gap-1.5 text-xs text-muted hover:text-graphite transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy
            </button>
          </div>
          <p className="text-sm text-graphite leading-relaxed bg-surface-soft border border-border-subtle rounded-lg p-3">
            {result.caption}
          </p>
          <p className="text-[11px] text-muted font-mono">
            {result.provider === 'groq' ? 'Groq' : 'Hugging Face'} · {result.model}
          </p>
          {result.note && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">{result.note}</p>
          )}
        </div>
      )}
    </section>
  );
}
