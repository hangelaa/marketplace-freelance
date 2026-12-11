import Link from "next/link";
import { Star } from "lucide-react";
import { dateText, numberText } from "@/lib/marketplace";
import type { Reputation, Review } from "@/types/marketplace";

export function ReviewList({ reviews }: { reviews: Review[] }) {
  return reviews.length ? <ul className="pm-review-list">{reviews.map(review => <li key={review.id}>
    <div className="pm-card-top"><Link className="pm-link" href={`/users/${review.reviewer.id}/`}>{review.reviewer.name}</Link><span className="pm-rating"><Star size={16} aria-hidden="true" />{numberText(review.rating)} از ۵</span></div>
    <p className="pm-muted">{review.project.title} · {dateText(review.created_at)}</p>
    {review.feedback && <p className="pm-text" dir="auto">{review.feedback}</p>}
  </li>)}</ul> : <p className="pm-muted">هنوز نظری ثبت نشده است.</p>;
}

export function ReputationSummary({ profile }: { profile: Reputation }) {
  return <>
    <dl className="pm-summary" aria-label="سابقه همکاری">
      <div><dt>میانگین امتیاز</dt><dd className="pm-highlight">{profile.rating.average === null ? "—" : `${numberText(profile.rating.average)} / ۵`}</dd></div>
      <div><dt>نظر دریافتی</dt><dd>{numberText(profile.rating.count)}</dd></div>
      <div><dt>تکمیل به‌عنوان فریلنسر</dt><dd>{numberText(profile.completed_as_freelancer)}</dd></div>
      <div><dt>تکمیل به‌عنوان کارفرما</dt><dd>{numberText(profile.completed_as_client)}</dd></div>
    </dl>
    <section className="pm-panel"><div className="pm-panel-header"><h2>آخرین نظرهای دریافتی</h2></div><div className="pm-panel-body"><ReviewList reviews={profile.reviews} /></div></section>
  </>;
}
