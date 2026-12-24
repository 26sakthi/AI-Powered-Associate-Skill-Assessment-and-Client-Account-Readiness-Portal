import { Plus } from 'lucide-react';
import { useState } from 'react';
import {
  Button,
  EmptyLine,
  FieldLabel,
  Notice,
  PageHeader,
  SectionHeading,
  SkillInput,
  StatusDot,
} from '../components/ui';
import { api } from '../lib/api';
import { describeError, formatScore } from '../lib/utils';

export function AccountsPage({
  accounts,
  selectedAccountId,
  onSelectAccount,
  onAccountCreated,
}) {
  const [showForm, setShowForm] = useState(accounts.length === 0);
  const [accountName, setAccountName] = useState('');
  const [requiredSkills, setRequiredSkills] = useState([]);
  const [passMark, setPassMark] = useState(70);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const trimmedName = accountName.trim();
    if (!trimmedName) {
      setError('Enter a client account name.');
      return;
    }
    if (requiredSkills.length === 0) {
      setError('Add at least one required skill.');
      return;
    }
    const parsedMark = Number(passMark);
    if (!Number.isInteger(parsedMark) || parsedMark < 0 || parsedMark > 100) {
      setError('Pass mark must be a whole number from 0 to 100.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.createAccount({
        account_name: trimmedName,
        required_skills: requiredSkills,
        pass_mark: parsedMark,
      });
      setAccountName('');
      setRequiredSkills([]);
      setPassMark(70);
      setSuccess(`Created ${created.account_name} (#${created.id}).`);
      onAccountCreated(created);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Client accounts"
        description="Define the required skill set and pass threshold for each client engagement."
        actions={
          <Button
            variant={showForm ? 'secondary' : 'primary'}
            onClick={() => {
              setShowForm((prev) => !prev);
              setError('');
              setSuccess('');
            }}
          >
            {showForm ? 'Hide form' : (
              <>
                <Plus className="h-3.5 w-3.5" />
                New account
              </>
            )}
          </Button>
        }
      />

      {showForm && (
        <section className="mb-10 border border-line bg-surface-subtle p-6">
          <SectionHeading title="New client account" meta="1–20 distinct skills" />
          <form onSubmit={handleSubmit} className="max-w-2xl space-y-5 pt-2">
            {error && <Notice tone="error">{error}</Notice>}
            {success && <Notice tone="success">{success}</Notice>}

            <div className="grid gap-5 sm:grid-cols-[1fr_180px]">
              <div>
                <FieldLabel htmlFor="account-name">Account name</FieldLabel>
                <input
                  id="account-name"
                  type="text"
                  maxLength={120}
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Cloud Platform Account"
                  className="h-9 w-full rounded-md border border-line-strong bg-white px-3 text-[13px] text-ink placeholder:text-ink-muted focus:border-ink"
                />
              </div>

              <div>
                <FieldLabel htmlFor="pass-mark" meta="0–100">
                  Pass mark (%)
                </FieldLabel>
                <input
                  id="pass-mark"
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={passMark}
                  onChange={(e) => setPassMark(e.target.value === '' ? '' : Number(e.target.value))}
                  className="h-9 w-full rounded-md border border-line-strong bg-white px-3 font-mono text-[13px] tabular-nums text-ink focus:border-ink"
                />
              </div>
            </div>

            <SkillInput
              label="Required skills"
              value={requiredSkills}
              onChange={setRequiredSkills}
              maxItems={20}
              placeholder="Java, Spring Boot, SQL"
              hint="Press Enter or comma to add. Case-insensitive duplicates are skipped automatically."
            />

            <div className="flex items-center gap-3 pt-1">
              <Button type="submit" loading={submitting}>
                Create account
              </Button>
              <span className="text-[11.5px] text-ink-muted">
                Custom skills without seeded MCQs will report uncovered topics on assessment load.
              </span>
            </div>
          </form>
        </section>
      )}

      <section>
        <SectionHeading title="Directory" meta={`${accounts.length} total`} />

        {accounts.length === 0 ? (
          <EmptyLine
            title="No client accounts configured"
            description="Create a client account above to define skill requirements and pass thresholds."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-muted">
                  <th className="py-2.5 pr-4 font-medium">ID</th>
                  <th className="py-2.5 pr-4 font-medium">Account</th>
                  <th className="py-2.5 pr-4 font-medium">Required skills</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Pass mark</th>
                  <th className="py-2.5 text-right font-medium">Context</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line border-b border-line text-[13px]">
                {accounts.map((account) => {
                  const isActive = account.id === selectedAccountId;
                  return (
                    <tr
                      key={account.id}
                      className={isActive ? 'bg-surface-subtle' : 'hover:bg-surface-subtle/60'}
                    >
                      <td className="py-3.5 pr-4 font-mono text-xs text-ink-muted">
                        #{account.id}
                      </td>
                      <td className="py-3.5 pr-4 font-medium text-ink">
                        {account.account_name}
                      </td>
                      <td className="py-3.5 pr-4 text-[12.5px] text-ink-secondary">
                        {account.required_skills.join(', ')}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono text-xs tabular-nums text-ink">
                        {formatScore(account.pass_mark)}
                      </td>
                      <td className="py-3.5 text-right">
                        {isActive ? (
                          <StatusDot tone="ready">Active</StatusDot>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectAccount(account.id)}
                            className="text-xs font-medium text-ink-secondary underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
                          >
                            Select
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
