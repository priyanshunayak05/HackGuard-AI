import React from 'react';

const OPTIONS = [
  {
    value: true,
    label: 'Yes',
    hint: 'Team leaders can submit again after results are published. Their results go back to "not published" until you publish again.',
  },
  {
    value: false,
    label: 'No',
    hint: 'Submissions are locked once you publish the results.',
  },
];

export default function ResubmissionOption({ value, onChange }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-semibold text-graphite">
        Allow team leaders to resubmit after results are published?
      </legend>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {OPTIONS.map((option) => {
          const selected = value === option.value;
          return (
            <label
              key={option.label}
              className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                selected
                  ? 'border-signal-blue bg-signal-blue-light'
                  : 'border-border-subtle bg-surface-white hover:bg-surface-soft'
              }`}
            >
              <input
                type="radio"
                name="allowResubmission"
                className="mt-0.5 accent-signal-blue"
                checked={selected}
                onChange={() => onChange(option.value)}
              />
              <span>
                <span className="block text-sm font-semibold text-graphite">{option.label}</span>
                <span className="block text-xs text-muted leading-relaxed mt-0.5">{option.hint}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
