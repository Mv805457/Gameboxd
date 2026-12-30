import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Star, ThumbsUp } from 'lucide-react';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';
import Comments from './Comments';
import { ReportButton } from '../ReportButton';

type Review = {
  id: string;
  userId: string;
  ratingHalf: number;
  body: string;
  spoiler: boolean;
  createdAt: string;
  user: { id: string; username: string; displayName: string | null };
  _count: { likes: number; comments: number };
  likedByMe: boolean;
};
type ReviewPage = {
  items: Review[];
  average: number | null;
  count: number;
  distribution: Record<string, number>;
  page: number;
  hasNext: boolean;
};

function ReviewItem({ review, externalId }: { review: Review; externalId: number }) {
  const { call, user } = useAuth();
  const client = useQueryClient();
  const [revealed, setRevealed] = useState(!review.spoiler);
  const [showComments, setShowComments] = useState(false);
  const like = useMutation({
    mutationFn: () =>
      call(`/reviews/${review.id}/like`, {
        authenticated: true,
        method: review.likedByMe ? 'DELETE' : 'PUT',
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['reviews', externalId] }),
  });
  const remove = useMutation({
    mutationFn: () => call(`/reviews/${review.id}`, { authenticated: true, method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['reviews', externalId] }),
  });
  return (
    <article className="review-item">
      <div className="review-header">
        <div>
          <strong>{review.user.displayName || review.user.username}</strong>
          <span> @{review.user.username}</span>
        </div>
        <span className="review-stars">
          <Star size={15} fill="currentColor" /> {(review.ratingHalf / 2).toFixed(1)}
        </span>
      </div>
      <div className="review-body">
        {revealed ? (
          <p>{review.body}</p>
        ) : (
          <button
            className="button button-outline button-small"
            type="button"
            onClick={() => setRevealed(true)}
          >
            Reveal spoiler
          </button>
        )}
      </div>
      <div className="review-actions">
        <span>{new Date(review.createdAt).toLocaleDateString()}</span>
        {user ? (
          <button
            type="button"
            className={review.likedByMe ? 'liked' : ''}
            disabled={like.isPending}
            onClick={() => like.mutate()}
          >
            <ThumbsUp size={15} /> Helpful · {review._count.likes}
          </button>
        ) : (
          <Link to="/login">Sign in to mark helpful · {review._count.likes}</Link>
        )}
        <button
          type="button"
          aria-expanded={showComments}
          onClick={() => setShowComments(!showComments)}
        >
          {showComments ? 'Hide comments' : `Comments · ${review._count.comments}`}
        </button>
        {user?.id === review.userId ? (
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm('Delete your review and its comments?')) remove.mutate();
            }}
          >
            Delete review
          </button>
        ) : (
          user && <ReportButton targetType="REVIEW" targetId={review.id} />
        )}
      </div>
      {like.error && <ErrorNotice message={like.error.message} />}
      {remove.error && <ErrorNotice message={remove.error.message} />}
      {showComments && <Comments reviewId={review.id} externalId={externalId} />}
    </article>
  );
}

