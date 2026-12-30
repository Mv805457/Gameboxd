import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from './auth';
import { ErrorNotice } from './components';

export function ReportButton({
  targetType,
  targetId,
}: {
  targetType: 'USER' | 'REVIEW' | 'COMMENT';
  targetId: string;
}) {
  const { call } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const report = useMutation({
    mutationFn: () =>
      call('/reports', {
        authenticated: true,
        method: 'POST',
        body: JSON.stringify({ targetType, targetId, reason }),
      }),
  });
  if (report.isSuccess)
    return (
      <span className="success-text" role="status">
        Report submitted.
      </span>
    );
  return (
    <span className="report-control">
      <button
        type="button"
        className="subtle-button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Cancel report' : 'Report'}
      </button>
      {open && (
        <form
          className="report-form"
          onSubmit={(event) => {
            event.preventDefault();
            report.mutate();
          }}
        >
          <label>
            Why are you reporting this?
            <textarea
              required
              minLength={10}
              maxLength={1000}
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <button
            type="submit"
            className="button button-outline button-small"
            disabled={report.isPending || reason.trim().length < 10}
          >
            Submit report
          </button>
          {report.error && <ErrorNotice message={report.error.message} />}
        </form>
      )}
    </span>
  );
}
