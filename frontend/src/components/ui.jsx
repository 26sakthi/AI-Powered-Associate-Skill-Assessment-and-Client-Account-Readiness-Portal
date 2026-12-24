import { ArrowUpRight, Loader2, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { safeHttpUrl, skillKey } from '../lib/utils';

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="mb-8 border-b border-line pb-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-1 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted">
              {eyebrow}
            </p>
          )}
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[26px]">
            {title}
          </h1>
          {description && (
            <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-ink-secondary">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function SectionHeading({ title, meta, action }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
      <div className="flex items-baseline gap-2.5">
        <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {meta && <span className="font-mono text-[11px] text-ink-muted">{meta}</span>}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  const variants = {
    primary: 'bg-ink text-white border-ink hover:bg-[#2a2a27]',
    secondary: 'bg-white text-ink border-line-strong hover:bg-surface-subtle hover:border-ink/40',
    ghost: 'bg-transparent text-ink-secondary border-transparent hover:text-ink hover:bg-surface-rail',
    danger: 'bg-white text-[#991b1b] border-[#fca5a5] hover:bg-[#fef2f2]',
  };
  const sizes = {
    sm: 'px-2.5 py-1 text-xs',
    md: 'px-3.5 py-1.5 text-[13px]',
    lg: 'px-4 py-2 text-[13.5px]',
  };
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

export function StatusDot({ tone = 'neutral', children, className = '' }) {
  const dotColors = {
    neutral: 'bg-ink-muted',
    ready: 'bg-[#15803d]',
    warn: 'bg-[#d97706]',
    fail: 'bg-[#dc2626]',
  };
  const textColors = {
    neutral: 'text-ink-secondary',
    ready: 'text-[#166534]',
    warn: 'text-[#92400e]',
    fail: 'text-[#991b1b]',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${textColors[tone]} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dotColors[tone]}`} />
      {children}
    </span>
  );
}

export function Notice({ tone = 'neutral', title, children, className = '' }) {
  const styles = {
    neutral: 'border-l-ink bg-surface-subtle text-ink-secondary',
    success: 'border-l-[#15803d] bg-[#f4faf6] text-[#14532d]',
    warning: 'border-l-[#d97706] bg-[#fffcf2] text-[#78350f]',
    error: 'border-l-[#dc2626] bg-[#fef6f6] text-[#7f1d1d]',
  };
  return (
    <div className={`border border-line border-l-2 px-3.5 py-2.5 text-[12.5px] leading-relaxed ${styles[tone]} ${className}`}>
      {title && <p className="font-semibold text-ink">{title}</p>}
      <div className={title ? 'mt-0.5' : ''}>{children}</div>
    </div>
  );
}

export function EmptyLine({ title, description, action }) {
  return (
    <div className="border-t border-b border-dashed border-line-strong py-12 text-center">
      <p className="text-sm font-medium text-ink">{title}</p>
      {description && (
        <p className="mx-auto mt-1 max-w-md text-[13px] text-ink-secondary">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function FieldLabel({ htmlFor, children, meta }) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1 flex items-baseline justify-between text-xs font-medium text-ink"
    >
      <span>{children}</span>
      {meta && <span className="font-mono text-[11px] font-normal text-ink-muted">{meta}</span>}
    </label>
  );
}

export function SkillInput({
  label,
  value = [],
  onChange,
  placeholder = 'Add skill, press Enter',
  suggestions = [],
  maxItems = 20,
  hint,
}) {
  const [draft, setDraft] = useState('');
  const [dupNote, setDupNote] = useState('');

  const add = (raw) => {
    const parts = String(raw || '')
      .split(',')
      .map((s) => s.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    if (!parts.length) return;

    const existing = new Set(value.map(skillKey));
    const next = [...value];
    let skipped = false;

    for (const part of parts) {
      if (next.length >= maxItems) break;
      const key = skillKey(part);
      if (existing.has(key)) {
        skipped = true;
        continue;
      }
      existing.add(key);
      next.push(part);
    }

    setDupNote(skipped ? 'Duplicate skill ignored.' : '');
    onChange(next);
    setDraft('');
  };

  const remove = (target) => {
    setDupNote('');
    onChange(value.filter((item) => item !== target));
  };

  const existing = new Set(value.map(skillKey));
  const unusedSuggestions = suggestions.filter((s) => !existing.has(skillKey(s)));

  return (
    <div>
      {label && <FieldLabel meta={`${value.length}/${maxItems}`}>{label}</FieldLabel>}
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (dupNote) setDupNote('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add(draft);
            }
          }}
          placeholder={placeholder}
          className="h-9 flex-1 rounded-md border border-line-strong bg-white px-3 text-[13px] text-ink placeholder:text-ink-muted focus:border-ink"
        />
        <Button
          variant="secondary"
          onClick={() => add(draft)}
          disabled={!draft.trim() || value.length >= maxItems}
          className="h-9"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>

      {value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {value.map((skill) => (
            <span
              key={skillKey(skill)}
              className="inline-flex items-center gap-1 rounded border border-line-strong bg-surface-subtle px-2 py-0.5 text-xs text-ink"
            >
              {skill}
              <button
                type="button"
                onClick={() => remove(skill)}
                className="text-ink-muted hover:text-ink"
                aria-label={`Remove ${skill}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {unusedSuggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[11px] text-ink-muted">Suggested:</span>
          {unusedSuggestions.map((skill) => (
            <button
              key={skillKey(skill)}
              type="button"
              onClick={() => add(skill)}
              className="border-b border-dashed border-line-strong text-[11.5px] text-ink-secondary transition hover:border-ink hover:text-ink"
            >
              + {skill}
            </button>
          ))}
        </div>
      )}

      {dupNote && <p className="mt-1 text-[11.5px] text-[#92400e]">{dupNote}</p>}
      {hint && !dupNote && <p className="mt-1 text-[11.5px] text-ink-muted">{hint}</p>}
    </div>
  );
}

