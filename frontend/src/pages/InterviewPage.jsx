import { ArrowRight, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, EmptyLine, FieldLabel, Notice, PageHeader, SectionHeading } from '../components/ui';
import { api } from '../lib/api';
import { describeError, formatScore, generateUuid } from '../lib/utils';

const fieldClass = 'w-full rounded-md border border-line-strong bg-white px-3 py-2 text-[13px] focus:border-ink';

export function InterviewPage({ selectedAccount, selectedAssociate, onNavigate }) {
  if (!selectedAssociate || !selectedAccount) {
    return (
      <>
        <PageHeader title="Mock interview" />
        <EmptyLine
          title="Select an associate first"
          description="Choose the candidate who will take the interview."
          action={<Button onClick={() => onNavigate('associates')}>Go to associates</Button>}
        />
      </>
    );
  }
  return (
    <InterviewSession
      key={selectedAssociate.id + '/' + selectedAssociate.selected_account_id}
      associate={selectedAssociate}
      account={selectedAccount}
      onNavigate={onNavigate}
    />
  );
}

function InterviewSession({ associate, account, onNavigate }) {
  const associateId = associate.id;
  const accountId = associate.selected_account_id;
  const storageKey = 'portal-interview:' + associateId + ':' + accountId;
  const [sessionId, setSessionId] = useState(() => localStorage.getItem(storageKey));
  const [chat, setChat] = useState(null);
  const [latest, setLatest] = useState(null);
  const [answer, setAnswer] = useState('');
  const [score, setScore] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(Boolean(sessionId));
  const [error, setError] = useState('');
  const conversation = useRef(null);
  const reviewed = Boolean(sessionId && latest?.request_id === sessionId);

  useEffect(() => {
    if (conversation.current) conversation.current.scrollTop = conversation.current.scrollHeight;
  }, [chat]);

  useEffect(() => {
    let active = true;
    const savedSession = localStorage.getItem(storageKey);
    const reportError = (err) => {
      if (active && err.status !== 404) setError(describeError(err));
    };
    api.getInterview(associateId, accountId)
      .then((record) => { if (active) setLatest(record); })
      .catch(reportError);
    if (savedSession) {
      api.getInterviewChat(associateId, accountId, savedSession)
        .then((data) => { if (active) setChat(data); })
        .catch((err) => {
          if (!active) return;
          if (err.status === 404) {
            localStorage.removeItem(storageKey);
            setSessionId(null);
          }
          reportError(err);
        })
        .finally(() => { if (active) setBusy(false); });
    }
    return () => { active = false; };
  }, [associateId, accountId, storageKey]);

  async function run(action) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  function startInterview() {
    const id = (reviewed ? null : sessionId) || generateUuid();
    localStorage.setItem(storageKey, id);
    setSessionId(id);
    setChat(null);
    setAnswer('');
    setScore('');
    setFeedback('');
    return run(async () => setChat(await api.startInterviewChat(associateId, accountId, id)));
  }

  function sendAnswer(event) {
    event.preventDefault();
    return run(async () => {
      setChat(await api.answerInterviewChat(associateId, accountId, sessionId, {
        turn: chat.turns.length, answer: answer.trim(),
      }));
      setAnswer('');
    });
  }

  function saveReview(event) {
    event.preventDefault();
    return run(async () => {
      setLatest(await api.reviewInterviewChat(associateId, accountId, sessionId, {
        trainer_score: Number(score), feedback: feedback.trim(),
      }));
    });
  }

  return (
    <>
      <PageHeader
        title="Mock interview"
        description={associate.name + ' · ' + account.account_name}
        actions={
          <Button variant="secondary" onClick={() => onNavigate('readiness')}>
            Readiness report <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        }
      />
      {error && <div className="mb-5"><Notice tone="error">{error}</Notice></div>}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="space-y-4">
          <SectionHeading title="Interview chat" meta={chat ? chat.turns.length + '/5 questions' : undefined} />
          {!chat ? (
            <div className="space-y-4 rounded-md border border-line p-5">
              <p className="text-sm text-ink-secondary">
                Answer five questions. Recent answers go to Groq to help select the next question.
                Keep personal details, client information, and credentials out of your answers.
              </p>
              <Button onClick={startInterview} loading={busy} disabled={busy}>Start interview</Button>
            </div>
          ) : (
            <>
              <div ref={conversation} role="log" aria-label="Interview conversation" className="max-h-[55vh] space-y-4 overflow-y-auto rounded-md border border-line bg-surface-subtle p-4">
                {chat.turns.map((turn, index) => (
                  <div key={index} className="space-y-3">
                    <div className="max-w-[90%] rounded-md border border-line bg-white p-3">
                      <p className="mb-1 text-xs font-medium text-ink-muted">
                        {turn.source === 'groq' ? 'AI interviewer' : 'Practice question'} · {index + 1}
                      </p>
                      <p className="break-words text-sm">{turn.question}</p>
                    </div>
                    {turn.answer !== null && (
                      <div className="ml-auto max-w-[90%] rounded-md bg-ink p-3 text-white">
                        <p className="mb-1 text-xs font-medium opacity-70">Candidate</p>
                        <p className="whitespace-pre-wrap break-words text-sm">{turn.answer}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {chat.complete ? (
                <p role="status" className="text-sm text-ink-secondary">
                  {reviewed ? 'Trainer review saved.' : 'Interview complete. Ready for trainer review.'}
                </p>
              ) : (
                <form onSubmit={sendAnswer} className="space-y-2">
                  <FieldLabel htmlFor="interview-answer">Your answer</FieldLabel>
                  <textarea
                    id="interview-answer" className={fieldClass} rows={3} required maxLength={1200}
                    value={answer} onChange={(event) => setAnswer(event.target.value)} disabled={busy}
                  />
                  <Button type="submit" loading={busy} disabled={busy || !answer.trim()}>
                    <Send className="h-3.5 w-3.5" /> Send answer
                  </Button>
                </form>
              )}
              {reviewed && <Button onClick={startInterview} variant="secondary" disabled={busy}>New interview</Button>}
            </>
          )}
        </section>
        <section className="space-y-4 border border-line bg-surface-subtle p-5 self-start">
          <SectionHeading title="Trainer review" />
          {chat?.complete && !reviewed ? (
            <form onSubmit={saveReview} className="space-y-3">
              <FieldLabel htmlFor="trainer-score">Score out of 100</FieldLabel>
              <input
                id="trainer-score" className={fieldClass} type="number" min={0} max={100}
                step={1} required value={score} onChange={(event) => setScore(event.target.value)}
              />
              <FieldLabel htmlFor="trainer-feedback">Feedback</FieldLabel>
              <textarea
                id="trainer-feedback" className={fieldClass} rows={4} required maxLength={2000}
                value={feedback} onChange={(event) => setFeedback(event.target.value)}
              />
              <Button type="submit" loading={busy} disabled={busy || score === '' || !feedback.trim()}>Save review</Button>
            </form>
          ) : (
            <p className="text-sm text-ink-secondary">The trainer can score the interview after all five answers.</p>
          )}
          {latest && (
            <div className="space-y-2 border-t border-line pt-4">
              <p className="text-sm font-medium">Latest saved score · {formatScore(latest.trainer_score)}</p>
              <p className="whitespace-pre-wrap break-words text-sm text-ink-secondary">{latest.feedback}</p>
              {latest.qa_log.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer">Saved transcript</summary>
                  {latest.qa_log.map((entry, index) => (
                    <div key={index} className="mt-3 space-y-1 break-words">
                      <p className="font-medium">{entry.question}</p>
                      <p className="whitespace-pre-wrap text-ink-secondary">{entry.answer}</p>
                    </div>
                  ))}
                </details>
              )}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