export default function Reviews({ externalId }: { externalId: number }) {
  const { call, user, loading } = useAuth();
  const client = useQueryClient();
  const [rating, setRating] = useState('8');
  const [body, setBody] = useState('');
  const [spoiler, setSpoiler] = useState(false);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<'recent' | 'liked' | 'highest' | 'lowest'>('recent');
  const [minRating, setMinRating] = useState('');
  const [spoilers, setSpoilers] = useState<'include' | 'exclude' | 'only'>('include');
  const [friendsOnly, setFriendsOnly] = useState(false);
  const reviewParams = new URLSearchParams({
    externalId: String(externalId),
    page: String(page),
    sort,
    spoilers,
  });
  if (minRating) reviewParams.set('minRating', minRating);
  if (friendsOnly) reviewParams.set('friends', 'true');
  const reviews = useQuery({
    queryKey: ['reviews', externalId, user?.id, page, sort, minRating, spoilers, friendsOnly],
    queryFn: ({ signal }) =>
      call<ReviewPage>(`/reviews?${reviewParams}`, { authenticated: Boolean(user), signal }),
    enabled: !loading,
  });
  const submit = useMutation({
    mutationFn: () =>
      call('/reviews', {
        authenticated: true,
        method: 'PUT',
        body: JSON.stringify({ externalId, ratingHalf: Number(rating), body, spoiler }),
      }),
    onSuccess: async () => {
      setBody('');
      setSpoiler(false);
      setPage(1);
      await client.invalidateQueries({ queryKey: ['reviews', externalId] });
    },
  });
  return (
    <section className="reviews-section">
      <div className="reviews-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> PLAYER PERSPECTIVES
          </div>
          <h2>
            Community reviews<span>.</span>
          </h2>
          <p>Thoughts from the people who played it.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
          <label>
            <span className="sr-only">Sort reviews</span>
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as 'recent' | 'liked' | 'highest' | 'lowest');
                setPage(1);
              }}
            >
              <option value="recent">Most recent</option>
              <option value="liked">Most helpful</option>
              <option value="highest">Highest rated</option>
              <option value="lowest">Lowest rated</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Minimum rating</span>
            <select
              value={minRating}
              onChange={(e) => {
                setMinRating(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Any rating</option>
              {Array.from({ length: 10 }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {((index + 1) / 2).toFixed(1)}+ / 5
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Spoiler filter</span>
            <select
              value={spoilers}
              onChange={(e) => {
                setSpoilers(e.target.value as 'include' | 'exclude' | 'only');
                setPage(1);
              }}
            >
              <option value="include">Include spoilers</option>
              <option value="exclude">Hide spoilers</option>
              <option value="only">Spoilers only</option>
            </select>
          </label>
          {user && (
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={friendsOnly}
                onChange={(e) => {
                  setFriendsOnly(e.target.checked);
                  setPage(1);
                }}
              />{' '}
              Friends only
            </label>
          )}
          {reviews.data && (
            <div className="community-rating">
              <strong>
                {reviews.data.average === null ? '—' : reviews.data.average.toFixed(1)}
              </strong>
              <span>
                <Star size={14} fill="currentColor" /> GAMELOG RATING
                <br />
                {reviews.data.count} {reviews.data.count === 1 ? 'review' : 'reviews'}
              </span>
            </div>
          )}
        </div>
      </div>
      {user ? (
        <form
          className="review-form"
          onSubmit={(event) => {
            event.preventDefault();
            submit.mutate();
          }}
        >
          <div className="review-form-heading">
            <h3>Share your take</h3>
            <span>Submitting again updates your review.</span>
          </div>
          <div className="review-fields">
            <label>
              Rating
              <select value={rating} onChange={(event) => setRating(event.target.value)}>
                {Array.from({ length: 10 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    {((index + 1) / 2).toFixed(1)} / 5
                  </option>
                ))}
              </select>
            </label>
            <label className="review-text">
              Your review
              <textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                required
                maxLength={10000}
                rows={3}
                placeholder="What did you think?"
              />
            </label>
          </div>
          <div className="review-form-bottom">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={spoiler}
                onChange={(event) => setSpoiler(event.target.checked)}
              />{' '}
              Contains spoilers
            </label>
            <button
              type="submit"
              className="button button-small"
              disabled={submit.isPending || !body.trim()}
            >
              {submit.isPending ? 'Saving…' : 'Publish review'}
            </button>
          </div>
          {submit.error && <ErrorNotice message={submit.error.message} />}
        </form>
      ) : (
        <div className="review-signin">
          <p>Have you played this game? Share what you thought.</p>
          <Link className="button button-outline button-small" to="/login">
            Sign in to review
          </Link>
        </div>
      )}
      {reviews.isPending ? (
        <div className="loading-page" role="status">
          Loading reviews…
        </div>
      ) : reviews.error ? (
        <ErrorNotice message={reviews.error.message} retry={() => void reviews.refetch()} />
      ) : reviews.data.items.length ? (
        <>
          <div className="review-list">
            {reviews.data.items.map((review) => (
              <ReviewItem key={review.id} review={review} externalId={externalId} />
            ))}
          </div>
          <div className="pagination">
            <button
              className="button button-outline button-small"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              className="button button-outline button-small"
              disabled={!reviews.data.hasNext}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </>
      ) : (
        <div className="empty-state review-empty">
          <h3>No reviews yet</h3>
          <p>Be the first to share your experience.</p>
        </div>
      )}
    </section>
  );
}