export function ResourceList({ resources = {}, emptyText = 'No study resources for these topics.' }) {
  const entries = Object.entries(resources || {});
  if (!entries.length) {
    return <p className="text-[13px] text-ink-muted">{emptyText}</p>;
  }

  return (
    <div className="divide-y divide-line border-t border-b border-line">
      {entries.map(([skill, items]) => (
        <div key={skill} className="grid gap-3 py-3.5 sm:grid-cols-[160px_1fr]">
          <div className="text-[12.5px] font-medium text-ink">{skill}</div>
          <div className="space-y-2.5">
            {items.length === 0 ? (
              <p className="text-xs text-ink-muted">No curated material added yet.</p>
            ) : (
              items.map((item, idx) => {
                const href = item.type === 'link' ? safeHttpUrl(item.content_or_url) : null;
                return (
                  <div key={`${skill}-${idx}-${item.title}`} className="text-[13px]">
                    <div className="flex flex-wrap items-baseline gap-2">
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
                        >
                          {item.title}
                          <ArrowUpRight className="h-3 w-3 text-ink-muted" />
                        </a>
                      ) : (
                        <span className="font-medium text-ink">{item.title}</span>
                      )}
                      <span className="font-mono text-[10.5px] uppercase text-ink-muted">
                        {item.type}
                      </span>
                    </div>
                    {!href && (
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-secondary">
                        {item.content_or_url}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function TopicBarRow({ label, score }) {
  const num = Math.max(0, Math.min(100, Number(score ?? 0)));
  const status = num < 50 ? 'fail' : num < 60 ? 'warn' : 'ready';
  const fill =
    status === 'fail' ? 'bg-[#dc2626]' : status === 'warn' ? 'bg-[#d97706]' : 'bg-[#15803d]';
  const statusText =
    status === 'fail' ? '< 50% min' : status === 'warn' ? 'Weak' : 'Pass';

  return (
    <div className="grid grid-cols-[minmax(110px,160px)_1fr_52px_68px] items-center gap-4 py-2.5 text-[13px]">
      <span className="truncate font-medium text-ink">{label}</span>
      <div className="relative h-2 bg-surface-rail">
        <div
          className={`h-full transition-all duration-300 ${fill}`}
          style={{ width: `${num}%` }}
        />
        <span
          className="absolute -top-1 bottom-[-4px] w-px bg-ink/25"
          style={{ left: '50%' }}
          title="50% core minimum"
        />
        <span
          className="absolute -top-1 bottom-[-4px] w-px bg-ink/25"
          style={{ left: '60%' }}
          title="60% weak threshold"
        />
      </div>
      <span className="text-right font-mono text-xs tabular-nums text-ink">
        {Number.isInteger(num) ? `${num}%` : `${num.toFixed(1)}%`}
      </span>
      <div className="text-right">
        <StatusDot tone={status}>{statusText}</StatusDot>
      </div>
    </div>
  );
}
