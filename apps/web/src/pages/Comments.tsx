import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';
import { ReportButton } from '../ReportButton';

type Comment = {
  id: string;
  parentId: string | null;
  body: string;
  createdAt: string;
  user: { id: string; username: string; displayName: string | null };
};

export default function Comments({
  reviewId,
  externalId,
}: {
  reviewId: string;
  externalId: number;
}) {
  const { call, user } = useAuth();
  const client = useQueryClient();
  const [body, setBody] = useState('');
  const [reply, setReply] = useState<Comment | null>(null);
  const [editing, setEditing] = useState<Comment | null>(null);
  const comments = useQuery({
    queryKey: ['comments', reviewId, user?.id],
    queryFn: ({ signal }) =>
      call<Comment[]>(`/reviews/${reviewId}/comments`, { authenticated: Boolean(user), signal }),
  });
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ['comments', reviewId] }),
      client.invalidateQueries({ queryKey: ['reviews', externalId] }),
    ]);
  const submit = useMutation({
    mutationFn: () =>
      call(editing ? `/comments/${editing.id}` : `/reviews/${reviewId}/comments`, {
        authenticated: true,
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify({ body, ...(reply && !editing ? { parentId: reply.id } : {}) }),
      }),
    onSuccess: async () => {
      setBody('');
      setReply(null);
      setEditing(null);
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => call(`/comments/${id}`, { authenticated: true, method: 'DELETE' }),
    onSuccess: refresh,
  });
  return (
    <div className="comments-panel">
      {comments.isPending ? (
        <p role="status">Loading comments…</p>
      ) : comments.error ? (
        <ErrorNotice message={comments.error.message} retry={() => void comments.refetch()} />
      ) : comments.data.length ? (
        comments.data.map((comment) => (
          <div className={`comment ${comment.parentId ? 'comment-reply' : ''}`} key={comment.id}>
            <div className="comment-top">
              <strong>@{comment.user.username}</strong>
              <span>{new Date(comment.createdAt).toLocaleDateString()}</span>
            </div>
            {comment.parentId && <small>Reply</small>}
            <p>{comment.body}</p>
            {user && (
              <div className="comment-actions">
                <button
                  type="button"
                  onClick={() => {
                    setReply(comment);
                    setEditing(null);
                    setBody('');
                  }}
                >
                  Reply
                </button>
                {user.id === comment.user.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(comment);
                        setReply(null);
                        setBody(comment.body);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={remove.isPending}
                      onClick={() => {
                        if (window.confirm('Delete this comment and its replies?'))
                          remove.mutate(comment.id);
                      }}
                    >
                      Delete
                    </button>
                  </>
                ) : (
                  <ReportButton targetType="COMMENT" targetId={comment.id} />
                )}
              </div>
            )}
          </div>
        ))
      ) : (
        <p>No comments yet.</p>
      )}
      {remove.error && <ErrorNotice message={remove.error.message} />}
      {user ? (
        <form
          className="comment-form"
          onSubmit={(event) => {
            event.preventDefault();
            submit.mutate();
          }}
        >
          <label>
            {editing
              ? 'Edit comment'
              : reply
                ? `Reply to @${reply.user.username}`
                : 'Add a comment'}
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={2}
              maxLength={2000}
              required
            />
          </label>
          <div className="form-actions">
            <button
              className="button button-small"
              disabled={submit.isPending || !body.trim()}
              type="submit"
            >
              {editing ? 'Save comment' : 'Post comment'}
            </button>
            {(reply || editing) && (
              <button
                className="button button-ghost button-small"
                type="button"
                onClick={() => {
                  setReply(null);
                  setEditing(null);
                  setBody('');
                }}
              >
                Cancel
              </button>
            )}
          </div>
          {submit.error && <ErrorNotice message={submit.error.message} />}
        </form>
      ) : (
        <Link className="text-link" to="/login">
          Sign in to comment
        </Link>
      )}
    </div>
  );
}
