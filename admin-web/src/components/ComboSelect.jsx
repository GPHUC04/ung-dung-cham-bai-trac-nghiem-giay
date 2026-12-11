import React, { useState, useEffect } from 'react';

const CUSTOM_VALUE = '__CUSTOM__';

/**
 * Dropdown chọn sẵn danh sách gợi ý + tùy chọn "+ Khác (Tự nhập...)".
 */
export const ComboSelect = ({
  value = '',
  onChange,
  options = [],
  placeholder = 'Nhập tên mới...',
  customLabel = '+ Khác (Tự nhập...)',
  required = false,
  className = 'w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white',
}) => {
  const uniqueOptions = Array.from(new Set(options.filter(Boolean)));
  const isPreset = uniqueOptions.some(
    (opt) => opt.trim().toLowerCase() === (value || '').trim().toLowerCase()
  );

  const [isCustomMode, setIsCustomMode] = useState(Boolean(value && !isPreset));

  useEffect(() => {
    if (value && !isPreset) {
      setIsCustomMode(true);
    } else if (isPreset) {
      setIsCustomMode(false);
    }
  }, [value, isPreset]);

  const selectValue = isCustomMode ? CUSTOM_VALUE : (value || '');

  const handleSelectChange = (e) => {
    const val = e.target.value;
    if (val === CUSTOM_VALUE) {
      setIsCustomMode(true);
      onChange('');
    } else {
      setIsCustomMode(false);
      onChange(val);
    }
  };

  return (
    <div className="space-y-2">
      <select
        value={selectValue}
        onChange={handleSelectChange}
        required={required && !isCustomMode}
        className={className}
      >
        <option value="">-- Chọn --</option>
        {uniqueOptions.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
        <option value={CUSTOM_VALUE}>{customLabel}</option>
      </select>

      {isCustomMode && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          autoFocus
          className={className}
        />
      )}
    </div>
  );
};

